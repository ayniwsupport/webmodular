/* ============================================================================
 * Ayuni Identity & Billing Auth Configuration
 * - enabled: set to false to hide auth entry and skip auto-init
 * - apiBase: auth backend origin
 * - devDefaultTestAmount: default quick-fill test amount in DEV panel
 * - paymentProviders: 前台支付方式总开关（与后台 /api/billing/config 取交集，并决定前端展示顺序）
 *     * 简写：creem: true / false
 *     * 进阶：stripe: { enabled: true, kind: 'card' }  // kind 可选 'card' | 'crypto' | 'generic'
 * - allowUnknownProviders: 后台下发但未在 paymentProviders 中声明的新渠道，默认 false（必须前台显式开启）
 * ============================================================================ */
window.AYN_AUTH_CONFIG = {
  enabled: true,
  apiBase: 'https://auth.ayniw.io',
  devDefaultTestAmount: 0.1,
  paymentProviders: {
    creem: false,
    nowpayments: false
  },
  allowUnknownProviders: false
};
