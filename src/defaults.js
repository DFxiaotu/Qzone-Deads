(function () {
  const defaults = {
    enabled: true,
    autoHide: true,
    moderationMode: "auto",
    debug: false,
    scanIntervalMs: 2500,
    autoHideDelayMs: 2000,
    keywordScoreThreshold: 4,
    maxAutoHidePerRun: 20,
    textSelectors: [
      ".f-info.qz_info_cut",
      ".f-info",
      ".f-ct",
      ".txt-box"
    ],
    expandTextSelectors: [
      ".f-info.qz_info_cut a[data-cmd='qz_toggle']",
      ".f-info a[data-cmd='qz_toggle']",
      ".f-info a",
      ".f-info .f-more",
      ".f-ct a",
      ".txt-box a"
    ],
    postSelectors: [
      ".f-single",
      "li.f-single",
      "li[id^='fct_']"
    ],
    menuTriggerSelectors: [
      ".user-op .arrow-down[data-cmd='qz_opr_more']",
      ".user-op .arrow-down[data-moreoperate='1']",
      ".user-op .arrow-down",
      ".arrow-down[data-cmd='qz_opr_more']",
      ".arrow-down"
    ],
    menuContainerSelectors: [
      "#qz_feeds_more_operate",
      ".qz-bubble.f-op-bubble",
      ".qz-bubble"
    ],
    actionButtonSelectors: [
      "button",
      "a",
      "span",
      "li"
    ],
    hideActionSelectors: [
      "a.qz_fop_prevent",
      ".qz-bubble a.qz_fop_prevent",
      "a[data-clicklog='prevent']"
    ],
    menuItemRootSelectors: [
      ".qz-bubble",
      ".qz_menu",
      ".ui-popup",
      ".mod_menu",
      ".menu_item",
      ".qz_fop_menu"
    ],
    sponsoredMarkerPatterns: [
      "广告",
      "推广",
      "赞助",
      "商务合作",
      "宝搜索",
      "复制全文打开",
      "淘金币"
    ],
    weightedKeywords: {
      "宝搜索": 4,
      "复制全文打开": 4,
      "淘金币": 3,
      "消费券": 3,
      "全都一折": 3,
      "加了就送": 3,
      "一折": 2,
      "领券": 2,
      "返利": 2,
      "下单": 2,
      "扫码": 2,
      "课程报名": 2,
      "贴贴唇泥": 3,
      "3支33": 3,
      "加微信": 2,
      "vx": 2,
      "vx:": 2,
      "v信": 2,
      "威信": 2,
      "私聊我": 2,
      "咨询客服": 2,
      "点击链接": 2,
      "官网": 1,
      "代理": 2,
      "爆款": 1,
      "全网最低": 2,
      "招募": 1,
      "加盟": 2,
      "微商": 2,
      "精准引流": 3,
      "副业": 1,
      "赚钱": 1,
      "日入": 2,
      "红包返现": 2,
      "课程": 1
    },
    heuristicPatterns: [
      {
        label: "taobao-code",
        pattern: "\\b[A-Za-z0-9]{6,}\\$://\\s*[A-Z]{1,4}\\d{2,}",
        weight: 4
      },
      {
        label: "coupon-flow",
        pattern: "复制全文打开.{0,12}(宝搜索|淘宝|tb)",
        weight: 4
      },
      {
        label: "price-pack",
        pattern: "\\d+支\\d+|\\d+元\\d+件|\\d+件\\d+",
        weight: 2
      },
      {
        label: "traffic-style",
        pattern: "(加了就送|领券|下单|返现|消费券).{0,12}(扫码|宝搜索|点击链接|咨询)",
        weight: 3
      }
    ],
    adKeywords: [
      "加微信",
      "vx",
      "vx:",
      "v信",
      "威信",
      "扫码",
      "领券",
      "下单",
      "私聊我",
      "咨询客服",
      "点击链接",
      "官网",
      "代理",
      "返利",
      "爆款",
      "全网最低",
      "招募",
      "加盟",
      "微商",
      "课程报名",
      "精准引流",
      "副业",
      "赚钱",
      "日入",
      "红包返现",
      "一折",
      "全都一折",
      "加了就送",
      "宝搜索",
      "淘金币",
      "消费券",
      "复制全文打开",
      "课程",
      "贴贴唇泥",
      "3支33"
    ]
  };

  globalThis.QZONE_DEADS_DEFAULTS = defaults;
})();
