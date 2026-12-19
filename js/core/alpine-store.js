// js/core/alpine-store.js - Ayn 统一响应式状态桥（与旧状态双向同步）
(function () {
  function readCurrentTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    return (t === 'light' || t === 'dark' || t === 'mono') ? t : 'mono';
  }

  document.addEventListener('alpine:init', function () {
    Alpine.store('ayn', {
      theme: readCurrentTheme(),

      init: function () {
        var self = this;
        if (window.AynAppearanceStore && typeof window.AynAppearanceStore.subscribe === 'function') {
          window.AynAppearanceStore.subscribe(function (snap) {
            if (snap && snap.theme && snap.theme !== self.theme) {
              self.theme = snap.theme;
            }
          });
        }
      },

      setTheme: function (next) {
        var val = (next === 'light' || next === 'dark' || next === 'mono') ? next : 'mono';
        this.theme = val;
        document.documentElement.setAttribute('data-theme', val);
        if (document.body) document.body.setAttribute('data-theme', val);

        try {
          window.localStorage.setItem('ayn_preferred_theme_v1', val);
        } catch (_) {}

        if (typeof window.Store !== 'undefined' && typeof window.Store.saveSettings === 'function') {
          var saved = window.Store.saveSettings({ theme: val });
          if (typeof window.AppState !== 'undefined') window.AppState.settings = saved;
        }
        if (window.AynAppearanceStore && typeof window.AynAppearanceStore.update === 'function') {
          window.AynAppearanceStore.update({ theme: val });
        }
        if (typeof window.syncAyuniFaviconAndSlots === 'function') {
          try { window.syncAyuniFaviconAndSlots(); } catch (_) {}
        }
      }
    });
  });
})();
