/* ============================================================================
 * Ayuni Linux Sandbox Frontend Configuration
 * - 仅 Linux 沙箱任务需要登录 + 注册 @username；普通网页查询/调研任务免登录
 * - 支持浏览器 Console 临时覆盖：
 *   localStorage.setItem('ayn_sandbox_api_base', 'https://你的worker地址')
 * ============================================================================ */
(function initAyuniSandboxConfig(globalScope) {
  'use strict';

  const defaults = {
    enabled: true,
    requireUsernameForSandbox: true,
    apiBase: 'https://sandbox.ayniw.io',
    defaultTimeoutMs: 60000
  };

  const user = globalScope.AYN_SANDBOX_CONFIG || {};
  globalScope.AYN_SANDBOX_CONFIG = {
    enabled: user.enabled !== undefined ? !!user.enabled : defaults.enabled,
    requireUsernameForSandbox: user.requireUsernameForSandbox !== undefined
      ? !!user.requireUsernameForSandbox
      : defaults.requireUsernameForSandbox,
    apiBase: String(user.apiBase !== undefined ? user.apiBase : defaults.apiBase).trim().replace(/\/+$/, ''),
    defaultTimeoutMs: Number(user.defaultTimeoutMs) || defaults.defaultTimeoutMs
  };
})(window);
