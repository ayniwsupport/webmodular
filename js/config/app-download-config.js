/* ============================================================================
 * Ayuni 原生移动客户端（iOS / Android）下载配置（纯代码级开关）
 *
 * 上线说明：
 * - status: 'coming_soon' -> 界面自动显示为只读「即将上线」预告态，不可点击，避免误点
 * - status: 'available' 或 'testflight' -> 自动恢复可点击下载与扫码二维码
 * ============================================================================ */
(function initAyuniAppDownloadConfig(globalScope) {
  'use strict';

  const userCfg = globalScope.AYN_APP_DOWNLOAD_CONFIG || {};
  const cfg = Object.assign({
    enabled: true,
    ios: Object.assign({
      enabled: true,
      status: 'coming_soon', // 可选：'available' | 'testflight' | 'coming_soon'
      url: 'https://apps.apple.com/app/ayuni'
    }, userCfg.ios || {}),
    android: Object.assign({
      enabled: true,
      status: 'coming_soon', // 可选：'available' | 'coming_soon'
      url: 'https://www.ayniw.io/download/ayuni-android.apk'
    }, userCfg.android || {})
  }, userCfg);

  if (userCfg.ios) cfg.ios = Object.assign({}, cfg.ios, userCfg.ios);
  if (userCfg.android) cfg.android = Object.assign({}, cfg.android, userCfg.android);

  globalScope.AYN_APP_DOWNLOAD_CONFIG = cfg;

  const AyuniDownloadConfig = {
    isEnabled: function () {
      return !!(globalScope.AYN_APP_DOWNLOAD_CONFIG && globalScope.AYN_APP_DOWNLOAD_CONFIG.enabled);
    },
    getPlatform: function (pid) {
      const c = globalScope.AYN_APP_DOWNLOAD_CONFIG || {};
      return c[pid] || null;
    },
    isPlatformEnabled: function (pid) {
      if (!this.isEnabled()) return false;
      const p = this.getPlatform(pid);
      return !!(p && p.enabled !== false);
    },
    isComingSoon: function (pid) {
      const p = this.getPlatform(pid);
      if (!p || p.enabled === false) return true;
      return String(p.status || '').toLowerCase() === 'coming_soon';
    },
    areAllComingSoon: function () {
      if (!this.isEnabled()) return true;
      const iosLive = this.isPlatformEnabled('ios') && !this.isComingSoon('ios');
      const andLive = this.isPlatformEnabled('android') && !this.isComingSoon('android');
      return !iosLive && !andLive;
    }
  };

  // 同时导出 ui-controller.js 读取的标准名 AyuniDownloadConfig 及兼容别名 AyuniAppDownloadConfig
  globalScope.AyuniDownloadConfig = AyuniDownloadConfig;
  globalScope.AyuniAppDownloadConfig = AyuniDownloadConfig;
})(window);
