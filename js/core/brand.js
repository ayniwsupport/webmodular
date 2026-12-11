'use strict';

/* ============================================================================
 * 3. 品牌 Logo 单点参数配置（唯一修改入口）
 * ----------------------------------------------------------------------------
 * 用法：在 ayn-logo-customizer.html 里调好 Logo 后，点击「复制参数」，
 * 直接把 JSON 粘贴替换下面 AYN_LOGO_CONFIG 的花括号内容即可，
 * 首页左上角、欢迎页、锁定页、工作台、弹窗和浏览器标签页 Favicon 会全部自动同步！
 * ============================================================================ */
const AYN_LOGO_CONFIG = {
  "arcAngle": 134,
  "arcRx": 32,
  "arcRy": 33,
  "arcStroke": 4,
  "eyeOffsetY": 13,
  "eyeSpacing": 13,
  "eyeRx": 4.2,
  "eyeRy": 7.6,
  "eyeTilt": 14,
  "gazeX": 0,
  "gazeY": 0,
  "arcTilt": 0
};

      let svgUidCounter = 0;

      function getBrandThemeColor() {
        if (typeof document === 'undefined') return '#a7f3d0';
        const th = document.documentElement.getAttribute('data-theme') || 'dark';
        if (th === 'light') return '#0b7f58';
        if (th === 'mono') return '#0a0a0a';
        return '#a7f3d0';
      }

      function computeAynLogoGeometry(cfg, opts) {
        const c = Object.assign({
          arcAngle: 134, arcRx: 32, arcRy: 33, arcStroke: 4,
          eyeOffsetY: 13, eyeSpacing: 13, eyeRx: 4.2, eyeRy: 7.6,
          eyeTilt: 14, gazeX: 0, gazeY: 0, arcTilt: 0
        }, cfg || {});
        const isFav = !!(opts && opts.isFavicon);
        const cx = 64;
        const baseArcCy = 58;
        const halfRad = (Number(c.arcAngle) * Math.PI / 180) / 2;
        const startA = -Math.PI / 2 - halfRad;
        const endA = -Math.PI / 2 + halfRad;

        const x1 = +(cx + Number(c.arcRx) * Math.cos(startA)).toFixed(2);
        const y1 = +(baseArcCy + Number(c.arcRy) * Math.sin(startA)).toFixed(2);
        const x2 = +(cx + Number(c.arcRx) * Math.cos(endA)).toFixed(2);
        const y2 = +(baseArcCy + Number(c.arcRy) * Math.sin(endA)).toFixed(2);
        const largeArc = Number(c.arcAngle) > 180 ? 1 : 0;

        const gx = Number(c.gazeX) || 0;
        const gy = Number(c.gazeY) || 0;
        const eyeY = +(baseArcCy + Number(c.eyeOffsetY) + gy).toFixed(2);
        const leftX = +(cx - Number(c.eyeSpacing) + gx).toFixed(2);
        const rightX = +(cx + Number(c.eyeSpacing) + gx).toFixed(2);
        const eyeTilt = Number(c.eyeTilt) || 0;
        const arcTilt = Number(c.arcTilt) || 0;

        const baseStroke = Number(c.arcStroke) || 4;
        const strokeW = isFav ? +(Math.max(baseStroke, 5.5)).toFixed(2) : +baseStroke.toFixed(2);
        const eyeRx = isFav ? +(Number(c.eyeRx) * 1.18).toFixed(2) : +Number(c.eyeRx).toFixed(2);
        const eyeRy = isFav ? +(Number(c.eyeRy) * 1.12).toFixed(2) : +Number(c.eyeRy).toFixed(2);

        return {
          pathD: 'M ' + x1 + ' ' + y1 + ' A ' + c.arcRx + ' ' + c.arcRy + ' 0 ' + largeArc + ' 1 ' + x2 + ' ' + y2,
          strokeW: strokeW,
          arcTilt: arcTilt,
          leftX: leftX,
          rightX: rightX,
          eyeY: eyeY,
          eyeRx: eyeRx,
          eyeRy: eyeRy,
          eyeTilt: eyeTilt
        };
      }

      function createBrandLogoSvg(size, explicitColor, opts) {
        const s = Number(size) || 28;
        const col = explicitColor || 'currentColor';
        const g = computeAynLogoGeometry(AYN_LOGO_CONFIG, opts);
        const arcMarkup = g.arcTilt
          ? '<g transform="rotate(' + g.arcTilt + ' 64 64)"><path d="' + g.pathD + '" fill="none" stroke="' + col + '" stroke-width="' + g.strokeW + '" stroke-linecap="round"/></g>'
          : '<path d="' + g.pathD + '" fill="none" stroke="' + col + '" stroke-width="' + g.strokeW + '" stroke-linecap="round"/>';
        return (
          '<svg width="' + s + '" height="' + s + '" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          arcMarkup +
          '<ellipse cx="' + g.leftX + '" cy="' + g.eyeY + '" rx="' + g.eyeRx + '" ry="' + g.eyeRy + '" transform="rotate(' + (-g.eyeTilt) + ' ' + g.leftX + ' ' + g.eyeY + ')" fill="' + col + '"/>' +
          '<ellipse cx="' + g.rightX + '" cy="' + g.eyeY + '" rx="' + g.eyeRx + '" ry="' + g.eyeRy + '" transform="rotate(' + g.eyeTilt + ' ' + g.rightX + ' ' + g.eyeY + ')" fill="' + col + '"/>' +
          '</svg>'
        );
      }

      function createBrandFaviconDataUrl(explicitColor) {
        const th = (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || 'dark';
        const g = computeAynLogoGeometry(AYN_LOGO_CONFIG, { isFavicon: false });

        // Compute tight bounding box around the arc + eyes so the mark fills ~84% of a 16x16 browser tab icon
        const c = Object.assign({
          arcAngle: 134, arcRx: 32, arcRy: 33, arcStroke: 4,
          eyeOffsetY: 13, eyeSpacing: 13, eyeRx: 4.2, eyeRy: 7.6,
          eyeTilt: 14, gazeX: 0, gazeY: 0, arcTilt: 0
        }, AYN_LOGO_CONFIG || {});

        const favStroke = +(Math.max(Number(c.arcStroke) || 4, 8.2)).toFixed(2);
        const favEyeRx = +(Number(c.eyeRx) * 1.42).toFixed(2);
        const favEyeRy = +(Number(c.eyeRy) * 1.24).toFixed(2);

        const cx = 64;
        const baseArcCy = 58;
        const arcTop = baseArcCy - Number(c.arcRy);
        const arcHalfSpanX = Math.max(Number(c.arcRx), Number(c.eyeSpacing) + favEyeRx);
        const minX = Math.min(cx - arcHalfSpanX, g.leftX - favEyeRx) - favStroke * 0.8;
        const maxX = Math.max(cx + arcHalfSpanX, g.rightX + favEyeRx) + favStroke * 0.8;
        const minY = arcTop - favStroke * 0.9;
        const maxY = (g.eyeY + favEyeRy) + favStroke * 0.7;

        const boxW = maxX - minX;
        const boxH = maxY - minY;
        const side = +(Math.max(boxW, boxH) * 1.12).toFixed(2);
        const vbX = +((minX + maxX) / 2 - side / 2).toFixed(2);
        const vbY = +((minY + maxY) / 2 - side / 2).toFixed(2);

        // High-contrast color: adapts to browser tab bar light/dark mode in mono, and stays vivid emerald in dark/light
        let styleBlock = '';
        let strokeColor = '#10b981';
        if (th === 'mono') {
          strokeColor = 'var(--fav-ink)';
          styleBlock = '<style>:root{--fav-ink:#111111;}@media(prefers-color-scheme:dark){:root{--fav-ink:#f8fafc;}}</style>';
        } else if (th === 'light') {
          strokeColor = '#059669';
        } else {
          strokeColor = '#10b981';
        }

        const arcMarkup = g.arcTilt
          ? '<g transform="rotate(' + g.arcTilt + ' 64 64)"><path d="' + g.pathD + '" fill="none" stroke="' + strokeColor + '" stroke-width="' + favStroke + '" stroke-linecap="round"/></g>'
          : '<path d="' + g.pathD + '" fill="none" stroke="' + strokeColor + '" stroke-width="' + favStroke + '" stroke-linecap="round"/>';

        const svg =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vbX + ' ' + vbY + ' ' + side + ' ' + side + '">' +
          styleBlock +
          arcMarkup +
          '<ellipse cx="' + g.leftX + '" cy="' + g.eyeY + '" rx="' + favEyeRx + '" ry="' + favEyeRy + '" transform="rotate(' + (-g.eyeTilt) + ' ' + g.leftX + ' ' + g.eyeY + ')" fill="' + strokeColor + '"/>' +
          '<ellipse cx="' + g.rightX + '" cy="' + g.eyeY + '" rx="' + favEyeRx + '" ry="' + favEyeRy + '" transform="rotate(' + g.eyeTilt + ' ' + g.rightX + ' ' + g.eyeY + ')" fill="' + strokeColor + '"/>' +
          '</svg>';
        return 'data:image/svg+xml,' + encodeURIComponent(svg);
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
        if (typeof document === 'undefined') return;
        document.title = 'a assistant the friend Ayuni';

        const markCol = getBrandThemeColor();
        const slots = [
          ['mainHeaderLogo', 32],
          ['workspaceHeaderLogo', 28],
          ['onboardHeaderLogo', 28],
          ['summaryHeaderLogo', 28],
          ['ayuniWelcomeLogoSlot', 168],
          ['ayuniLockLogoSlot', 124]
        ];
        for (let i = 0; i < slots.length; i++) {
          const el = document.getElementById(slots[i][0]);
          if (el) {
            el.classList.add('ayn-pure-mark');
            el.style.width = slots[i][1] + 'px';
            el.style.height = slots[i][1] + 'px';
            el.style.color = markCol;
            el.innerHTML = createBrandLogoSvg(slots[i][1]);
          }
        }

        const iconDataUrl = createBrandFaviconDataUrl(markCol);

        if (document.head) {
          document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]').forEach(function (oldLnk) {
            if (oldLnk.parentNode) oldLnk.parentNode.removeChild(oldLnk);
          });
          const favEl = document.createElement('link');
          favEl.id = 'aynFavicon';
          favEl.rel = 'icon';
          favEl.type = 'image/svg+xml';
          favEl.href = iconDataUrl;
          document.head.appendChild(favEl);
        }

        const appleIconEl = document.getElementById('aynAppleTouchIcon');
        if (appleIconEl) appleIconEl.href = iconDataUrl;

        const manifestEl = document.getElementById('aynManifest');
        if (manifestEl && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
          try {
            const manifestObj = {
              name: 'AYN',
              short_name: 'AYN',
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

      if (typeof window !== 'undefined') {
        window.AYN_LOGO_CONFIG = AYN_LOGO_CONFIG;
        window.createBrandLogoSvg = createBrandLogoSvg;
        window.createBrandFaviconDataUrl = createBrandFaviconDataUrl;
        window.getBrandThemeColor = getBrandThemeColor;
        window.mountBrandLogosAndMeta = mountBrandLogosAndMeta;
      }
