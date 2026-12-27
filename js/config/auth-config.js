/* ============================================================================
 * Ayuni Identity & Billing Auth Configuration
 * - enabled: set to false to hide auth entry and skip auto-init
 * - apiBase: auth backend origin (pricing, paywall toggle & providers are loaded dynamically from /api/billing/config)
 * - devDefaultTestAmount: default quick-fill test amount in DEV panel (localhost / DEBUG_MODE only)
 * ============================================================================ */
window.AYN_AUTH_CONFIG = {
  enabled: true,
  apiBase: 'https://auth.ayniw.io',
  devDefaultTestAmount: 0.1
};
