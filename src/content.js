(function () {
  const DEFAULTS = globalThis.QZONE_DEADS_DEFAULTS || {};
  const HIDE_TEXT_RE = /^(隐藏此动态|隐藏动态|不看该动态)$/i;
  const HIDE_TEXT_FALLBACK_RE = /隐藏此动态|隐藏动态|不看该动态/i;
  const BLOCKED_HIDE_TEXT_RE = /屏蔽|好友|此人|该人|这个人|关闭|全部动态|相册|日志|举报|收藏/i;
  const MENU_TEXT_RE = /更多|收起|操作|\.\.\.|···/i;
  const CONTROLLER_ID = "qzone-deads-controller";
  const STYLE_ID = "qzone-deads-style";
  const state = {
    settings: { ...DEFAULTS },
    observer: null,
    scanTimer: null,
    periodicTimer: null,
    controller: null,
    autoHideTimers: new WeakMap(),
    hiddenCount: 0,
    started: false
  };

  function log(...args) {
    if (state.settings.debug) {
      console.log("[QzoneDeads]", ...args);
    }
  }

  function uniqStrings(list) {
    return [...new Set((list || []).map((item) => String(item).trim()).filter(Boolean))];
  }

  function uniqNodes(list) {
    return [...new Set((list || []).filter(Boolean))];
  }

  function normalizeSettings(raw) {
    const merged = { ...DEFAULTS, ...(raw || {}) };
    const hasExplicitMode = Object.prototype.hasOwnProperty.call(raw || {}, "moderationMode");
    merged.moderationMode = hasExplicitMode
      ? (merged.moderationMode === "manual" ? "manual" : "auto")
      : (merged.autoHide === false ? "manual" : "auto");
    merged.autoHide = merged.moderationMode === "auto";
    merged.textSelectors = uniqStrings(merged.textSelectors);
    merged.expandTextSelectors = uniqStrings(merged.expandTextSelectors);
    merged.postSelectors = uniqStrings(merged.postSelectors);
    merged.menuTriggerSelectors = uniqStrings(merged.menuTriggerSelectors);
    merged.menuContainerSelectors = uniqStrings(merged.menuContainerSelectors);
    merged.actionButtonSelectors = uniqStrings(merged.actionButtonSelectors);
    merged.hideActionSelectors = uniqStrings(merged.hideActionSelectors);
    merged.menuItemRootSelectors = uniqStrings(merged.menuItemRootSelectors);
    merged.sponsoredMarkerPatterns = uniqStrings(merged.sponsoredMarkerPatterns);
    merged.adKeywords = uniqStrings(merged.adKeywords);
    merged.weightedKeywords = typeof merged.weightedKeywords === "object" && merged.weightedKeywords
      ? merged.weightedKeywords
      : {};
    merged.heuristicPatterns = Array.isArray(merged.heuristicPatterns)
      ? merged.heuristicPatterns.filter((item) => item && item.pattern)
      : [];
    merged.autoHideDelayMs = Math.max(0, Number(merged.autoHideDelayMs) || DEFAULTS.autoHideDelayMs || 0);
    merged.scanIntervalMs = Math.max(500, Number(merged.scanIntervalMs) || DEFAULTS.scanIntervalMs);
    merged.keywordScoreThreshold = Math.max(1, Number(merged.keywordScoreThreshold) || DEFAULTS.keywordScoreThreshold);
    merged.maxAutoHidePerRun = Math.max(1, Number(merged.maxAutoHidePerRun) || DEFAULTS.maxAutoHidePerRun);
    return merged;
  }

  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(DEFAULTS, (result) => {
        if (chrome.runtime.lastError) {
          log("Failed to load settings:", chrome.runtime.lastError.message);
          resolve({ ...DEFAULTS });
          return;
        }
        resolve(normalizeSettings(result));
      });
    });
  }

  function getNodeText(node) {
    return (node?.innerText || node?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
#${CONTROLLER_ID}{
  position:fixed;
  right:18px;
  bottom:18px;
  z-index:2147483646;
  width:220px;
  padding:14px;
  border-radius:18px;
  background:linear-gradient(180deg,rgba(34,25,22,.96),rgba(71,35,25,.94));
  color:#fff7f2;
  box-shadow:0 18px 40px rgba(0,0,0,.22);
  font:13px/1.45 "Microsoft YaHei","PingFang SC",sans-serif;
}
#${CONTROLLER_ID} .qd-title{
  margin:0 0 8px;
  font-size:14px;
  font-weight:700;
}
#${CONTROLLER_ID} .qd-row{
  display:flex;
  gap:8px;
  align-items:center;
  justify-content:space-between;
}
#${CONTROLLER_ID} .qd-hint{
  margin-top:8px;
  color:rgba(255,247,242,.78);
  font-size:12px;
}
#${CONTROLLER_ID} .qd-mode{
  display:inline-flex;
  gap:4px;
  padding:4px;
  border-radius:999px;
  background:rgba(255,255,255,.12);
}
#${CONTROLLER_ID} .qd-mode-btn{
  border:0;
  border-radius:999px;
  padding:7px 10px;
  background:transparent;
  color:rgba(255,247,242,.85);
  cursor:pointer;
}
#${CONTROLLER_ID} .qd-mode-btn.is-active{
  background:#fff3ea;
  color:#702818;
  font-weight:700;
}
.qzone-deads-flagged{
  position:relative !important;
  outline:2px solid #d9472f !important;
  outline-offset:2px;
  box-shadow:0 0 0 4px rgba(217,71,47,.14) !important;
}
.qzone-deads-badge{
  position:absolute;
  top:10px;
  right:44px;
  z-index:30;
  display:flex;
  gap:8px;
  align-items:center;
  padding:8px 10px;
  border-radius:999px;
  background:rgba(120,26,11,.95);
  color:#fff7f3;
  box-shadow:0 10px 24px rgba(0,0,0,.18);
  font:12px/1 "Microsoft YaHei","PingFang SC",sans-serif;
}
.qzone-deads-badge button{
  border:0;
  border-radius:999px;
  padding:6px 10px;
  background:#fff1ea;
  color:#7b2715;
  font:12px/1 "Microsoft YaHei","PingFang SC",sans-serif;
  font-weight:700;
  cursor:pointer;
}
.qzone-deads-badge[data-busy="1"] button{
  opacity:.65;
  pointer-events:none;
}
`;
    document.documentElement.appendChild(style);
  }

  function getModeLabel() {
    return state.settings.moderationMode === "auto" ? "自动模式" : "手动模式";
  }

  function ensureController() {
    ensureStyles();
    if (state.controller?.isConnected) {
      return state.controller;
    }

    const root = document.createElement("section");
    root.id = CONTROLLER_ID;
    root.innerHTML = `
      <div class="qd-title">Qzone Deads</div>
      <div class="qd-row">
        <div class="qd-mode" role="tablist" aria-label="moderation-mode">
          <button type="button" class="qd-mode-btn" data-mode="manual">手动</button>
          <button type="button" class="qd-mode-btn" data-mode="auto">自动</button>
        </div>
      </div>
      <div class="qd-hint"></div>
    `;

    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-mode]");
      if (!button) {
        return;
      }
      const nextMode = button.dataset.mode === "manual" ? "manual" : "auto";
      applyMode(nextMode, true).catch((error) => log("Mode change failed:", error));
    });

    document.body.appendChild(root);
    state.controller = root;
    renderController();
    return root;
  }

  function renderController() {
    const controller = ensureController();
    for (const button of controller.querySelectorAll(".qd-mode-btn")) {
      button.classList.toggle("is-active", button.dataset.mode === state.settings.moderationMode);
    }
    const hint = controller.querySelector(".qd-hint");
    hint.textContent = state.settings.moderationMode === "auto"
      ? "自动模式会先标红，约 2 秒后自动隐藏。"
      : "手动模式会标红疑似广告，并提供一个隐藏按钮。";
  }

  function getPostText(post) {
    const scoped = queryAllSafe(post, state.settings.textSelectors)
      .map((node) => getNodeText(node))
      .filter(Boolean)
      .join(" ");
    return scoped || getNodeText(post);
  }

  function queryAllSafe(root, selectors) {
    const nodes = [];
    for (const selector of selectors) {
      try {
        nodes.push(...root.querySelectorAll(selector));
      } catch (error) {
        log("Invalid selector skipped:", selector, error);
      }
    }
    return uniqNodes(nodes);
  }

  function clearPostMarkers() {
    for (const post of findPosts()) {
      clearAutoHideTimer(post);
      delete post.dataset.qzoneDeadsProcessed;
      delete post.dataset.qzoneDeadsHandled;
      delete post.dataset.qzoneDeadsFlagged;
      delete post.dataset.qzoneDeadsScore;
      delete post.dataset.qzoneDeadsReason;
      removeFlagUi(post);
    }
  }

  function findPosts() {
    const posts = queryAllSafe(document, state.settings.postSelectors);
    return posts.filter((post) => getNodeText(post).length > 0);
  }

  function ensurePostPosition(post) {
    const style = window.getComputedStyle(post);
    if (style.position === "static") {
      post.style.position = "relative";
    }
  }

  function getPostIdentity(post) {
    const item = post.querySelector(".f-item[id^='feed_']");
    const feedData = post.querySelector("[name='feed_data']");
    return {
      postId: post.id || "",
      feedId: item?.id || "",
      tid: feedData?.dataset?.tid || "",
      fkey: feedData?.dataset?.fkey || "",
      uin: feedData?.dataset?.uin || ""
    };
  }

  function escapeAttr(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }

  function findPostByIdentity(identity) {
    if (!identity) {
      return null;
    }

    const selectors = [];
    if (identity.postId) {
      selectors.push(`#${CSS.escape(identity.postId)}`);
    }
    if (identity.feedId) {
      selectors.push(`.f-single:has(#${CSS.escape(identity.feedId)})`);
    }
    if (identity.tid) {
      selectors.push(`.f-single:has([name="feed_data"][data-tid="${escapeAttr(identity.tid)}"])`);
    }
    if (identity.fkey) {
      selectors.push(`.f-single:has([name="feed_data"][data-fkey="${escapeAttr(identity.fkey)}"])`);
    }

    for (const selector of selectors) {
      try {
        const found = document.querySelector(selector);
        if (found) {
          return found.closest(".f-single") || found;
        }
      } catch (error) {
        log("Identity selector failed", selector, error);
      }
    }

    for (const post of findPosts()) {
      const current = getPostIdentity(post);
      if (identity.postId && current.postId === identity.postId) {
        return post;
      }
      if (identity.feedId && current.feedId === identity.feedId) {
        return post;
      }
      if (identity.tid && current.tid === identity.tid) {
        return post;
      }
      if (identity.fkey && identity.uin && current.fkey === identity.fkey && current.uin === identity.uin) {
        return post;
      }
    }

    return null;
  }

  function removeFlagUi(post) {
    clearAutoHideTimer(post);
    post.classList.remove("qzone-deads-flagged");
    const badge = post.querySelector(":scope > .qzone-deads-badge");
    if (badge) {
      badge.remove();
    }
  }

  function setBadgeState(badge, text, buttonText, buttonVisible) {
    const label = badge.querySelector("span");
    const button = badge.querySelector("button");
    label.textContent = text;
    button.textContent = buttonText;
    button.style.display = buttonVisible ? "" : "none";
  }

  function ensureFlagBadge(post) {
    ensurePostPosition(post);
    post.classList.add("qzone-deads-flagged");
    let badge = post.querySelector(":scope > .qzone-deads-badge");
    const identity = getPostIdentity(post);
    if (!badge) {
      badge = document.createElement("div");
      badge.className = "qzone-deads-badge";
      badge.innerHTML = `
        <span>疑似广告</span>
        <button type="button">隐藏</button>
      `;
      const button = badge.querySelector("button");
      button.addEventListener("click", async () => {
        badge.dataset.busy = "1";
        const currentPost = findPostByIdentity(identity) || post;
        const ok = await hidePost(currentPost, currentPost.dataset.qzoneDeadsReason || post.dataset.qzoneDeadsReason || "manual-action");
        badge.dataset.busy = "0";
        if (!ok) {
          button.textContent = "重试隐藏";
          return;
        }
        removeFlagUi(currentPost);
        if (currentPost !== post) {
          removeFlagUi(post);
        }
      });
      post.appendChild(badge);
    }
    return badge;
  }

  function markPostForManual(post, result) {
    const badge = ensureFlagBadge(post);
    badge.dataset.busy = "0";
    setBadgeState(
      badge,
      `疑似广告 ${result.score ? `(分数 ${result.score})` : ""}`.trim(),
      "隐藏",
      true
    );
  }

  function clearAutoHideTimer(post) {
    const timer = state.autoHideTimers.get(post);
    if (timer) {
      window.clearTimeout(timer);
      state.autoHideTimers.delete(post);
    }
  }

  function markPostForAuto(post, result) {
    const badge = ensureFlagBadge(post);
    badge.dataset.busy = "1";
    setBadgeState(
      badge,
      `疑似广告 ${result.score ? `(分数 ${result.score})` : ""}，即将隐藏`.trim(),
      "",
      false
    );
  }

  function scheduleAutoHide(post, reason) {
    const identity = getPostIdentity(post);
    clearAutoHideTimer(post);
    const timer = window.setTimeout(async () => {
      state.autoHideTimers.delete(post);
      const currentPost = findPostByIdentity(identity) || post;
      if (currentPost !== post) {
        removeFlagUi(post);
      }
      const ok = await hidePost(currentPost, reason);
      if (!ok) {
        const badge = ensureFlagBadge(currentPost);
        badge.dataset.busy = "0";
        setBadgeState(badge, "自动隐藏失败，可手动重试", "隐藏", true);
      }
    }, state.settings.autoHideDelayMs);
    state.autoHideTimers.set(post, timer);
  }

  function countKeywordHits(text) {
    const lower = text.toLowerCase();
    let hits = 0;
    for (const keyword of state.settings.adKeywords) {
      if (lower.includes(keyword.toLowerCase())) {
        hits += 1;
      }
    }
    return hits;
  }

  function getKeywordWeight(keyword) {
    const direct = state.settings.weightedKeywords[keyword];
    if (typeof direct === "number") {
      return direct;
    }
    return 1;
  }

  function scoreKeywords(text) {
    const lower = text.toLowerCase();
    let score = 0;
    const matches = [];
    for (const keyword of state.settings.adKeywords) {
      if (!lower.includes(keyword.toLowerCase())) {
        continue;
      }
      const weight = getKeywordWeight(keyword);
      score += weight;
      matches.push({ keyword, weight, source: "keyword" });
    }
    return { score, matches };
  }

  function scoreHeuristics(text) {
    let score = 0;
    const matches = [];
    for (const item of state.settings.heuristicPatterns) {
      try {
        const regex = new RegExp(item.pattern, "i");
        if (!regex.test(text)) {
          continue;
        }
        const weight = Math.max(1, Number(item.weight) || 1);
        score += weight;
        matches.push({ keyword: item.label || item.pattern, weight, source: "heuristic" });
      } catch (error) {
        log("Invalid heuristic pattern skipped", item, error);
      }
    }
    return { score, matches };
  }

  function hasSponsoredMarker(text) {
    return state.settings.sponsoredMarkerPatterns.some((pattern) => text.includes(pattern));
  }

  function classifyPost(post) {
    const text = getPostText(post);
    const keywordHits = countKeywordHits(text);
    const keywordScore = scoreKeywords(text);
    const heuristicScore = scoreHeuristics(text);
    const sponsored = hasSponsoredMarker(text);
    const score = keywordScore.score + heuristicScore.score;
    const isAd = sponsored || score >= state.settings.keywordScoreThreshold;
    return {
      isAd,
      text,
      keywordHits,
      sponsored,
      score,
      matches: [...keywordScore.matches, ...heuristicScore.matches]
    };
  }

  function matchesText(node, regex) {
    return regex.test(getNodeText(node));
  }

  function isHideActionText(text) {
    const normalized = String(text || "").replace(/\s+/g, "");
    if (!normalized || BLOCKED_HIDE_TEXT_RE.test(normalized)) {
      return false;
    }
    return HIDE_TEXT_RE.test(normalized) || HIDE_TEXT_FALLBACK_RE.test(normalized);
  }

  function isVisible(node) {
    if (!node || !(node instanceof Element)) {
      return false;
    }
    const style = window.getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = node.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  }

  function getRectCenter(node) {
    const rect = node.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };
  }

  function getDistanceBetweenNodes(a, b) {
    if (!a || !b) {
      return Number.POSITIVE_INFINITY;
    }
    const ca = getRectCenter(a);
    const cb = getRectCenter(b);
    const dx = ca.x - cb.x;
    const dy = ca.y - cb.y;
    return Math.sqrt((dx * dx) + (dy * dy));
  }

  function clickNode(node) {
    if (!node) {
      return false;
    }
    node.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    node.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    node.click();
    return true;
  }

  function hoverNode(node) {
    if (!node) {
      return false;
    }
    const rect = typeof node.getBoundingClientRect === "function"
      ? node.getBoundingClientRect()
      : { left: 0, top: 0, width: 1, height: 1 };
    const clientX = rect.left + Math.max(1, Math.min(rect.width || 1, 6));
    const clientY = rect.top + Math.max(1, Math.min(rect.height || 1, 6));

    node.dispatchEvent(new MouseEvent("mouseenter", {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX,
      clientY
    }));
    node.dispatchEvent(new MouseEvent("mouseover", {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX,
      clientY
    }));
    node.dispatchEvent(new MouseEvent("mousemove", {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX,
      clientY
    }));
    return true;
  }

  function findDirectHideButton(scope) {
    const specific = queryAllSafe(scope, state.settings.hideActionSelectors)
      .find((node) => isVisible(node) && isHideActionText(getNodeText(node)));
    if (specific) {
      return specific;
    }
    const candidates = queryAllSafe(scope, state.settings.actionButtonSelectors);
    return candidates.find((node) => isVisible(node) && isHideActionText(getNodeText(node))) || null;
  }

  function findMenuTrigger(post) {
    const selectorMatch = queryAllSafe(post, state.settings.menuTriggerSelectors)[0];
    if (selectorMatch) {
      return selectorMatch;
    }
    const generic = queryAllSafe(post, state.settings.actionButtonSelectors);
    return generic.find((node) => matchesText(node, MENU_TEXT_RE)) || null;
  }

  function findMenuHideButton(menuTrigger) {
    const containers = queryAllSafe(document, state.settings.menuContainerSelectors)
      .filter((node) => isVisible(node))
      .sort((left, right) => {
        const leftDistance = getDistanceBetweenNodes(menuTrigger, left);
        const rightDistance = getDistanceBetweenNodes(menuTrigger, right);
        return leftDistance - rightDistance;
      });

    for (const container of containers) {
      if (state.settings.debug) {
        const menuTexts = queryAllSafe(container, state.settings.actionButtonSelectors)
          .map((node) => getNodeText(node))
          .filter(Boolean);
        log("Visible menu candidates", {
          distance: getDistanceBetweenNodes(menuTrigger, container),
          texts: menuTexts
        });
      }
      const specific = queryAllSafe(container, state.settings.hideActionSelectors)
        .find((node) => isVisible(node) && isHideActionText(getNodeText(node)));
      if (specific) {
        return specific;
      }
    }

    const roots = queryAllSafe(document, state.settings.menuItemRootSelectors)
      .filter((node) => isVisible(node))
      .sort((left, right) => {
        const leftDistance = getDistanceBetweenNodes(menuTrigger, left);
        const rightDistance = getDistanceBetweenNodes(menuTrigger, right);
        return leftDistance - rightDistance;
      });
    for (const root of roots) {
      const direct = findDirectHideButton(root);
      if (direct) {
        return direct;
      }
    }

    const fallbackCandidates = queryAllSafe(document, state.settings.hideActionSelectors)
      .filter((node) => isVisible(node) && isHideActionText(getNodeText(node)))
      .sort((left, right) => {
        const leftDistance = getDistanceBetweenNodes(menuTrigger, left);
        const rightDistance = getDistanceBetweenNodes(menuTrigger, right);
        return leftDistance - rightDistance;
      });
    return fallbackCandidates[0] || null;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function expandPostIfNeeded(post) {
    const directToggle = post.querySelector(".f-info.qz_info_cut a[data-cmd='qz_toggle'], .f-info a[data-cmd='qz_toggle']");
    if (directToggle && post.dataset.qzoneDeadsExpanded !== "1" && isVisible(directToggle)) {
      post.dataset.qzoneDeadsExpanded = "1";
      clickNode(directToggle);
      await sleep(260);
      return true;
    }

    const candidates = queryAllSafe(post, state.settings.expandTextSelectors)
      .filter((node) => isVisible(node));
    const expandButton = candidates.find((node) => {
      const text = getNodeText(node).replace(/\s+/g, "");
      return /展开全文|全文|展开/.test(text);
    });
    if (!expandButton || post.dataset.qzoneDeadsExpanded === "1") {
      return false;
    }
    post.dataset.qzoneDeadsExpanded = "1";
    clickNode(expandButton);
    await sleep(220);
    return true;
  }

  async function hidePost(post, reason) {
    try {
      if (!post || !post.isConnected) {
        log("hidePost skipped: post missing or detached");
        return false;
      }
      if (post.dataset.qzoneDeadsHandled === "1") {
        return false;
      }
      if (state.settings.moderationMode === "auto" && state.hiddenCount >= state.settings.maxAutoHidePerRun) {
        log("Auto-hide limit reached");
        return false;
      }

      post.dataset.qzoneDeadsHandled = "1";
      post.dataset.qzoneDeadsReason = reason;
      removeFlagUi(post);

      const directButton = findDirectHideButton(post);
      if (directButton) {
        log("Direct hide button clicked", reason);
        const clicked = clickNode(directButton);
        if (clicked) {
          state.hiddenCount += 1;
        }
        if (!clicked) {
          delete post.dataset.qzoneDeadsHandled;
        }
        return clicked;
      }

      const menuTrigger = findMenuTrigger(post);
      if (!menuTrigger) {
        log("Menu trigger not found");
        delete post.dataset.qzoneDeadsHandled;
        return false;
      }

      hoverNode(menuTrigger);
      await sleep(160);
      clickNode(menuTrigger);
      await sleep(260);

      let hideButton = findMenuHideButton(menuTrigger);
      if (!hideButton) {
        hoverNode(menuTrigger);
        await sleep(320);
        hideButton = findMenuHideButton(menuTrigger);
      }

      if (!hideButton) {
        log("Hide menu item not found after opening menu");
        delete post.dataset.qzoneDeadsHandled;
        return false;
      }

      log("Menu hide button clicked", reason);
      const clicked = clickNode(hideButton);
      if (clicked) {
        state.hiddenCount += 1;
        return true;
      }

      delete post.dataset.qzoneDeadsHandled;
      return false;
    } catch (error) {
      log("hidePost crashed", error);
      if (post?.dataset) {
        delete post.dataset.qzoneDeadsHandled;
      }
      return false;
    }
  }

  async function applyMode(mode, persist) {
    state.settings.moderationMode = mode === "manual" ? "manual" : "auto";
    state.settings.autoHide = state.settings.moderationMode === "auto";
    renderController();
    clearPostMarkers();
    state.hiddenCount = 0;
    if (persist) {
      await new Promise((resolve) => {
        chrome.storage.sync.set({
          moderationMode: state.settings.moderationMode,
          autoHide: state.settings.autoHide
        }, resolve);
      });
    }
    await scanOnce();
  }

  async function scanOnce() {
    if (!state.settings.enabled) {
      return;
    }

    const posts = findPosts();
    for (const post of posts) {
      try {
        if (post.dataset.qzoneDeadsProcessed === "1") {
          continue;
        }

        await expandPostIfNeeded(post);

        const result = classifyPost(post);
        post.dataset.qzoneDeadsProcessed = "1";
        post.dataset.qzoneDeadsScore = String(result.score);

        if (!result.isAd) {
          continue;
        }

        post.dataset.qzoneDeadsFlagged = "1";
        post.dataset.qzoneDeadsReason = result.sponsored ? "sponsored-marker" : `keyword-score-${result.score}`;
        log("Ad-like post detected", {
          keywordHits: result.keywordHits,
          score: result.score,
          sponsored: result.sponsored,
          matches: result.matches,
          sample: result.text.slice(0, 80)
        });

        if (state.settings.moderationMode === "manual") {
          markPostForManual(post, result);
          continue;
        }

        markPostForAuto(post, result);
        scheduleAutoHide(post, post.dataset.qzoneDeadsReason);
      } catch (error) {
        log("scanOnce post failed", error, post);
        delete post.dataset.qzoneDeadsProcessed;
      }
    }
  }

  function observeFeed() {
    if (state.observer) {
      state.observer.disconnect();
    }

    state.observer = new MutationObserver(() => {
      window.clearTimeout(state.scanTimer);
      state.scanTimer = window.setTimeout(() => {
        scanOnce().catch((error) => log("Scan error:", error));
      }, 400);
    });

    state.observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function restartPeriodicScan() {
    if (state.periodicTimer) {
      window.clearInterval(state.periodicTimer);
    }
    state.periodicTimer = window.setInterval(() => {
      scanOnce().catch((error) => log("Periodic scan error:", error));
    }, state.settings.scanIntervalMs);
  }

  async function refreshSettings() {
    state.settings = await loadSettings();
    ensureController();
    renderController();
    log("Settings loaded", state.settings);
    await scanOnce();
  }

  function watchStorage() {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "sync") {
        return;
      }
      for (const key of Object.keys(changes)) {
        state.settings[key] = changes[key].newValue;
      }
      state.settings = normalizeSettings(state.settings);
      renderController();
      clearPostMarkers();
      state.hiddenCount = 0;
      restartPeriodicScan();
      log("Settings updated from storage");
      scanOnce().catch((error) => log("Scan error after settings update:", error));
    });
  }

  async function start() {
    if (state.started) {
      return;
    }
    state.started = true;
    ensureController();
    await refreshSettings();
    observeFeed();
    watchStorage();
    restartPeriodicScan();
  }

  start().catch((error) => {
    console.error("[QzoneDeads] Startup failed:", error);
  });
})();
