/* ============================================================================
 * Ayuni Brand Consistency, Welcome Navigation & Unreleased App Coming-Soon Guard
 * 1. 将全站动态 Logo 统一对齐为手机端新版 Mark 几何坐标（ayuni-logo-mark.svg）
 * 2. 保护静态 /favicon.svg、/apple-touch-icon.png、/site.webmanifest 不被旧脚本覆写
 * 3. 确保左上角 Logo（#topBrandHomeBtn）、底部「iOS & Android · 即将上线」
 *    （#stageFooterGetAppBtn / #lockFooterGetAppBtn）及更多菜单入口（#topOpenWelcomeBtn）
 *    始终可点击并返回欢迎页（预览模式，不重置数据）
 * 4. 仅将欢迎页与手机落地页内的具体下载按钮（#welcomeDownloadRow / #mobDownloadBtns）
 *    设为不可点击的「即将上线」只读态，防止误点下载
 * ============================================================================ */
(function initAyuniBrandAndAppSync(globalScope) {
  'use strict';

  const NEW_MARK_INNER =
    '<path d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="currentColor" stroke-width="9.74" stroke-linecap="round"/>' +
    '<ellipse cx="43.44" cy="86.72" rx="5.51" ry="10.03" transform="rotate(-13.5 43.44 86.72)" fill="currentColor"/>' +
    '<ellipse cx="77.77" cy="86.72" rx="5.51" ry="10.03" transform="rotate(13.5 77.77 86.72)" fill="currentColor"/>';

  function buildNewMarkSvg(sizePx) {
    const sz = Number(sizePx) || 28;
    return (
      '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      NEW_MARK_INNER +
      '</svg>'
    );
  }

  function getCurrentLangBucket() {
    try {
      const raw = String(
        (typeof getLangCode === 'function' ? getLangCode() : '') ||
        (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.language) ||
        document.documentElement.lang ||
        navigator.language ||
        'zh-CN'
      ).toLowerCase();
      if (raw.indexOf('zh-tw') === 0 || raw.indexOf('zh-hk') === 0) return 'zh-TW';
      if (raw.indexOf('zh') === 0) return 'zh-CN';
      if (raw.indexOf('ja') === 0) return 'ja';
      if (raw.indexOf('ko') === 0) return 'ko';
      return 'en';
    } catch (_) {
      return 'en';
    }
  }

  const SOON_COPY = {
    'zh-CN': {
      pill: '即将上线',
      footer: 'iOS & Android 客户端 · 即将上线',
      menu: '返回欢迎页 / 客户端',
      iosSoon: 'iOS 客户端 · 即将上线',
      androidSoon: 'Android 客户端 · 即将上线',
      mobDesc: '网页版专为桌面深度阅读与写作打造；iOS & Android 原生客户端即将上线，目前请先在电脑浏览器访问 ayniw.io。'
    },
    'zh-TW': {
      pill: '即將上線',
      footer: 'iOS & Android 用戶端 · 即將上線',
      menu: '返回歡迎頁 / 用戶端',
      iosSoon: 'iOS 用戶端 · 即將上線',
      androidSoon: 'Android 用戶端 · 即將上線',
      mobDesc: '網頁版專為桌面深度閱讀與寫作打造；iOS & Android 原生用戶端即將上線，目前請先在電腦瀏覽器開啟 ayniw.io。'
    },
    'en': {
      pill: 'Coming Soon',
      footer: 'iOS & Android Apps · Coming Soon',
      menu: 'Welcome / Mobile Apps',
      iosSoon: 'iOS App · Coming Soon',
      androidSoon: 'Android App · Coming Soon',
      mobDesc: 'Ayuni Web is built for desktop reading & writing. Native iOS & Android apps are coming soon — please visit ayniw.io on a desktop browser for now.'
    },
    'ja': {
      pill: '近日公開',
      footer: 'iOS & Android アプリ · 近日公開',
      menu: 'ウェルカム画面 / アプリ',
      iosSoon: 'iOS アプリ · 近日公開',
      androidSoon: 'Android アプリ · 近日公開',
      mobDesc: 'Ayuni Web はデスクトップ向けです。iOS / Android ネイティブアプリは近日公開予定のため、現在は PC ブラウザで ayniw.io をご利用ください。'
    },
    'ko': {
      pill: '출시 예정',
      footer: 'iOS & Android 앱 · 출시 예정',
      menu: '시작 화면 / 모바일 앱',
      iosSoon: 'iOS 앱 · 출시 예정',
      androidSoon: 'Android 앱 · 출시 예정',
      mobDesc: 'Ayuni Web은 데스크톱 전용입니다. iOS 및 Android 네이티브 앱은 출시 예정이니 현재는 PC 브라우저에서 ayniw.io를 이용해 주세요.'
    }
  };

  function getCopy() {
    return SOON_COPY[getCurrentLangBucket()] || SOON_COPY['en'];
  }

  function isPlatformComingSoon(pid) {
    if (typeof AyuniAppDownloadConfig !== 'undefined' && typeof AyuniAppDownloadConfig.isComingSoon === 'function') {
      return AyuniAppDownloadConfig.isComingSoon(pid);
    }
    const cfg = globalScope.AYN_APP_DOWNLOAD_CONFIG;
    if (!cfg || !cfg[pid]) return false;
    return String(cfg[pid].status || '').toLowerCase() === 'coming_soon';
  }

  function areAllComingSoon() {
    if (typeof AyuniAppDownloadConfig !== 'undefined' && typeof AyuniAppDownloadConfig.areAllComingSoon === 'function') {
      return AyuniAppDownloadConfig.areAllComingSoon();
    }
    return isPlatformComingSoon('ios') && isPlatformComingSoon('android');
  }

  function openWelcomePreviewSafely() {
    // 关闭顶部更多菜单（若打开）
    const morePop = document.getElementById('topMorePopover');
    if (morePop) morePop.classList.add('hidden');

    if (typeof UI !== 'undefined' && UI && typeof UI.openWelcome === 'function') {
      try {
        UI.openWelcome(true);
        return;
      } catch (_) {}
    }
    // 兜底直接展示欢迎页
    const ws = document.getElementById('welcomeScreen');
    if (ws) {
      const lockEl = document.getElementById('lockScreenModal');
      const isLockedNow = !!(lockEl && !lockEl.classList.contains('hidden'));
      ws.classList.toggle('is-above-lock', isLockedNow);
      ws.classList.remove('hidden');
      const backBtn = document.getElementById('welcomeBackBtn');
      if (backBtn) backBtn.classList.remove('hidden');
    }
  }

  // -------------------- 1. Brand Mark & Favicon Protection --------------------
  function enforceStaticHeadIcons() {
    const fav = document.getElementById('aynFavicon');
    if (fav && fav.getAttribute('href') !== '/favicon.svg') {
      fav.setAttribute('type', 'image/svg+xml');
      fav.setAttribute('href', '/favicon.svg');
    }
    const apple = document.getElementById('aynAppleTouchIcon');
    if (apple && apple.getAttribute('href') !== '/apple-touch-icon.png') {
      apple.setAttribute('href', '/apple-touch-icon.png');
    }
    const man = document.getElementById('aynManifest');
    if (man && man.getAttribute('href') !== '/site.webmanifest') {
      man.setAttribute('href', '/site.webmanifest');
    }
    document.querySelectorAll('head link[rel="icon"]').forEach(function (lk) {
      if (lk.id === 'aynFavicon') return;
      const href = lk.getAttribute('href') || '';
      if (href.indexOf('data:image/') === 0) {
        lk.setAttribute('href', '/favicon.svg');
        lk.setAttribute('type', 'image/svg+xml');
      }
    });
  }

  const WELCOME_CYBER_SVG = '<svg class="ayn-welcome-cyber-svg" width="104" height="104" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" data-ayn-cyber-arc="1"><defs><linearGradient id="aynCyberArcGrad" x1="12%" y1="48%" x2="88%" y2="42%"><stop offset="0%" stop-color="var(--cyber-arc-c1, #22d3ee)"/><stop offset="52%" stop-color="var(--cyber-arc-c2, #34d399)"/><stop offset="100%" stop-color="var(--cyber-arc-c3, #a855f7)"/></linearGradient><linearGradient id="aynCyberPulseGrad" x1="0%" y1="50%" x2="100%" y2="50%"><stop offset="0%" stop-color="#22d3ee" stop-opacity="0"/><stop offset="50%" stop-color="#ecfeff" stop-opacity="1"/><stop offset="100%" stop-color="#34d399" stop-opacity="0"/></linearGradient></defs><path class="ayn-cyber-hud-track" d="M 11.24 53.98 A 59.68 59.68 0 0 1 114.90 48.10" stroke="var(--cyber-hud-col, #22d3ee)" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="14 6 3 6"/><circle class="ayn-cyber-hud-node" cx="11.24" cy="53.98" r="2.1" fill="var(--cyber-hud-col, #22d3ee)"/><circle class="ayn-cyber-hud-node" cx="114.90" cy="48.10" r="2.1" fill="var(--cyber-hud-col2, #f43f5e)"/><path class="ayn-cyber-glitch-c" d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="#00f0ff" stroke-width="9.74" stroke-linecap="round"/><path class="ayn-cyber-glitch-m" d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="#ff2a85" stroke-width="9.74" stroke-linecap="round"/><path class="ayn-cyber-arc-main" d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="url(#aynCyberArcGrad)" stroke-width="9.74" stroke-linecap="round"/><path class="ayn-cyber-arc-pulse" d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="url(#aynCyberPulseGrad)" stroke-width="3.6" stroke-linecap="round"/><ellipse cx="43.44" cy="86.72" rx="5.51" ry="10.03" transform="rotate(-13.5 43.44 86.72)" fill="currentColor"/><ellipse cx="77.77" cy="86.72" rx="5.51" ry="10.03" transform="rotate(13.5 77.77 86.72)" fill="currentColor"/></svg>';

  function ensureWelcomeCyberArcLogo() {
    const slot = document.getElementById('ayuniWelcomeLogoSlot');
    if (!slot) return;
    slot.classList.add('ayn-welcome-cyber-logo');
    const existing = slot.querySelector('svg[data-ayn-cyber-arc="1"]');
    if (!existing) {
      slot.innerHTML = WELCOME_CYBER_SVG;
    }
  }

  function upgradeDomLogoMarks() {
    document.querySelectorAll('svg[viewBox="0 0 128 128"]').forEach(function (svg) {
      if (svg.getAttribute('data-ayn-cyber-arc') === '1') return;
      const html = svg.innerHTML || '';
      if (html.indexOf('34.54') !== -1 || html.indexOf('45.11') !== -1) {
        svg.innerHTML = NEW_MARK_INNER;
      }
    });
    ensureWelcomeCyberArcLogo();
  }

  globalScope.getAyuniPureLogoSvg = buildNewMarkSvg;
  if (typeof globalScope.syncAyuniFaviconAndSlots === 'function' && !globalScope.__ayuniBrandSyncWrapped) {
    const origSync = globalScope.syncAyuniFaviconAndSlots;
    globalScope.syncAyuniFaviconAndSlots = function () {
      const res = origSync.apply(this, arguments);
      upgradeDomLogoMarks();
      enforceStaticHeadIcons();
      return res;
    };
    globalScope.__ayuniBrandSyncWrapped = true;
  }

  // -------------------- 2. Welcome Navigation Triggers (Always Clickable) --------------------
  function bindWelcomeTrigger(el) {
    if (!el) return;
    el.classList.remove('is-coming-soon');
    el.removeAttribute('aria-disabled');
    el.removeAttribute('tabindex');
    if (el.tagName === 'BUTTON') el.disabled = false;

    if (!el.__ayuniWelcomeNavBound) {
      el.__ayuniWelcomeNavBound = true;
      el.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openWelcomePreviewSafely();
      }, true);
    }
  }

  // -------------------- 3. Unreleased Download Buttons Only (Read-Only) --------------------
  function blockClickCapture(e) {
    if (this.classList && this.classList.contains('is-coming-soon')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  function markDownloadComingSoon(el, textHtml) {
    if (!el) return;
    el.classList.add('is-coming-soon');
    el.setAttribute('aria-disabled', 'true');
    if (el.tagName === 'BUTTON') {
      el.disabled = true;
    } else if (el.tagName === 'A') {
      el.removeAttribute('href');
    }
    el.setAttribute('tabindex', '-1');
    if (typeof textHtml === 'string' && el.innerHTML !== textHtml) {
      el.innerHTML = textHtml;
    }
    if (!el.__ayuniSoonClickGuarded) {
      el.__ayuniSoonClickGuarded = true;
      el.addEventListener('click', blockClickCapture, true);
    }
  }

  function applyNavigationAndComingSoonState() {
    const copy = getCopy();
    const allSoon = areAllComingSoon();
    const iosSoon = isPlatformComingSoon('ios');
    const andSoon = isPlatformComingSoon('android');

    // A. 左上角 Logo + Ayuni 按钮：始终可点击返回欢迎页
    const topBrandBtn = document.getElementById('topBrandHomeBtn');
    if (topBrandBtn) {
      bindWelcomeTrigger(topBrandBtn);
    }

    // B. 首页主舞台底部：保留「iOS & Android · 即将上线」文案，但允许点击返回欢迎页
    const stageBtn = document.getElementById('stageFooterGetAppBtn');
    if (stageBtn) {
      bindWelcomeTrigger(stageBtn);
      stageBtn.classList.toggle('is-soon-nav', allSoon);
      if (allSoon) {
        const html = '<span>' + copy.footer + '</span>';
        if (stageBtn.innerHTML !== html) stageBtn.innerHTML = html;
      }
    }

    // C. 锁屏页底部：保留「iOS & Android · 即将上线」文案，允许点击在锁屏上方预览欢迎页
    const lockBtn = document.getElementById('lockFooterGetAppBtn');
    if (lockBtn) {
      bindWelcomeTrigger(lockBtn);
      lockBtn.classList.toggle('is-soon-nav', allSoon);
      if (allSoon) {
        const html = '<span>' + copy.footer + '</span>';
        if (lockBtn.innerHTML !== html) lockBtn.innerHTML = html;
      }
    }

    // D. 顶栏「更多」菜单项：带「即将上线」轻胶囊，点击返回欢迎页
    const topMenuBtn = document.getElementById('topOpenWelcomeBtn');
    if (topMenuBtn) {
      bindWelcomeTrigger(topMenuBtn);
      if (allSoon) {
        const html = '<span>' + copy.menu + '</span><span class="ayn-soon-pill">' + copy.pill + '</span>';
        if (topMenuBtn.innerHTML !== html) topMenuBtn.innerHTML = html;
      }
    }

    // E. 欢迎页内的具体 iOS / Android 下载卡片：未发布时设为只读不可点，防止误点空二维码
    const welRow = document.getElementById('welcomeDownloadRow');
    if (welRow) {
      welRow.querySelectorAll('button, a').forEach(function (btn) {
        const txt = (btn.textContent || '').toLowerCase();
        const pid = (btn.dataset && (btn.dataset.dlPlatform || btn.dataset.platform)) ||
          (txt.indexOf('ios') !== -1 || txt.indexOf('apple') !== -1 ? 'ios'
            : (txt.indexOf('android') !== -1 ? 'android' : ''));
        if ((pid === 'ios' && iosSoon) || (pid === 'android' && andSoon) || (!pid && allSoon)) {
          btn.classList.add('is-coming-soon');
          btn.setAttribute('aria-disabled', 'true');
          btn.setAttribute('tabindex', '-1');
          if (btn.tagName === 'BUTTON') btn.disabled = true;
          const smallEl = btn.querySelector('small');
          if (smallEl && smallEl.textContent !== copy.pill) {
            smallEl.textContent = copy.pill;
          }
          if (!btn.__ayuniSoonClickGuarded) {
            btn.__ayuniSoonClickGuarded = true;
            btn.addEventListener('click', blockClickCapture, true);
          }
        }
      });
    }

    // F. 手机访问拦截层：明确告知即将上线，下载按钮设为只读
    const mobDesc = document.getElementById('mobOverlayDesc');
    if (mobDesc && allSoon && mobDesc.textContent !== copy.mobDesc) {
      mobDesc.textContent = copy.mobDesc;
    }
    const mobStack = document.getElementById('mobDownloadBtns');
    if (mobStack) {
      mobStack.querySelectorAll('button, a').forEach(function (btn) {
        const txt = (btn.textContent || '').toLowerCase();
        const pid = (btn.dataset && (btn.dataset.dlPlatform || btn.dataset.platform)) ||
          (txt.indexOf('ios') !== -1 ? 'ios' : (txt.indexOf('android') !== -1 ? 'android' : ''));
        if ((pid === 'ios' && iosSoon) || (pid === 'android' && andSoon) || (!pid && allSoon)) {
          const label = pid === 'ios' ? copy.iosSoon : (pid === 'android' ? copy.androidSoon : copy.footer);
          markDownloadComingSoon(btn, '<span>' + label + '</span>');
        }
      });
    }
  }

  let syncTimer = 0;
  function scheduleSync() {
    if (syncTimer) return;
    syncTimer = setTimeout(function () {
      syncTimer = 0;
      upgradeDomLogoMarks();
      enforceStaticHeadIcons();
      applyNavigationAndComingSoonState();
    }, 40);
  }

  function startObservers() {
    upgradeDomLogoMarks();
    enforceStaticHeadIcons();
    applyNavigationAndComingSoonState();
    setTimeout(scheduleSync, 180);
    setTimeout(scheduleSync, 750);

    ['topLangSelect', 'welcomeLangSelect', 'wsLangSelect'].forEach(function (id) {
      const sel = document.getElementById(id);
      if (sel) sel.addEventListener('change', function () { setTimeout(scheduleSync, 60); });
    });

    if (typeof MutationObserver !== 'undefined') {
      if (document.head) {
        const headMo = new MutationObserver(function () { enforceStaticHeadIcons(); });
        headMo.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
      }
      const bodyTargets = [
        document.getElementById('welcomeDownloadRow'),
        document.getElementById('mobDownloadBtns')
      ];
      bodyTargets.forEach(function (node) {
        if (!node) return;
        const mo = new MutationObserver(function () { scheduleSync(); });
        mo.observe(node, { childList: true });
      });
      const langMo = new MutationObserver(function () { scheduleSync(); });
      langMo.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
  }


  // -------------------- 4. Homepage Workspace Default Avatar (Cyber-Arc Ayuni) --------------------
  function patchDefaultStageOrbRenderer() {
    const Cls = globalScope.AynOrbRenderer;
    if (!Cls || !Cls.prototype || Cls.prototype.__ayuniCyberMinimalPatched) return false;

    const DEG = Math.PI / 180;
    const ARC_CX = 64.74;
    const ARC_CY = 80.43;
    const ARC_R = 49.18;
    const ARC_A1 = -158.69 * DEG;
    const ARC_A2 = -27.80 * DEG;
    const ARC_SPAN = ARC_A2 - ARC_A1;

    const HUD_R = 59.68;
    const HUD_A1 = -153.69 * DEG;
    const HUD_A2 = -32.80 * DEG;
    const HUD_X1 = 11.24, HUD_Y1 = 53.98;
    const HUD_X2 = 114.90, HUD_Y2 = 48.10;

    function getThemeCyberPalette(theme, isDark, muted) {
      if (muted) {
        if (theme === 'mono') {
          return {
            c1: '#64748b', c2: '#52525b', c3: '#71717a',
            hud: 'rgba(100, 116, 139, 0.36)', hud2: 'rgba(113, 113, 122, 0.42)',
            glow: 'rgba(100, 116, 139, 0.16)', eye: '#71717a',
            glitchAlpha: 0.08, pulseAlpha: 0.25
          };
        }
        return {
          c1: '#5b7a76', c2: '#4b6b66', c3: '#64748b',
          hud: 'rgba(91, 122, 118, 0.36)', hud2: 'rgba(100, 116, 139, 0.40)',
          glow: 'rgba(91, 122, 118, 0.18)', eye: '#5b7a76',
          glitchAlpha: 0.08, pulseAlpha: 0.25
        };
      }
      if (theme === 'mono') {
        return {
          c1: '#0891b2', c2: '#141413', c3: '#e11d48',
          hud: 'rgba(8, 145, 178, 0.50)', hud2: 'rgba(225, 29, 72, 0.52)',
          glow: 'rgba(8, 145, 178, 0.22)', eye: '#0a0a0a',
          glitchAlpha: 0.20, pulseAlpha: 0.72
        };
      }
      if (theme === 'light' || !isDark) {
        return {
          c1: '#0891b2', c2: '#0b7f58', c3: '#6366f1',
          hud: 'rgba(8, 145, 178, 0.56)', hud2: 'rgba(99, 102, 241, 0.62)',
          glow: 'rgba(8, 145, 178, 0.28)', eye: '#0b7f58',
          glitchAlpha: 0.20, pulseAlpha: 0.76
        };
      }
      return {
        c1: '#22d3ee', c2: '#34d399', c3: '#f43f5e',
        hud: 'rgba(34, 211, 238, 0.72)', hud2: 'rgba(244, 63, 94, 0.80)',
        glow: 'rgba(34, 211, 238, 0.52)', eye: '#a7f3d0',
        glitchAlpha: 0.26, pulseAlpha: 0.92
      };
    }

    Cls.prototype.renderMinimalMark = function (ctx, size, t, dt, cfg, isDark, lv, liveAudio, blinkVal, flash) {
      const w = this.weights || { idle: 1, listening: 0, thinking: 0, speaking: 0, mute: 0 };
      const theme = (cfg && cfg.theme) || document.documentElement.getAttribute('data-theme') || 'mono';
      const pal = getThemeCyberPalette(theme, isDark, !!this.muted);
      const breathAmp = (cfg && typeof cfg.breathAmp === 'number') ? cfg.breathAmp : 1.0;

      const isMini = !!this.isMini;
      const floatY = isMini ? 0 : Math.sin(t * 1.55) * 3.4 * breathAmp * (1 - (w.mute || 0) * 0.55) * (size / 224);
      const breathScale = isMini ? 1 : (1 + Math.sin(t * 1.65) * 0.018 * breathAmp * (1 - (w.mute || 0) * 0.55) + (liveAudio || 0) * 0.06 + (flash || 0) * 0.045);
      const jelly = isMini ? 0 : (Number(this.jellyPos) || 0);
      const sx = breathScale * (1 + jelly * 0.08);
      const sy = breathScale * (1 - jelly * 0.08);

      // Fit 128x128 mark comfortably inside the orb stage button (matching Gallery C proportion)
      const baseScale = (size / 128) * (isMini ? 0.88 : 0.72);
      const gx = isMini ? 0 : ((Number(this.gazeX) || 0) * 5.2);
      const gy = isMini ? 0 : ((Number(this.gazeY) || 0) * 3.6);
      const arcTilt = isMini ? 0 : (Math.sin(t * 0.95) * 0.018 + (w.thinking || 0) * Math.sin(t * 2.8) * 0.032);

      ctx.save();
      ctx.translate(size / 2, size / 2 + floatY);
      ctx.scale(baseScale * sx, baseScale * sy);
      ctx.translate(-64, -66);

      const activeStateWeight = Math.max(w.listening || 0, w.thinking || 0, w.speaking || 0);
      const isQuietState = !!this.muted || activeStateWeight <= 0.06;

      // --- 1. Outer Concentric Cyber HUD Track + Terminal Nodes (steady when idle/silent) ---
      ctx.save();
      ctx.translate(ARC_CX, ARC_CY);
      ctx.rotate(arcTilt);
      ctx.translate(-ARC_CX, -ARC_CY);

      if (!isMini) {
        const hudAlpha = isQuietState ? 0.64 : (0.58 + 0.34 * (0.5 + 0.5 * Math.sin(t * 1.5)));
        ctx.save();
        ctx.globalAlpha = hudAlpha;
        ctx.beginPath();
        ctx.arc(ARC_CX, ARC_CY, HUD_R, HUD_A1, HUD_A2, false);
        ctx.strokeStyle = pal.hud;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.setLineDash([14, 6, 3, 6]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(HUD_X1, HUD_Y1, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = pal.hud;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(HUD_X2, HUD_Y2, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = pal.hud2;
        ctx.fill();
        ctx.restore();
      }

      // --- 2. Subtle RGB Chromatic Aberration Echoes (zero glitch flicker during idle/silent) ---
      if (!isMini) {
        let gOff = 1.3;
        let gAlpha = pal.glitchAlpha * (isQuietState ? 0.82 : 1.0);
        if (!isQuietState) {
          const gCycle = (t % 5.6) / 5.6;
          if (gCycle > 0.915 && gCycle < 0.935) {
            gOff = 3.1;
            gAlpha = Math.min(0.60, pal.glitchAlpha * 2.1);
          } else if (gCycle >= 0.95 && gCycle < 0.968) {
            gOff = 2.4;
            gAlpha = Math.min(0.50, pal.glitchAlpha * 1.75);
          } else if ((flash || 0) > 0.15) {
            gOff = 2.5;
            gAlpha = Math.min(0.55, pal.glitchAlpha * 1.9);
          }
        }

        ctx.save();
        ctx.lineWidth = 9.74;
        ctx.lineCap = 'round';
        ctx.globalAlpha = gAlpha;
        ctx.strokeStyle = '#00f0ff';
        ctx.beginPath();
        ctx.arc(ARC_CX - gOff, ARC_CY - gOff * 0.45, ARC_R, ARC_A1, ARC_A2, false);
        ctx.stroke();

        ctx.globalAlpha = gAlpha * 0.86;
        ctx.strokeStyle = '#ff2a85';
        ctx.beginPath();
        ctx.arc(ARC_CX + gOff, ARC_CY + gOff * 0.45, ARC_R, ARC_A1, ARC_A2, false);
        ctx.stroke();
        ctx.restore();
      }

      // --- 3. Main Cyber Neon Gradient Arc ---
      const arcGrad = ctx.createLinearGradient(18, 62, 109, 56);
      arcGrad.addColorStop(0, pal.c1);
      arcGrad.addColorStop(0.52, pal.c2);
      arcGrad.addColorStop(1, pal.c3);

      ctx.save();
      if (!isMini) {
        ctx.shadowColor = pal.glow;
        ctx.shadowBlur = 10 + (liveAudio || 0) * 8 + (flash || 0) * 6;
      }
      ctx.beginPath();
      ctx.arc(ARC_CX, ARC_CY, ARC_R, ARC_A1, ARC_A2, false);
      ctx.strokeStyle = arcGrad;
      ctx.lineWidth = 9.74;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      // --- 4. Flowing Neon Signal Pulse along the Arc (Active Only: hidden during idle/silent/muted) ---
      const activePulseWeight = activeStateWeight;
      if (!isMini && !isQuietState) {
        const speed = (w.thinking || 0) > 0.25 ? 1.85 : 2.8;
        const p = (t % speed) / speed;
        if (p < 0.72) {
          const norm = p / 0.72;
          const ease = norm < 0.5 ? 2 * norm * norm : 1 - Math.pow(-2 * norm + 2, 2) / 2;
          const segFrac = 0.22;
          const headA = ARC_A1 + ease * (ARC_SPAN + ARC_SPAN * segFrac);
          const tailA = headA - ARC_SPAN * segFrac;
          const clampedA1 = Math.max(ARC_A1, tailA);
          const clampedA2 = Math.min(ARC_A2, headA);
          if (clampedA2 > clampedA1 + 0.02) {
            const fade = norm < 0.14 ? (norm / 0.14) : (norm > 0.84 ? (1 - norm) / 0.16 : 1);
            const stateGain = Math.min(1, activePulseWeight);
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, fade)) * pal.pulseAlpha * stateGain;
            ctx.shadowColor = '#ecfeff';
            ctx.shadowBlur = 7;
            ctx.beginPath();
            ctx.arc(ARC_CX, ARC_CY, ARC_R, clampedA1, clampedA2, false);
            ctx.strokeStyle = '#ecfeff';
            ctx.lineWidth = 3.4;
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      ctx.restore();

      // --- 5. Iconic Expressive Eyes (Pure Clean Ink, Blink + Gaze) ---
      const blink = Math.max(0, Math.min(1, Number(blinkVal) || 0));
      const eyeOpen = Math.max(0.10, 1 - blink * 0.90);
      const eyeScaleY = eyeOpen * (1 + (liveAudio || 0) * 0.08);
      const eyeRx = 5.51;
      const eyeRy = 10.03 * eyeScaleY;

      ctx.save();
      ctx.fillStyle = pal.eye;

      // Left eye
      ctx.save();
      ctx.translate(43.44 + gx, 86.72 + gy);
      ctx.rotate(-13.5 * DEG);
      ctx.beginPath();
      ctx.ellipse(0, 0, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Right eye
      ctx.save();
      ctx.translate(77.77 + gx, 86.72 + gy);
      ctx.rotate(13.5 * DEG);
      ctx.beginPath();
      ctx.ellipse(0, 0, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();

      // --- 6. Subtle Speaking Audio Wave (only while speaking) ---
      if (!isMini && (w.speaking || 0) > 0.08) {
        ctx.save();
        ctx.beginPath();
        const sw = 16, wy0 = 107;
        for (let dx = -sw; dx <= sw; dx += 1.5) {
          const norm = dx / sw;
          const env = Math.cos(norm * Math.PI * 0.5);
          const wy = wy0 + Math.sin(norm * 6.5 + t * 9.5) * 3.6 * env * w.speaking;
          if (dx === -sw) ctx.moveTo(60.6 + dx + gx, wy + gy);
          else ctx.lineTo(60.6 + dx + gx, wy + gy);
        }
        ctx.strokeStyle = pal.c1;
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      // --- 7. Celebration Sparkles (if triggered) ---
      if (!isMini && this.sparkles && this.sparkles.length && typeof this.renderSparkles === 'function') {
        this.renderSparkles(ctx, size / 248);
      }
    };

    Cls.prototype.__ayuniCyberMinimalPatched = true;
    return true;
  }

  // Apply immediately (orb-renderer.js is loaded before this script) and retry once on DOMContentLoaded
  patchDefaultStageOrbRenderer();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { patchDefaultStageOrbRenderer(); startObservers(); }, { once: true });
  } else {
    patchDefaultStageOrbRenderer();
    startObservers();
  }
})(window);
