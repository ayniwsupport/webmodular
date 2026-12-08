'use strict';

/* ============================================================================
       * 16. Compliance & Legal Documents (English Only, Main + Welcome Footer)
       * ============================================================================ */
      (function initComplianceModule() {
        const SUPPORT_EMAIL = 'ayniwsupport@gmail.com';
        const PRICE_USD = '$20 USD';
        const DOCS = {
          pricing: [
            '<h3>Ayn Lifetime License — One-Time Purchase (' + PRICE_USD + ')</h3>',
            '<p><strong>Price &amp; License Type:</strong> Full access to Ayn at <strong>' + PRICE_USD + '</strong> is a <strong>one-time purchase</strong> license. There are <strong>no recurring subscription charges</strong>, and Ayn <strong>does not sell AI model tokens or metered API credits</strong>.</p>',
            '<p><strong>Bring Your Own API Key (BYOK) &amp; Local Storage:</strong> Users supply their own API keys from supported third-party LLM providers (such as Google Gemini, Anthropic, OpenAI, Qwen, or DeepSeek). Configuration data, conversation transcripts, memory vault cards, and user profile summaries are stored locally in the user\u2019s browser/device, and requests are sent directly from the user\u2019s session to their selected provider.</p>',
            '<p><strong>Support &amp; Billing Inquiries:</strong> For licensing, purchase, or technical assistance, contact <span>' + SUPPORT_EMAIL + '</span>.</p>'
          ].join(''),
          privacy: [
            '<h3>Privacy Policy</h3>',
            '<p><strong>Effective Date:</strong> December 2, 2026 · <strong>Support Contact:</strong> <span>' + SUPPORT_EMAIL + '</span></p>',
            '<ul>',
            '<li><strong>Local-First Storage:</strong> Ayn stores your settings, selected language/theme/voice preferences, conversation turns, memory cards, and user profile summaries locally in your browser storage. Ayn does not operate a central server to collect or store your personal chats or API keys.</li>',
            '<li><strong>Third-Party AI Providers:</strong> When you interact with Ayn, your prompts and relevant conversation/document context are transmitted directly to the AI model provider whose API key you configured. That provider processes requests under its own privacy policy.</li>',
            '<li><strong>User Control:</strong> You can export or delete your stored memory cards, remove your API key, or clear local browser data at any time.</li>',
            '<li><strong>Contact Us:</strong> Questions regarding privacy or data handling can be sent to <span>' + SUPPORT_EMAIL + '</span>.</li>',
            '</ul>'
          ].join(''),
          terms: [
            '<h3>Terms of Service</h3>',
            '<p><strong>Effective Date:</strong> December 2, 2026 · <strong>Support Contact:</strong> <span>' + SUPPORT_EMAIL + '</span></p>',
            '<ul>',
            '<li><strong>One-Time Purchase License:</strong> Purchasing Ayn for <strong>' + PRICE_USD + '</strong> grants a non-exclusive license to use the Ayn software in compliance with these Terms and our Acceptable Use Policy. This is a one-time license and does not include third-party AI model usage quotas or tokens.</li>',
            '<li><strong>Third-Party API Responsibility:</strong> You are solely responsible for your own third-party LLM API keys, compliance with your chosen provider\u2019s terms, and any usage charges billed directly by that provider.</li>',
            '<li><strong>Disclaimer &amp; Limitation of Liability:</strong> Ayn is provided "as is" and "as available". To the maximum extent permitted by applicable law, Ayn and its developer are not liable for indirect, incidental, special, or consequential damages, or for interruptions caused by third-party APIs, browsers, or networks.</li>',
            '<li><strong>Support &amp; Changes:</strong> Support is available at <span>' + SUPPORT_EMAIL + '</span>. Terms may be updated on https://www.ayniw.io/.</li>',
            '</ul>'
          ].join(''),
          aup: [
            '<h3>Acceptable Use Policy (AUP)</h3>',
            '<p><strong>Effective Date:</strong> December 2, 2026 · <strong>Support Contact:</strong> <span>' + SUPPORT_EMAIL + '</span></p>',
            '<p>By using Ayn, you agree <strong>not</strong> to use the assistant or service for any of the following prohibited activities:</p>',
            '<ul>',
            '<li><strong>No NSFW or Sexually Explicit Content:</strong> Do not generate, request, share, or facilitate sexually explicit content, pornography, erotica, or non-consensual sexual material.</li>',
            '<li><strong>Child Safety:</strong> Strict zero tolerance for child sexual abuse material (CSAM), exploitation, grooming, or any content harmful to minors.</li>',
            '<li><strong>Violence, Self-Harm &amp; Abuse:</strong> Do not generate content promoting violence, physical harm, suicide or self-harm instruction/encouragement, harassment, or hate speech.</li>',
            '<li><strong>Illegal Acts &amp; Security Abuse:</strong> Do not use Ayn for illegal activities, fraud, scams, malware, cyberattacks, unauthorized access, or instructions for dangerous or unlawful acts.</li>',
            '<li><strong>Guardrail Circumvention &amp; Rights:</strong> Do not attempt to bypass safety controls or violate intellectual property, privacy, or third-party model provider terms.</li>',
            '</ul>',
            '<p>To report abuse or compliance concerns, contact <span>' + SUPPORT_EMAIL + '</span>.</p>'
          ].join('')
        };

        function openLegalDoc(docKey) {
          const modal = document.getElementById('legalComplianceModal');
          const bodyEl = document.getElementById('legalDocContent');
          if (!modal || !bodyEl) return;
          const key = DOCS[docKey] ? docKey : 'pricing';
          bodyEl.innerHTML = DOCS[key];
          modal.querySelectorAll('[data-legal-doc]').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.getAttribute('data-legal-doc') === key);
          });
          modal.classList.remove('hidden');
        }

        function closeLegalDoc() {
          const modal = document.getElementById('legalComplianceModal');
          if (modal) modal.classList.add('hidden');
        }

        document.addEventListener('DOMContentLoaded', function () {
          const map = [
            ['openLegalPricingBtn', 'pricing'],
            ['openLegalPrivacyBtn', 'privacy'],
            ['openLegalTermsBtn', 'terms'],
            ['openLegalAupBtn', 'aup'],
            ['welLegalPricingBtn', 'pricing'],
            ['welLegalPrivacyBtn', 'privacy'],
            ['welLegalTermsBtn', 'terms'],
            ['welLegalAupBtn', 'aup'],
            ['legalTabPricing', 'pricing'],
            ['legalTabPrivacy', 'privacy'],
            ['legalTabTerms', 'terms'],
            ['legalTabAup', 'aup']
          ];
          map.forEach(function (item) {
            const el = document.getElementById(item[0]);
            if (el) el.addEventListener('click', function () { openLegalDoc(item[1]); });
          });
          const closeBtn = document.getElementById('closeLegalModalBtn');
          if (closeBtn) {
            closeBtn.textContent = 'Close';
            closeBtn.addEventListener('click', closeLegalDoc);
          }
          const modal = document.getElementById('legalComplianceModal');
          if (modal) {
            modal.addEventListener('click', function (e) {
              if (e.target === modal) closeLegalDoc();
            });
          }
          function syncHashDoc() {
            const h = (window.location.hash || '').replace(/^#/, '').toLowerCase();
            if (DOCS[h]) openLegalDoc(h);
          }
          window.addEventListener('hashchange', syncHashDoc);
          syncHashDoc();
        });
})();
