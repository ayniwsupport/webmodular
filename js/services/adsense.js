/* ============================================================================
 * Ayuni Google AdSense 异步懒加载与 SPA 防报错服务
 * - 零首屏阻塞：在页面 load / idle 后再异步注入 adsbygoogle.js
 * - 仅在配置了有效 clientId 且非本地调试环境时工作
 * - 未开启 showAds 或未配置 slotId 时自动保持广告容器隐藏，零空白占位
 * ============================================================================ */
(function initAyuniAdSenseService(globalScope) {
  'use strict';

  let scriptInjected = false;

  function isLocalHost() {
    try {
      const h = String(globalScope.location && globalScope.location.hostname || '').toLowerCase();
      return !h || h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local');
    } catch (_) {
      return false;
    }
  }

  function getConfig() {
    const c = globalScope.AYN_ADSENSE_CONFIG || {};
    if (!c.enabled) return null;
    if (c.disableOnLocalhost && isLocalHost()) return null;
    const cid = String(c.clientId || '').trim();
    if (!/^ca-pub-\d{10,20}$/.test(cid)) return null;
    return c;
  }

  function injectAdSenseScript(clientId) {
    if (scriptInjected) return;
    if (document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) {
      scriptInjected = true;
      return;
    }
    scriptInjected = true;
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(clientId);
    document.head.appendChild(s);
  }

  function mountSlot(wrapperEl, clientId, slotId) {
    if (!wrapperEl || !slotId) return;
    if (wrapperEl.getAttribute('data-ad-mounted') === '1') return;
    wrapperEl.setAttribute('data-ad-mounted', '1');
    wrapperEl.classList.remove('hidden');
    wrapperEl.style.display = '';

    const ins = wrapperEl.querySelector('ins.adsbygoogle');
    if (!ins) return;
    ins.setAttribute('data-ad-client', clientId);
    ins.setAttribute('data-ad-slot', String(slotId).trim());

    const pushAd = function () {
      if (ins.getAttribute('data-ad-pushed') === '1') return;
      ins.setAttribute('data-ad-pushed', '1');
      try {
        (globalScope.adsbygoogle = globalScope.adsbygoogle || []).push({});
      } catch (_) {}
    };

    if ('IntersectionObserver' in globalScope) {
      const io = new IntersectionObserver(function (entries) {
        for (let i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            io.disconnect();
            pushAd();
            break;
          }
        }
      }, { rootMargin: '220px 0px' });
      io.observe(wrapperEl);
    } else {
      pushAd();
    }
  }

  function boot() {
    const cfg = getConfig();
    if (!cfg) return;

    // 无论 showAds 是否开启，只要 enabled 且 clientId 合法，即注入验证脚本（利于审核抓取）
    injectAdSenseScript(cfg.clientId);

    if (!cfg.showAds || !cfg.slots) return;
    document.querySelectorAll('[data-ayuni-ad-slot]').forEach(function (wrap) {
      // 合规保护：带有 data-ayuni-ad-defer="1" 的广告位（如 share.html），
      // 必须等正文成功渲染并标记 data-ayuni-ad-ready="1" 后才挂载，避免在过期/报错页展示广告
      if (wrap.getAttribute('data-ayuni-ad-defer') === '1' && wrap.getAttribute('data-ayuni-ad-ready') !== '1') {
        return;
      }
      const key = wrap.getAttribute('data-ayuni-ad-slot');
      const slotId = key && cfg.slots[key] ? String(cfg.slots[key]).trim() : '';
      if (/^\d{6,16}$/.test(slotId)) {
        mountSlot(wrap, cfg.clientId, slotId);
      }
    });
  }

  function scheduleBoot() {
    const run = function () {
      if (typeof globalScope.requestIdleCallback === 'function') {
        globalScope.requestIdleCallback(boot, { timeout: 2200 });
      } else {
        setTimeout(boot, 600);
      }
    };
    if (document.readyState === 'complete') {
      run();
    } else {
      globalScope.addEventListener('load', run, { once: true });
    }
  }

  globalScope.AyuniAdSense = {
    boot: boot,
    refresh: boot
  };

  scheduleBoot();
})(window);
