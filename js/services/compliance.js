/* ============================================================================
 * 16. Compliance & Legal Documents (Alpine.js Store — English Only)
 * - Core Local-First App: Free ($0 USD), BYOK / Local Ollama
 * - Optional Unique @username Registration: One-Time Fee (default $5 USD, synced with /api/billing/config)
 * ============================================================================ */
'use strict';

(function initComplianceModule() {
  var SUPPORT_EMAIL = 'ayniwsupport@gmail.com';
  var CORE_PRICE_USD = '$\u20600\u2060 USD';

  function getUsernameFeeText() {
    var billing = null;
    try {
      if (window.Alpine && window.Alpine.store && window.Alpine.store('auth')) {
        billing = window.Alpine.store('auth').billing;
      } else if (window.AuthSDK && typeof window.AuthSDK.getState === 'function') {
        billing = window.AuthSDK.getState().billing;
      }
    } catch (_) {}
    var rawAmt = billing ? (billing.priceAmount !== undefined ? billing.priceAmount : billing.amount) : undefined;
    var parsed = (rawAmt !== undefined && rawAmt !== null && rawAmt !== '') ? Number(rawAmt) : NaN;
    var amount = (Number.isFinite(parsed) && parsed > 0) ? parsed : 5;
    var cur = String((billing && (billing.priceCurrency || billing.currency)) || 'usd').toUpperCase();
    var numStr = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
    return cur === 'USD' ? ('$\u2060' + numStr + '\u2060 USD') : (numStr + '\u2060 ' + cur);
  }

  function buildDocs() {
    var USERNAME_FEE = getUsernameFeeText();
    return {
      pricing: [
        '<h3>Pricing &amp; Terms of Service</h3>',
        '<p><strong>Effective Date:</strong> December 27, 2026 \u00b7 <strong>Support Contact:</strong> <span>' + SUPPORT_EMAIL + '</span></p>',
        '<p><strong>Core Local-First App (' + CORE_PRICE_USD + ' — Free):</strong> Full access to Ayuni\u2019s core local-first AI chat, memory vault, and reading/writing studio is <strong>free (' + CORE_PRICE_USD + ')</strong>. There are <strong>no recurring subscription charges</strong>, and Ayuni <strong>does not sell AI model tokens or metered API credits</strong>.</p>',
        '<p><strong>Optional Unique @username Registration (' + USERNAME_FEE + ' One-Time Fee):</strong> Registering a globally unique <code>@username</code> is <strong>strictly optional</strong>. You can sign in and use all local features without registering a username or making any payment. Claiming a unique <code>@username</code> requires a <strong>one-time activation fee of ' + USERNAME_FEE + '</strong> (processed via authorized third-party hosted payment gateways including Creem for credit/debit cards &amp; digital wallets, and NOWPayments for cryptocurrency). This fee covers anti-spam protection and unique handle reservation only; it does not include LLM API credits or cloud storage.</p>',
        '<p><strong>Bring Your Own API Key (BYOK) &amp; Local Storage:</strong> Users supply their own API keys from supported third-party LLM providers (such as Google Gemini, Anthropic, OpenAI, Qwen, DeepSeek, or local Ollama). Configuration data, conversation transcripts, memory vault cards, and user profile summaries are stored locally in the user\u2019s browser/device, and requests are sent directly from the user\u2019s session to their selected provider.</p>',
        '<h3>Terms of Service</h3>',
        '<ul>',
        '<li><strong>License Grant:</strong> Using Ayuni (' + CORE_PRICE_USD + ') grants a non-exclusive license to use the software in compliance with these Terms and our Acceptable Use Policy. This does not include third-party AI model usage quotas or tokens.</li>',
        '<li><strong>Unique Username Payments &amp; Non-Refundable Policy:</strong> Optional unique username activation (' + USERNAME_FEE + ') is processed through authorized third-party payment gateways (Creem as Merchant of Record for card/fiat payments, or NOWPayments for cryptocurrency). Because blockchain and digital settlements are irreversible and handle eligibility is provisioned immediately upon confirmation, all username registration fees are <strong>final and non-refundable</strong>.</li>',
        '<li><strong>Third-Party API Responsibility:</strong> You are solely responsible for your own third-party LLM API keys, compliance with your chosen provider\u2019s terms, and any usage charges billed directly by that provider.</li>',
        '<li><strong>Disclaimer &amp; Limitation of Liability:</strong> Ayuni is provided "as is" and "as available". To the maximum extent permitted by applicable law, Ayuni and its developer are not liable for indirect, incidental, special, or consequential damages, or for interruptions caused by third-party APIs, payment gateways, browsers, or networks.</li>',
        '<li><strong>Support &amp; Changes:</strong> Support is available at <span>' + SUPPORT_EMAIL + '</span>. Terms may be updated on https://www.ayniw.io/.</li>',
        '</ul>'
      ].join(''),
      privacy: [
        '<h3>Privacy Policy</h3>',
        '<p><strong>Effective Date:</strong> December 27, 2026 \u00b7 <strong>Support Contact:</strong> <span>' + SUPPORT_EMAIL + '</span></p>',
        '<ul>',
        '<li><strong>Local-First Storage:</strong> Ayuni stores your settings, selected language/theme/voice preferences, conversation turns, memory cards, and user profile summaries locally in your browser storage. Ayuni does not operate a central server to collect or store your personal chats or API keys.</li>',
        '<li><strong>Optional Identity &amp; Username Service:</strong> Signing in or registering a unique <code>@username</code> is optional. If you choose to sign in, your authentication token is stored independently in <code>site_auth_token</code> and strictly isolated from local workspace data and export/import backups. Only minimal identity credentials (such as your email/wallet address, UID, optional username, and payment order status) are processed by the authentication service.</li>',
        '<li><strong>Third-Party AI Providers:</strong> When you interact with Ayuni, your prompts and relevant conversation/document context are transmitted directly to the AI model provider whose API key you configured. That provider processes requests under its own privacy policy.</li>',
        '<li><strong>User Control:</strong> You can export or delete your stored memory cards, remove your API key, sign out, delete your optional identity account, or clear local browser data at any time.</li>',
        '<li><strong>Contact Us:</strong> Questions regarding privacy or data handling can be sent to <span>' + SUPPORT_EMAIL + '</span>.</li>',
        '</ul>'
      ].join(''),
      aup: [
        '<h3>Acceptable Use Policy (AUP)</h3>',
        '<p><strong>Effective Date:</strong> December 27, 2026 \u00b7 <strong>Support Contact:</strong> <span>' + SUPPORT_EMAIL + '</span></p>',
        '<p>By using Ayuni, you agree <strong>not</strong> to use the assistant, identity service, or unique usernames for any of the following prohibited activities:</p>',
        '<ul>',
        '<li><strong>No NSFW or Sexually Explicit Content:</strong> Do not generate, request, share, or facilitate sexually explicit content, pornography, erotica, or non-consensual sexual material.</li>',
        '<li><strong>Child Safety:</strong> Strict zero tolerance for child sexual abuse material (CSAM), exploitation, grooming, or any content harmful to minors.</li>',
        '<li><strong>Violence, Self-Harm &amp; Abuse:</strong> Do not generate content promoting violence, physical harm, suicide or self-harm instruction/encouragement, harassment, or hate speech.</li>',
        '<li><strong>Illegal Acts &amp; Security Abuse:</strong> Do not use Ayuni for illegal activities, fraud, scams, malware, cyberattacks, unauthorized access, or instructions for dangerous or unlawful acts.</li>',
        '<li><strong>Username Impersonation &amp; Rights:</strong> Do not register usernames that impersonate others, infringe trademarks, or violate applicable laws. Violating usernames may be suspended or revoked without refund.</li>',
        '</ul>',
        '<p>To report abuse or compliance concerns, contact <span>' + SUPPORT_EMAIL + '</span>.</p>'
      ].join('')
    };
  }

  function registerLegalStore() {
    if (typeof window.Alpine === 'undefined') return;
    window.Alpine.store('legal', {
      isOpen: false,
      doc: 'pricing',
      get html() {
        var docs = buildDocs();
        return docs[this.doc] || docs.pricing;
      },
      open: function (docKey) {
        var normKey = (docKey === 'terms') ? 'pricing' : docKey;
        var docs = buildDocs();
        this.doc = docs[normKey] ? normKey : 'pricing';
        this.isOpen = true;
      },
      close: function () {
        this.isOpen = false;
      },
      init: function () {
        var self = this;
        var syncHash = function () {
          var h = (window.location.hash || '').replace(/^#/, '').toLowerCase();
          if (h === 'pricing' || h === 'privacy' || h === 'terms' || h === 'aup') self.open(h);
        };
        window.addEventListener('hashchange', syncHash);
        syncHash();
      }
    });
  }

  document.addEventListener('alpine:init', registerLegalStore);
  if (window.Alpine && window.Alpine.store) registerLegalStore();

  window.AynLegal = {
    open: function (docKey) {
      if (window.Alpine && window.Alpine.store('legal')) {
        window.Alpine.store('legal').open(docKey);
      }
    },
    close: function () {
      if (window.Alpine && window.Alpine.store('legal')) {
        window.Alpine.store('legal').close();
      }
    }
  };
})();
