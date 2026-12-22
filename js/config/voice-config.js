/* ============================================================================
 * Ayuni 语音对话功能代码级配置（纯代码控制）
 *
 * 说明：
 * - enabled: false -> 保留主舞台「语音聊天」按钮展示但置灰禁用（不可点击），并拦截语音会话启动。
 * - enabled: true  -> 恢复主舞台「语音聊天」按钮可点击状态与完整语音对话能力。
 * ============================================================================ */
(function initAyuniVoiceConfig(globalScope) {
  'use strict';

  const userCfg = globalScope.AYN_VOICE_CONFIG || {};
  const cfg = Object.assign({
    // 语音聊天总开关：默认 false（设为 true 即可重新启用语音按钮与语音会话）
    enabled: false
  }, userCfg);

  globalScope.AYN_VOICE_CONFIG = cfg;

  const AyuniVoiceConfig = {
    isEnabled: function () {
      return !!(globalScope.AYN_VOICE_CONFIG && globalScope.AYN_VOICE_CONFIG.enabled === true);
    }
  };

  globalScope.AyuniVoiceConfig = AyuniVoiceConfig;
})(window);
