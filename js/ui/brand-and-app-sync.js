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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObservers, { once: true });
  } else {
    startObservers();
  }
})(window);
