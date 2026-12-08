'use strict';

/* ============================================================================
       * 3. 品牌 SVG Logo 与页面标题/Favicon
       * ============================================================================ */
      let svgUidCounter = 0;

      function createBrandLogoSvg(size) {
        const s = Number(size) || 28;
        const uid = 'aynLogo_' + (++svgUidCounter);
        return (
          '<svg width="' + s + '" height="' + s + '" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="filter:saturate(2.2);">' +
          '<defs>' +
          '<radialGradient id="' + uid + '_back" cx="42%" cy="40%" r="58%">' +
          '<stop offset="0%" stop-color="#12241d" stop-opacity="0.98"/>' +
          '<stop offset="75%" stop-color="#0e1c16" stop-opacity="0.96"/>' +
          '<stop offset="100%" stop-color="#08100d" stop-opacity="0.95"/>' +
          '</radialGradient>' +
          '<radialGradient id="' + uid + '_body" cx="36%" cy="34%" r="68%">' +
          '<stop offset="0%" stop-color="#9ae0bc" stop-opacity="0.56"/>' +
          '<stop offset="55%" stop-color="#48a87e" stop-opacity="0.54"/>' +
          '<stop offset="100%" stop-color="#1c4c3a" stop-opacity="0.72"/>' +
          '</radialGradient>' +
          '<linearGradient id="' + uid + '_spec" x1="32" y1="7" x2="32" y2="27" gradientUnits="userSpaceOnUse">' +
          '<stop offset="0%" stop-color="#e1faee" stop-opacity="0.34"/>' +
          '<stop offset="100%" stop-color="#e1f5eb" stop-opacity="0"/>' +
          '</linearGradient>' +
          '</defs>' +
          '<circle cx="32" cy="32" r="29" fill="url(#' + uid + '_back)"/>' +
          '<circle cx="32" cy="32" r="26.5" fill="url(#' + uid + '_body)" stroke="rgba(167,243,208,0.5)" stroke-width="1.5"/>' +
          '<path d="M17.8 30.0 A14.5 14.5 0 0 1 46.2 30.0" stroke="#b9f5d7" stroke-width="3.2" stroke-linecap="round"/>' +
          '<ellipse cx="24.2" cy="37.2" rx="2.35" ry="3.1" transform="rotate(-6 24.2 37.2)" fill="#d1fae5" fill-opacity="0.95"/>' +
          '<ellipse cx="39.8" cy="37.2" rx="2.35" ry="3.1" transform="rotate(6 39.8 37.2)" fill="#d1fae5" fill-opacity="0.95"/>' +
          '<ellipse cx="32" cy="17.2" rx="16" ry="7" fill="url(#' + uid + '_spec)"/>' +
          '</svg>'
        );
      }


      function getProviderLogoSvg(providerId, size) {
        const s = Number(size) || 15;
        const uid = 'pLogo_' + (++svgUidCounter);
        if (providerId === 'gemini') {
          return (
            '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
            '<defs><linearGradient id="' + uid + '" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#60a5fa"/><stop offset="55%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#34d399"/>' +
            '</linearGradient></defs>' +
            '<path d="M12 2C12.7 7.6 16.4 11.3 22 12C16.4 12.7 12.7 16.4 12 22C11.3 16.4 7.6 12.7 2 12C7.6 11.3 11.3 7.6 12 2Z" fill="url(#' + uid + ')"/>' +
            '</svg>'
          );
        }
        if (providerId === 'anthropic') {
          return (
            '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
            '<path d="M13.85 4.5H16.6L21.5 19.5H18.55L13.85 4.5Z" fill="#e29578"/>' +
            '<path d="M7.45 4.5H10.3L15.15 19.5H12.2L11.05 15.85H6.55L5.4 19.5H2.5L7.45 4.5ZM7.3 13.45H10.3L8.8 8.45L7.3 13.45Z" fill="#f2b89b"/>' +
            '</svg>'
          );
        }
        if (providerId === 'openai') {
          return (
            '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
            '<g stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M12 3.2A4.1 4.1 0 0 1 16.1 7.3V11.2L12.7 9.2"/>' +
            '<path d="M19.6 7.6A4.1 4.1 0 0 1 18.1 13.2L14.7 15.1V11.2"/>' +
            '<path d="M19.6 16.4A4.1 4.1 0 0 1 14 17.9L10.6 15.9L14 14"/>' +
            '<path d="M12 20.8A4.1 4.1 0 0 1 7.9 16.7V12.8L11.3 14.8"/>' +
            '<path d="M4.4 16.4A4.1 4.1 0 0 1 5.9 10.8L9.3 8.9V12.8"/>' +
            '<path d="M4.4 7.6A4.1 4.1 0 0 1 10 6.1L13.4 8.1L10 10"/>' +
            '</g>' +
            '</svg>'
          );
        }
        if (providerId === 'qwen') {
          return (
            '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
            '<defs><linearGradient id="' + uid + '" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#a5b4fc"/><stop offset="100%" stop-color="#6366f1"/>' +
            '</linearGradient></defs>' +
            '<path d="M12 2.5L19.8 7V16L12 20.5L4.2 16V7L12 2.5Z" stroke="url(#' + uid + ')" stroke-width="2" stroke-linejoin="round"/>' +
            '<path d="M12 7.2L15.8 9.4V13.8L12 16L8.2 13.8V9.4L12 7.2Z" fill="url(#' + uid + ')"/>' +
            '<path d="M14.5 14.5L19.5 19.5" stroke="#a5b4fc" stroke-width="2" stroke-linecap="round"/>' +
            '</svg>'
          );
        }
        if (providerId === 'deepseek') {
          return (
            '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
            '<path d="M4.2 13.4C4.2 9.2 7.6 6.2 12 6.2C15.4 6.2 17.8 8 18.8 10.4C19.8 10.1 20.9 9.5 21.6 8.6C21.8 10.4 21.1 12.1 19.7 13.1C19.2 16.2 16.1 18.4 11.9 18.4C7.4 18.4 4.2 16.4 4.2 13.4Z" fill="#60a5fa"/>' +
            '<path d="M12.2 6.2C12.2 4.5 13.2 3.3 14.7 2.8C14.1 4.1 14.2 5.2 14.8 6.4" stroke="#93c5fd" stroke-width="1.6" stroke-linecap="round"/>' +
            '<circle cx="9.2" cy="12" r="1.15" fill="#0b1220"/>' +
            '</svg>'
          );
        }

        return '';
      }

      function mountBrandLogosAndMeta() {
        document.title = 'All you need is Ayn';
        const slots = [
          ['mainHeaderLogo', 28],
          ['workspaceHeaderLogo', 24],
          ['onboardHeaderLogo', 26],
          ['summaryHeaderLogo', 24]
        ];
        for (let i = 0; i < slots.length; i++) {
          const el = document.getElementById(slots[i][0]);
          if (el) el.innerHTML = createBrandLogoSvg(slots[i][1]);
        }
        const iconSvg = createBrandLogoSvg(180);
        const iconDataUrl = 'data:image/svg+xml,' + encodeURIComponent(iconSvg);
        const favEl = document.getElementById('aynFavicon');
        if (favEl) favEl.href = iconDataUrl;
        const appleIconEl = document.getElementById('aynAppleTouchIcon');
        if (appleIconEl) appleIconEl.href = iconDataUrl;

        const manifestEl = document.getElementById('aynManifest');
        if (manifestEl && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
          try {
            const manifestObj = {
              name: 'Ayn',
              short_name: 'Ayn',
              start_url: './',
              scope: './',
              display: 'standalone',
              orientation: 'portrait-primary',
              background_color: '#070b11',
              theme_color: '#090e15',
              icons: [
                {
                  src: iconDataUrl,
                  sizes: 'any',
                  type: 'image/svg+xml',
                  purpose: 'any maskable',
                }
              ]
            };
            const mBlob = new Blob([JSON.stringify(manifestObj)], { type: 'application/manifest+json' });
            manifestEl.href = URL.createObjectURL(mBlob);
          } catch (e) {
            /* 忽略 */
          }
        }
      }
