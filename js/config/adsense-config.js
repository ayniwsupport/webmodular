/* ============================================================================
 * Ayuni Google AdSense 纯代码级配置
 * 1. 提交审核前：将 clientId 改为你的 'ca-pub-XXXXXXXXXXXXXXXX'，保持 showAds: false
 *    （仅注入官方验证脚本，不展示空白广告框，最利于首次过审）。
 * 2. 审核通过后：在 AdSense 后台创建对应展示广告单元，填入 slots 中的 slot ID，
 *    再将 showAds 设为 true 即可在 guide.html 与 share.html 优雅展示广告。
 * ============================================================================ */
(function initAyuniAdSenseConfig(globalScope) {
  'use strict';

  const defaults = {
    enabled: false,              // 填入真实 clientId 后改为 true（审核阶段即可开启）
    showAds: false,              // 过审并填入下方 slots 广告单元 ID 后再改为 true
    clientId: 'ca-pub-9880628593249313',                // 示例：'ca-pub-1234567890123456'
    disableOnLocalhost: true,    // 本地调试自动静默关闭，避免触发无效流量警告
    slots: {
      guideBottom: '',           // guide.html 文末展示广告单元 ID（纯数字字符串）
      shareBottom: ''            // share.html 分享正文底部广告单元 ID（纯数字字符串）
    }
  };

  const user = globalScope.AYN_ADSENSE_CONFIG || {};
  const cfg = {
    enabled: user.enabled !== undefined ? !!user.enabled : defaults.enabled,
    showAds: user.showAds !== undefined ? !!user.showAds : defaults.showAds,
    clientId: String(user.clientId !== undefined ? user.clientId : defaults.clientId).trim(),
    disableOnLocalhost: user.disableOnLocalhost !== undefined ? !!user.disableOnLocalhost : defaults.disableOnLocalhost,
    slots: Object.assign({}, defaults.slots, user.slots || {})
  };

  globalScope.AYN_ADSENSE_CONFIG = cfg;
})(window);
