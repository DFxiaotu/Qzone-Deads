(function () {
  const DEFAULTS = globalThis.QZONE_DEADS_DEFAULTS || {};

  const fields = {
    enabled: document.getElementById("enabled"),
    moderationMode: document.getElementById("moderationMode"),
    autoHide: document.getElementById("autoHide"),
    keywordScoreThreshold: document.getElementById("keywordScoreThreshold"),
    maxAutoHidePerRun: document.getElementById("maxAutoHidePerRun"),
    adKeywords: document.getElementById("adKeywords"),
    sponsoredMarkerPatterns: document.getElementById("sponsoredMarkerPatterns"),
    debug: document.getElementById("debug"),
    save: document.getElementById("save"),
    reset: document.getElementById("reset"),
    status: document.getElementById("status")
  };

  function listToTextarea(list) {
    return (list || []).join("\n");
  }

  function textareaToList(value) {
    return value
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function showStatus(message) {
    fields.status.textContent = message;
    window.setTimeout(() => {
      if (fields.status.textContent === message) {
        fields.status.textContent = "";
      }
    }, 1800);
  }

  function fillForm(settings) {
    const moderationMode = settings.moderationMode === "manual"
      ? "manual"
      : (settings.autoHide === false ? "manual" : "auto");
    fields.enabled.checked = Boolean(settings.enabled);
    fields.moderationMode.value = moderationMode;
    fields.autoHide.checked = moderationMode === "auto";
    fields.keywordScoreThreshold.value = String(settings.keywordScoreThreshold);
    fields.maxAutoHidePerRun.value = String(settings.maxAutoHidePerRun);
    fields.adKeywords.value = listToTextarea(settings.adKeywords);
    fields.sponsoredMarkerPatterns.value = listToTextarea(settings.sponsoredMarkerPatterns);
    fields.debug.checked = Boolean(settings.debug);
  }

  function readForm() {
    const moderationMode = fields.moderationMode.value === "manual" ? "manual" : "auto";
    return {
      enabled: fields.enabled.checked,
      moderationMode,
      autoHide: moderationMode === "auto",
      keywordScoreThreshold: Math.max(1, Number(fields.keywordScoreThreshold.value) || DEFAULTS.keywordScoreThreshold),
      maxAutoHidePerRun: Math.max(1, Number(fields.maxAutoHidePerRun.value) || DEFAULTS.maxAutoHidePerRun),
      adKeywords: textareaToList(fields.adKeywords.value),
      sponsoredMarkerPatterns: textareaToList(fields.sponsoredMarkerPatterns.value),
      debug: fields.debug.checked
    };
  }

  function load() {
    chrome.storage.sync.get(DEFAULTS, (result) => {
      fillForm({ ...DEFAULTS, ...result });
    });
  }

  function save() {
    const next = readForm();
    chrome.storage.sync.set(next, () => {
      if (chrome.runtime.lastError) {
        showStatus("保存失败");
        return;
      }
      showStatus("已保存");
    });
  }

  function reset() {
    chrome.storage.sync.set(DEFAULTS, () => {
      fillForm(DEFAULTS);
      showStatus("已恢复默认");
    });
  }

  fields.save.addEventListener("click", save);
  fields.reset.addEventListener("click", reset);
  load();
})();
