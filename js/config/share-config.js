/* ============================================================================
 * Ayuni 社交媒体分享代码级配置（纯代码控制，不放入界面“服务”开关）
 *
 * 说明：
 * - 本地的「长图 / 3:4 分页卡片导出」与「富文本排版复制」始终可用，不受下方开关限制。
 * - 下方开关专门控制【分享到社交媒体】（网页短链、手机扫码及各社交平台直发）是否上线。
 * - e2eeLinkEnabled 控制是否展示「端到端加密链接」选项（默认 false 隐藏，设为 true 恢复）。
 * ============================================================================ */
(function initAyuniShareConfig(globalScope) {
  'use strict';

  const DEFAULT_PLATFORMS = {
    x: true,
    linkedin: true,
    weibo: true
  };

  const userCfg = globalScope.AYN_SHARE_CONFIG || {};
  const cfg = Object.assign({
    // 社交媒体分享总开关：设为 false 即下线「网页链接 / 扫码 & 社交直发」，仅保留本地长图与富文本复制
    socialMediaEnabled: true,
    // 端到端加密分享链接开关：默认 false（隐藏端到端加密选项，仅展示公开链接；设为 true 可重新开启）
    e2eeLinkEnabled: false,
    // 上传文档分享开关：默认 false（用户本地上传的 PDF/DOCX/MD/TXT 等文档禁止分享，设为 true 可放开）
    allowUploadedDocShare: false,
    // 单个社交平台直发开关（仅当 socialMediaEnabled 为 true 时生效）
    platforms: Object.assign({}, DEFAULT_PLATFORMS, userCfg.platforms || {}),
    // 网页分享链接默认过期天数（1 ~ 30）
    defaultExpireDays: 7,
    // 分享存储接口地址（默认同域 Pages Function，后续迁自建服务器可改此处）
    shareApiUrl: '/api/share',
    // 手机与社交阅读页路径
    sharePagePath: '/share.html',
    // 无水印
    watermark: false
  }, userCfg);

  // Ensure nested platforms object is always merged cleanly
  cfg.platforms = Object.assign({}, DEFAULT_PLATFORMS, userCfg.platforms || {});
  globalScope.AYN_SHARE_CONFIG = cfg;

  const AyuniShareConfig = {
    isSocialMediaEnabled: function () {
      return !!(globalScope.AYN_SHARE_CONFIG && globalScope.AYN_SHARE_CONFIG.socialMediaEnabled === true);
    },

    isE2eeLinkEnabled: function () {
      return !!(globalScope.AYN_SHARE_CONFIG && globalScope.AYN_SHARE_CONFIG.e2eeLinkEnabled === true);
    },

    canShareUploadedDocs: function () {
      return !!(globalScope.AYN_SHARE_CONFIG && globalScope.AYN_SHARE_CONFIG.allowUploadedDocShare === true);
    },

    isPlatformEnabled: function (platformId) {
      if (!this.isSocialMediaEnabled()) return false;
      const p = globalScope.AYN_SHARE_CONFIG && globalScope.AYN_SHARE_CONFIG.platforms;
      return !!(p && p[platformId] === true);
    },

    getEnabledPlatforms: function () {
      if (!this.isSocialMediaEnabled()) return [];
      const p = (globalScope.AYN_SHARE_CONFIG && globalScope.AYN_SHARE_CONFIG.platforms) || {};
      return ['x', 'linkedin', 'weibo'].filter(function (k) { return p[k] === true; });
    }
  };

  globalScope.AyuniShareConfig = AyuniShareConfig;
})(window);
