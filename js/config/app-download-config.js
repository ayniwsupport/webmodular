/* ============================================================================
 * Ayuni iOS & Android 客户端下载引导配置（纯代码级控制）
 * - enabled: 总开关，设为 false 即隐藏欢迎页与移动端遮罩中的下载引导区
 * - status: 'available'（已上架/可下载）| 'testflight'（内测）| 'coming_soon'（即将上线）
 * - url: App Store / TestFlight / Google Play / APK 直链
 * ============================================================================ */
(function initAyuniAppDownloadConfig(globalScope) {
  'use strict';

  const defaults = {
    enabled: true,
    ios: {
      enabled: true,
      status: 'available',
      url: 'https://apps.apple.com/app/ayuni'
    },
    android: {
      enabled: true,
      status: 'available',
      url: 'https://www.ayniw.io/download/ayuni-android.apk'
    }
  };

  const user = globalScope.AYN_APP_DOWNLOAD_CONFIG || {};
  const cfg = {
    enabled: user.enabled !== undefined ? !!user.enabled : defaults.enabled,
    ios: Object.assign({}, defaults.ios, user.ios || {}),
    android: Object.assign({}, defaults.android, user.android || {})
  };

  globalScope.AYN_APP_DOWNLOAD_CONFIG = cfg;

  globalScope.AyuniDownloadConfig = {
    isEnabled: function () {
      const c = globalScope.AYN_APP_DOWNLOAD_CONFIG;
      return !!(c && c.enabled && ((c.ios && c.ios.enabled) || (c.android && c.android.enabled)));
    },
    getPlatform: function (id) {
      const c = globalScope.AYN_APP_DOWNLOAD_CONFIG;
      if (!c || !c.enabled) return null;
      const p = c[id];
      return (p && p.enabled) ? p : null;
    }
  };
})(window);
