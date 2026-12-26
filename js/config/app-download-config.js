/* ============================================================================
 * Ayuni 原生移动客户端下载配置（已关闭：未完成前不展示下载入口与提示）
 * ============================================================================ */
(function initAyuniAppDownloadConfig(globalScope) {
  'use strict';

  const cfg = {
    enabled: false,
    ios: { enabled: false, status: 'disabled', url: '' },
    android: { enabled: false, status: 'disabled', url: '' }
  };

  globalScope.AYN_APP_DOWNLOAD_CONFIG = cfg;

  const AyuniDownloadConfig = {
    isEnabled: function () { return false; },
    getPlatform: function () { return null; },
    isPlatformEnabled: function () { return false; },
    isComingSoon: function () { return false; },
    areAllComingSoon: function () { return false; }
  };

  globalScope.AyuniDownloadConfig = AyuniDownloadConfig;
  globalScope.AyuniAppDownloadConfig = AyuniDownloadConfig;
})(window);
