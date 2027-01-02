'use strict';

/* ============================================================================
       * 12. UI 渲染与交互控制
       * ============================================================================ */
      /* ============================================================================
       * 进入语音聊天仪式感音效（方案 D：深潜接入 Sub-Bass Pulse，纯 Web Audio 合成）
       * ============================================================================ */
      const SoundFX = {
        ctx: null,
        getCtx: function () {
          try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            if (!this.ctx) this.ctx = new AC();
            if (this.ctx.state === 'suspended') {
              this.ctx.resume().catch(function () {});
            }
            return this.ctx;
          } catch (e) {
            return null;
          }
        },
        playEnterVoice: function () {
          const ctx = this.getCtx();
          if (!ctx) return;
          try {
            const now = ctx.currentTime;
            const master = ctx.createGain();
            master.gain.setValueAtTime(0.45, now);
            master.connect(ctx.destination);

            // 1. Sub-bass deep dive (110Hz -> 54Hz)
            const sub = ctx.createOscillator();
            const subGain = ctx.createGain();
            sub.type = 'sine';
            sub.frequency.setValueAtTime(112, now);
            sub.frequency.exponentialRampToValueAtTime(54, now + 0.24);
            subGain.gain.setValueAtTime(0.0001, now);
            subGain.gain.linearRampToValueAtTime(0.85, now + 0.018);
            subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
            sub.connect(subGain);
            subGain.connect(master);
            sub.start(now);
            sub.stop(now + 0.34);

            // 2. Soft harmonic body (168Hz -> 81Hz)
            const body = ctx.createOscillator();
            const bodyFilter = ctx.createBiquadFilter();
            const bodyGain = ctx.createGain();
            body.type = 'triangle';
            body.frequency.setValueAtTime(168, now);
            body.frequency.exponentialRampToValueAtTime(81, now + 0.20);
            bodyFilter.type = 'lowpass';
            bodyFilter.frequency.setValueAtTime(420, now);
            bodyFilter.frequency.exponentialRampToValueAtTime(140, now + 0.22);
            bodyGain.gain.setValueAtTime(0.0001, now);
            bodyGain.gain.linearRampToValueAtTime(0.28, now + 0.015);
            bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
            body.connect(bodyFilter);
            bodyFilter.connect(bodyGain);
            bodyGain.connect(master);
            body.start(now);
            body.stop(now + 0.26);

            // 3. Subtle high-frequency air shimmer
            const bufLen = Math.floor(ctx.sampleRate * 0.22);
            const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
            const data = noiseBuf.getChannelData(0);
            for (let i = 0; i < bufLen; i++) {
              data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.08));
            }
            const noise = ctx.createBufferSource();
            noise.buffer = noiseBuf;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(3200, now);
            bp.Q.setValueAtTime(2.4, now);
            const nGain = ctx.createGain();
            nGain.gain.setValueAtTime(0.0001, now);
            nGain.gain.linearRampToValueAtTime(0.11, now + 0.025);
            nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
            noise.connect(bp);
            bp.connect(nGain);
            nGain.connect(master);
            noise.start(now);
            noise.stop(now + 0.22);
          } catch (e) {
            /* 忽略音频播放异常 */
          }
        }
      };

      const AynComponentSystem = {
        _registry: new Map(),
        register: function (name, def) {
          if (!name || !def || typeof def.render !== 'function') return false;
          this._registry.set(String(name), {
            name: String(name),
            render: def.render,
            mount: typeof def.mount === 'function' ? def.mount : null,
            unmount: typeof def.unmount === 'function' ? def.unmount : null
          });
          return true;
        },
        get: function (name) {
          return this._registry.get(String(name)) || null;
        },
        list: function () {
          return Array.from(this._registry.keys());
        },
        renderInto: function (container, name, props) {
          const el = typeof container === 'string' ? document.getElementById(container) : container;
          const comp = this.get(name);
          if (!el || !comp) return false;
          if (typeof el._aynUnmount === 'function') {
            try { el._aynUnmount(); } catch (_) { /* ignore */ }
            el._aynUnmount = null;
          }
          const html = comp.render(props || {});
          el.innerHTML = typeof html === 'string' ? html : '';
          if (comp.mount) {
            comp.mount(el, props || {});
          }
          if (comp.unmount) {
            const curProps = props || {};
            el._aynUnmount = function () { comp.unmount(el, curProps); };
          }
          return true;
        }
      };

      // 前台统一任务卡片组件（v2.9 极简版：左状态色条 + 元信息 + 标题 + 2行摘要，点击整卡直达报告）
      AynComponentSystem.register('StageTaskCard', {
        render: function (vm) {
          const esc = function (s) {
            return String(s == null ? '' : s)
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
          };
          const accent = vm.accent === 'amber' ? 'is-accent-amber' : '';
          const dotClass = vm.accent === 'amber' ? 'dot-amber' : 'dot-mint';
          const badgeHtml = vm.badgeText
            ? '<span class="stage-task-badge"><span class="dot ' + dotClass + '"></span>' + esc(vm.badgeText) + '</span>'
            : '';
          const metaHtml = vm.metaText
            ? '<span class="stage-task-meta-text">' + esc(vm.metaText) + '</span>'
            : '';
          const closeHtml = vm.cancellable
            ? '<button type="button" class="stage-task-close-btn" data-role="cancel" title="' + esc(vm.cancelLabel || t('summaryCloseBtn')) + '" aria-label="' + esc(vm.cancelLabel || t('summaryCloseBtn')) + '">×</button>'
            : '';
          return (
            '<div class="stage-task-card ' + accent + '" data-role="open" data-task-id="' + esc(vm.id || '') + '" data-task-kind="' + esc(vm.kind || 'task') + '">' +
              '<div class="stage-task-top">' +
                '<div class="stage-task-meta-group">' +
                  badgeHtml +
                  metaHtml +
                '</div>' +
                closeHtml +
              '</div>' +
              '<div class="stage-task-title">' + esc(vm.title || '') + '</div>' +
              '<div class="stage-task-summary">' + esc(vm.summaryText || '') + '</div>' +
            '</div>'
          );
        },
        mount: function (el, vm) {
          const card = el.querySelector('.stage-task-card');
          if (!card) return;
          card.addEventListener('click', function (ev) {
            if (ev.target && ev.target.closest && ev.target.closest('[data-role="cancel"]')) return;
            ev.stopPropagation();
            if (typeof vm.onOpen === 'function') vm.onOpen(vm);
          });
          const cancelBtn = card.querySelector('[data-role="cancel"]');
          if (cancelBtn && typeof vm.onCancel === 'function') {
            cancelBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              vm.onCancel(vm);
            });
          }
        }
      });

            const StageTaskSlot = {
        notifySchedule: function (item, reason) {
          if (!item || reason === 'created') return;
          const prefix = reason === 'triggered'
            ? t('schedPrefixTriggered')
            : (reason === 'due' ? t('schedPrefixDue') : t('schedPrefixUpcoming'));
          const detail = item.lastResult && item.service && item.service !== 'reminder' ? ('\n\n' + item.lastResult) : '';
          const mdText = '**' + prefix + '**：' + (item.title || t('schedDefaultTitle')) + detail;
          if (typeof Conversation !== 'undefined' && Conversation.appendSystemAssistantTurn) {
            Conversation.appendSystemAssistantTurn(mdText);
          }
          if (typeof LockScreen !== 'undefined' && LockScreen.locked) {
            LockScreen.showPersonaCaption(prefix + '：' + (item.title || ''));
          } else if (typeof UI !== 'undefined' && UI.setPersonaCaption) {
            UI.setPersonaCaption(mdText, 0, { textReply: true });
          }
        },
        notifyCompleted: function () {},
        dismissCompleted: function () {},
        sync: function () {
          const slot = document.getElementById('stageTaskCardSlot');
          if (slot) { slot.classList.add('hidden'); slot.innerHTML = ''; }
        }
      };

      const UI = {
        ensureSkinSelectHasMonoOption: function (sel) {
          if (!sel) return;
          if (!Array.from(sel.options || []).some(function (o) { return o.value === 'mono'; })) {
            const monoOpt = document.createElement('option');
            monoOpt.value = 'mono';
            monoOpt.textContent = ayuniTr('topSkinMono');
            sel.appendChild(monoOpt);
          }
        },

      applySavedThemeOnBoot: function () {
        // 1. 定义常量，大幅简化后续的判断逻辑
        const VALID_THEMES = ['light', 'dark', 'mono'];
        const DEFAULT_THEME = 'mono'; // 兜底默认皮肤

        let savedTheme = '';

        // 2. 安全地从 localStorage 获取主题
        try {
          if (window.localStorage) {
            // 优先读取 v1 版本
            const pref = window.localStorage.getItem('ayn_preferred_theme_v1');
            if (VALID_THEMES.includes(pref)) {
              savedTheme = pref;
            } else {
              // 如果 v1 没有，读取 v4 版本
              const apRaw = window.localStorage.getItem('ayn_appearance_config_v4');
              if (apRaw) {
                const apObj = JSON.parse(apRaw);
                if (apObj && VALID_THEMES.includes(apObj.theme)) {
                  savedTheme = apObj.theme;
                }
              }
            }
          }
        } catch (_) {
          // 静默处理 localStorage 异常（如隐私模式）
        }

        // 3. 如果 localStorage 没有，尝试从 AppState 获取
        if (!savedTheme) {
          const stTheme = (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.theme) || '';
          // 注意：这里使用 includes 过滤，会自动把老用户残留的 'auto' 或其他非法值过滤掉
          if (VALID_THEMES.includes(stTheme)) {
            savedTheme = stTheme;
          }
        }

        // 4. 兜底：如果都没获取到，或者获取到的是旧版的 'auto'，则使用默认主题
        if (!savedTheme) {
          savedTheme = DEFAULT_THEME;
        }

        // 5. 将主题应用到 DOM (此时 savedTheme 必定是合法的三种之一)
        document.documentElement.setAttribute('data-theme', savedTheme);
        if (document.body) {
          document.body.setAttribute('data-theme', savedTheme);
        }

        // 6. 同步 AppState (修复了 Store 未检查的问题)
        if (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.theme !== savedTheme) {
          if (typeof Store !== 'undefined' && typeof Store.saveSettings === 'function') {
            AppState.settings = Store.saveSettings({ theme: savedTheme });
          }
        }

        // 7. 同步 AynAppearanceStore (修复了 .get() 可能返回 null 的空指针问题)
        if (typeof AynAppearanceStore !== 'undefined' && typeof AynAppearanceStore.update === 'function') {
          const currentStoreData = AynAppearanceStore.get();
          if (currentStoreData && currentStoreData.theme !== savedTheme) {
            AynAppearanceStore.update({ theme: savedTheme });
          }
        }

        // 8. 更新 Select 下拉框
        const sel = document.getElementById('topSkinSelect');
        if (sel) {
          // 确保 this 指向正确，如果是在对象方法内，建议加上类型检查
          if (typeof this.ensureSkinSelectHasMonoOption === 'function') {
            this.ensureSkinSelectHasMonoOption(sel);
          }
          // 因为 savedTheme 已经是合法的 light/dark/mono，直接赋值即可，不会出现找不到 option 的问题
          sel.value = savedTheme; 
        }
      },

        STAGE_DISPLAY_KEY: 'ayn_stage_display_v1',
        STAGE_FONT_SIZES: {
          sm: { fs: '13.5px', userFs: '13px',   lh: '1.52' },
          md: { fs: '15px',   userFs: '14.5px', lh: '1.58' },
          lg: { fs: '16.5px', userFs: '16px',   lh: '1.62' },
          xl: { fs: '18px',   userFs: '17px',   lh: '1.66' }
        },
        STAGE_FONT_FAMILIES: {
          system:  'var(--font-sans)',
          serif:   '"Songti SC", "Noto Serif SC", "Source Han Serif SC", Georgia, "Times New Roman", serif',
          rounded: '"Plus Jakarta Sans", "Inter", "Hiragino Maru Gothic ProN", "PingFang SC", sans-serif',
          mono:    '"JetBrains Mono", "SF Mono", Menlo, Consolas, "PingFang SC", monospace'
        },
        STAGE_WIDTHS: {
          standard: '680px',
          wide:     '820px',
          ultra:    '960px'
        },

        getStageDisplayPrefs: function () {
          let stored = null;
          try {
            const raw = window.localStorage && window.localStorage.getItem(this.STAGE_DISPLAY_KEY);
            if (raw) stored = JSON.parse(raw);
          } catch (_) {}
          const st = (typeof AppState !== 'undefined' && AppState.settings) ? AppState.settings : {};
          const fsKey = (stored && stored.fontSize) || st.stageChatFontSize || 'md';
          const ffKey = (stored && stored.fontFamily) || st.stageChatFontFamily || 'system';
          const wKey  = (stored && stored.width) || st.stageChatWidth || 'standard';
          return {
            fontSize: this.STAGE_FONT_SIZES[fsKey] ? fsKey : 'md',
            fontFamily: this.STAGE_FONT_FAMILIES[ffKey] ? ffKey : 'system',
            width: this.STAGE_WIDTHS[wKey] ? wKey : 'standard'
          };
        },

        saveStageDisplayPrefs: function (patch) {
          const cur = this.getStageDisplayPrefs();
          const next = Object.assign({}, cur, patch || {});
          if (!this.STAGE_FONT_SIZES[next.fontSize]) next.fontSize = 'md';
          if (!this.STAGE_FONT_FAMILIES[next.fontFamily]) next.fontFamily = 'system';
          if (!this.STAGE_WIDTHS[next.width]) next.width = 'standard';
          try {
            if (window.localStorage) {
              window.localStorage.setItem(this.STAGE_DISPLAY_KEY, JSON.stringify(next));
            }
          } catch (_) {}
          if (typeof Store !== 'undefined' && typeof Store.saveSettings === 'function') {
            AppState.settings = Store.saveSettings({
              stageChatFontSize: next.fontSize,
              stageChatFontFamily: next.fontFamily,
              stageChatWidth: next.width
            });
          }
          this.applyStageDisplayPrefs(next);
          this.renderStageDisplaySettings();
          return next;
        },

        applyStageDisplayPrefs: function (prefs) {
          const p = prefs || this.getStageDisplayPrefs();
          const fsCfg = this.STAGE_FONT_SIZES[p.fontSize] || this.STAGE_FONT_SIZES.md;
          const ffVal = this.STAGE_FONT_FAMILIES[p.fontFamily] || this.STAGE_FONT_FAMILIES.system;
          const wVal  = this.STAGE_WIDTHS[p.width] || this.STAGE_WIDTHS.standard;
          const root = document.documentElement;
          if (!root) return;
          root.style.setProperty('--stage-chat-fs', fsCfg.fs);
          root.style.setProperty('--stage-chat-user-fs', fsCfg.userFs);
          root.style.setProperty('--stage-chat-lh', fsCfg.lh);
          root.style.setProperty('--stage-chat-font', ffVal);
          root.style.setProperty('--stage-chat-width', wVal);
        },

        renderStageDisplaySettings: function () {
          const card = document.getElementById('wsStageDisplayCard');
          if (!card) return;
          const p = this.getStageDisplayPrefs();
          const L = {
            'zh-CN': {
              title: '首页对话显示', sub: '仅作用于首页居中对话视窗，不影响输入框与弹窗',
              fsLbl: '字号', ffLbl: '字体', wLbl: '视窗宽度',
              fs: { sm: '紧凑', md: '标准', lg: '舒适', xl: '大号' },
              ff: { system: '系统默认', serif: '书卷衬线', rounded: '现代圆润', mono: '等宽极客' },
              w:  { standard: '标准 · 680px', wide: '宽敞 · 820px', ultra: '宽屏 · 960px' },
              preview: '好的，已为你保留当前上下文。随时告诉我下一步想法 — Ayuni 2026'
            },
            'zh-TW': {
              title: '首頁對話顯示', sub: '僅作用於首頁置中對話視窗，不影響輸入框與彈窗',
              fsLbl: '字號', ffLbl: '字體', wLbl: '視窗寬度',
              fs: { sm: '緊湊', md: '標準', lg: '舒適', xl: '大號' },
              ff: { system: '系統預設', serif: '書卷襯線', rounded: '現代圓潤', mono: '等寬極客' },
              w:  { standard: '標準 · 680px', wide: '寬敞 · 820px', ultra: '寬螢幕 · 960px' },
              preview: '好的，已為你保留目前上下文。隨時告訴我下一步想法 — Ayuni 2026'
            },
            'en': {
              title: 'Homepage Dialogue Display', sub: 'Applies only to the homepage dialogue viewport (input bar & modals unchanged)',
              fsLbl: 'Font Size', ffLbl: 'Font Family', wLbl: 'Viewport Width',
              fs: { sm: 'Compact', md: 'Standard', lg: 'Comfort', xl: 'Large' },
              ff: { system: 'System', serif: 'Serif', rounded: 'Modern', mono: 'Mono' },
              w:  { standard: 'Standard · 680px', wide: 'Wide · 820px', ultra: 'Extra Wide · 960px' },
              preview: 'Context kept. Let me know what you want to explore next — Ayuni 2026'
            },
            'ja': {
              title: 'ホーム会話の表示', sub: 'ホーム画面の会話ビューポートにのみ適用されます（入力欄・ポップアップは変更されません）',
              fsLbl: '文字サイズ', ffLbl: 'フォント', wLbl: 'ビューポート幅',
              fs: { sm: 'コンパクト', md: '標準', lg: '快適', xl: '大' },
              ff: { system: 'システム', serif: '明朝・セリフ', rounded: 'モダン', mono: '等幅' },
              w:  { standard: '標準 · 680px', wide: 'ワイド · 820px', ultra: 'ウルトラ · 960px' },
              preview: '文脈は保持しています。次のアイデアをいつでもどうぞ — Ayuni 2026'
            },
            'ko': {
              title: '홈 대화 표시 설정', sub: '홈 대화 뷰포트에만 적용되며 입력창과 팝업에는 영향 없음',
              fsLbl: '글꼴 크기', ffLbl: '글꼴', wLbl: '뷰포트 너비',
              fs: { sm: '조밀하게', md: '표준', lg: '편안하게', xl: '크게' },
              ff: { system: '시스템 기본', serif: '명조 세리프', rounded: '모던', mono: '고정폭' },
              w:  { standard: '표준 · 680px', wide: '넓게 · 820px', ultra: '와이드 · 960px' },
              preview: '현재 맥락을 유지하고 있어요. 다음 아이디어를 편하게 말해 주세요 — Ayuni 2026'
            },
            'fr': {
              title: 'Affichage du dialogue', sub: 'S’applique uniquement à la fenêtre de dialogue d’accueil',
              fsLbl: 'Taille', ffLbl: 'Police', wLbl: 'Largeur',
              fs: { sm: 'Compact', md: 'Standard', lg: 'Confort', xl: 'Grand' },
              ff: { system: 'Système', serif: 'Serif', rounded: 'Moderne', mono: 'Mono' },
              w:  { standard: 'Standard · 680px', wide: 'Large · 820px', ultra: 'Très large · 960px' },
              preview: 'Contexte conservé. Dites-moi la suite quand vous êtes prêt — Ayuni 2026'
            },
            'es': {
              title: 'Visualización del diálogo', sub: 'Solo se aplica a la ventana de diálogo principal',
              fsLbl: 'Tamaño', ffLbl: 'Fuente', wLbl: 'Ancho',
              fs: { sm: 'Compacto', md: 'Estándar', lg: 'Cómodo', xl: 'Grande' },
              ff: { system: 'Sistema', serif: 'Serif', rounded: 'Moderna', mono: 'Mono' },
              w:  { standard: 'Estándar · 680px', wide: 'Ancho · 820px', ultra: 'Extra ancho · 960px' },
              preview: 'Contexto guardado. Cuéntame cuál es el siguiente paso — Ayuni 2026'
            }
          }[this.getLangBucket5()] || {
            title: 'Homepage Dialogue Display', sub: 'Applies only to the homepage dialogue viewport (input bar & modals unchanged)',
            fsLbl: 'Font Size', ffLbl: 'Font Family', wLbl: 'Viewport Width',
            fs: { sm: 'Compact', md: 'Standard', lg: 'Comfort', xl: 'Large' },
            ff: { system: 'System', serif: 'Serif', rounded: 'Modern', mono: 'Mono' },
            w:  { standard: 'Standard · 680px', wide: 'Wide · 820px', ultra: 'Extra Wide · 960px' },
            preview: 'Context kept. Let me know what you want to explore next — Ayuni 2026'
          };

          const setT = function (id, val) { const el = document.getElementById(id); if (el) el.textContent = val; };
          setT('wsStageDisplayTitle', L.title);
          setT('wsStageDisplaySub', L.sub);
          setT('wsStageFontSizeLabel', L.fsLbl);
          setT('wsStageFontSizeValue', (this.STAGE_FONT_SIZES[p.fontSize] || this.STAGE_FONT_SIZES.md).fs);
          setT('wsStageFontFamilyLabel', L.ffLbl);
          setT('wsStageFontFamilyValue', L.ff[p.fontFamily] || L.ff.system);
          setT('wsStageWidthLabel', L.wLbl);
          setT('wsStageWidthValue', this.STAGE_WIDTHS[p.width] || '680px');

          const pvEl = card.querySelector('.ws-sd-preview-text');
          if (pvEl) pvEl.textContent = L.preview;

          const self = this;
          card.querySelectorAll('[data-stage-fs]').forEach(function (btn) {
            const k = btn.getAttribute('data-stage-fs');
            if (L.fs[k]) btn.textContent = L.fs[k];
            btn.classList.toggle('is-active', k === p.fontSize);
            btn.setAttribute('aria-checked', String(k === p.fontSize));
            if (!btn.dataset.stageDisplayBound) {
              btn.dataset.stageDisplayBound = '1';
              btn.addEventListener('click', function () {
                self.saveStageDisplayPrefs({ fontSize: k });
              });
            }
          });
          card.querySelectorAll('[data-stage-ff]').forEach(function (btn) {
            const k = btn.getAttribute('data-stage-ff');
            if (L.ff[k]) btn.textContent = L.ff[k];
            btn.classList.toggle('is-active', k === p.fontFamily);
            btn.setAttribute('aria-checked', String(k === p.fontFamily));
            if (!btn.dataset.stageDisplayBound) {
              btn.dataset.stageDisplayBound = '1';
              btn.addEventListener('click', function () {
                self.saveStageDisplayPrefs({ fontFamily: k });
              });
            }
          });
          card.querySelectorAll('[data-stage-w]').forEach(function (btn) {
            const k = btn.getAttribute('data-stage-w');
            if (L.w[k]) btn.textContent = L.w[k];
            btn.classList.toggle('is-active', k === p.width);
            btn.setAttribute('aria-checked', String(k === p.width));
            if (!btn.dataset.stageDisplayBound) {
              btn.dataset.stageDisplayBound = '1';
              btn.addEventListener('click', function () {
                self.saveStageDisplayPrefs({ width: k });
              });
            }
          });
        },

        init: function () {
          this.applySavedThemeOnBoot();
          this.applyStageDisplayPrefs();
          (function initOfflineReadonlyBanner() {
            const syncOffline = function () {
              const b = document.getElementById('offlineReadonlyBanner');
              if (!b) return;
              const isOff = (typeof navigator !== 'undefined' && navigator.onLine === false);
              b.classList.toggle('hidden', !isOff);
            };
            syncOffline();
            window.addEventListener('online', syncOffline);
            window.addEventListener('offline', syncOffline);
          })();
          (function initLockScreenDate() {
            const updateDate = function () {
              const modal = document.getElementById('lockScreenModal');
              if (!modal || modal.classList.contains('hidden')) return;
              const now = new Date();
              const timeEl = document.getElementById('lockClockTime');
              if (timeEl) {
                timeEl.textContent =
                  String(now.getHours()).padStart(2, '0') + ':' +
                  String(now.getMinutes()).padStart(2, '0') + ':' +
                  String(now.getSeconds()).padStart(2, '0');
              }
              const dateEl = document.getElementById('lockClockDate');
              if (dateEl) {
                const loc = (typeof getLangConfig === 'function' && getLangConfig().locale) ? getLangConfig().locale : undefined;
                try {
                  dateEl.textContent = now.toLocaleDateString(loc, { month: 'long', day: 'numeric', weekday: 'long' });
                } catch (_) {
                  dateEl.textContent = now.toLocaleDateString();
                }
              }
            };
            updateDate();
            setInterval(updateDate, 1000);
            const modalEl = document.getElementById('lockScreenModal');
            if (modalEl && typeof MutationObserver !== 'undefined') {
              const mo = new MutationObserver(function () {
                if (!modalEl.classList.contains('hidden')) updateDate();
              });
              mo.observe(modalEl, { attributes: true, attributeFilter: ['class'] });
            }
          })();

          syncAyuniFaviconAndSlots();
          
          this.populateLanguageSelectors();
          this.applyDebugMode();
          this.loadVoices();
          if (tts.supported && typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
            window.speechSynthesis.onvoiceschanged = function () { UI.loadVoices(); };
          }
          this.bindEvents();
          this.applyLanguage(getLangCode(), false);
          if (typeof this.ensureScheduleWorkbenchTab === 'function') this.ensureScheduleWorkbenchTab();
          if (typeof ReadingWritingStudio !== 'undefined') ReadingWritingStudio.mount();
          if (typeof orb !== 'undefined' && orb && orb.resize) orb.resize();
          if (typeof window.__aynMarkHydrated === 'function') window.__aynMarkHydrated();
          setTimeout(function () { if (typeof orb !== 'undefined' && orb && orb.resize) orb.resize(); }, 60);
        },

        applyDebugMode: function () {
          const debugElements = [
            document.getElementById('wsTabLogs'),
            document.getElementById('wsDevReonboardBtn')
          ];
          debugElements.forEach(function (el) {
            if (el) el.classList.toggle('hidden', !DEBUG_MODE);
          });
          if (!DEBUG_MODE && AppState.activeWorkspaceTab === 'logs') {
            AppState.activeWorkspaceTab = 'vault';
          }
        },

        populateLanguageSelectors: function () {
          const optionsHtml = SUPPORTED_LANGUAGES.map(function (lang) {
            return '<option value="' + lang.code + '">' + lang.label + '</option>';
          }).join('');
          ['topLangSelect', 'welcomeLangSelect', 'wsLangSelect'].forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
              el.innerHTML = optionsHtml;
              el.value = getLangCode();
            }
          });
        },

        getLangBucket5: function () {
          const raw = String((typeof getLangCode === 'function' ? getLangCode() : '') || (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.language) || 'en').toLowerCase();
          if (raw.indexOf('zh-tw') === 0 || raw.indexOf('zh-hk') === 0 || raw.indexOf('zh-hant') === 0) return 'zh-TW';
          if (raw.indexOf('zh') === 0) return 'zh-CN';
          if (raw.indexOf('ja') === 0) return 'ja';
          if (raw.indexOf('ko') === 0) return 'ko';
          if (raw.indexOf('fr') === 0) return 'fr';
          if (raw.indexOf('es') === 0) return 'es';
          return 'en';
        },

        tr5: function (map) {
          return (map && map[this.getLangBucket5()]) || (map && map['en']) || '';
        },

        getLocalizedKeyPlaceholder: function (providerId, meta) {
          const pid = String(providerId || (meta && meta.id) || '').toLowerCase();
          if (pid === 'ollama' || (meta && meta.noKeyRequired)) {
            const map = {
              'zh-CN': '本地 Ollama 无需填写 API Key（若自建代理鉴权可在此填写）',
              'zh-TW': '本機 Ollama 無需填寫 API Key（若自建代理驗證可在此填寫）',
              'en': 'No API Key required for local Ollama (optional for proxied auth)',
              'ja': 'ローカル Ollama は API Key 不要です（プロキシ認証時のみ任意入力）',
              'ko': '로컬 Ollama는 API Key가 필요 없습니다(프록시 인증 시 선택 입력)',
              'fr': 'Aucune clé API requise pour Ollama local (facultatif pour proxy)',
              'es': 'No se requiere clave API para Ollama local (opcional para proxy)'
            };
            return map[this.getLangBucket5()] || map['en'];
          }
          return (meta && meta.keyPlaceholder) ? meta.keyPlaceholder : 'API Key';
        },

        ensureWelcomeMenuIcon: function () {
          const btn = document.getElementById('topOpenWelcomeBtn');
          if (!btn) return;
          if (!btn.querySelector('svg.os-wel-menu-icon')) {
            const existingSvg = btn.querySelector('svg');
            if (existingSvg) {
              existingSvg.classList.add('os-wel-menu-icon');
            } else {
              const svgWrap = document.createElement('span');
              svgWrap.innerHTML = '<svg class="os-wel-menu-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>';
              if (svgWrap.firstChild) {
                btn.insertBefore(svgWrap.firstChild, btn.firstChild);
              }
            }
          }
          if (!btn.__ayuniWelIconObserver && typeof MutationObserver !== 'undefined') {
            const selfRef = this;
            const obs = new MutationObserver(function () {
              if (!btn.querySelector('svg.os-wel-menu-icon')) {
                selfRef.ensureWelcomeMenuIcon();
              }
            });
            obs.observe(btn, { childList: true });
            btn.__ayuniWelIconObserver = obs;
          }
        },

        applyLanguage: function (langCode, persist) {
          const code = I18N[langCode] ? langCode : 'zh-CN';
          if (persist) {
            AppState.settings = Store.saveSettings({ language: code });
            if (typeof PersonaManager !== 'undefined') {
              PersonaManager.said = [];
              PersonaManager.pending = [];
            }
            if (typeof this.setPersonaCaption === 'function') {
              this.setPersonaCaption('');
            }
          } else {
            AppState.settings.language = code;
          }
          document.documentElement.lang = code;
          try { window.dispatchEvent(new CustomEvent('ayn-lang-changed', { detail: { lang: code } })); } catch (_) {}

          ['topLangSelect', 'welcomeLangSelect', 'wsLangSelect'].forEach(function (id) {
            const el = document.getElementById(id);
            if (el && el.value !== code) el.value = code;
          });

          stt.configure({ lang: code, patienceMs: getPersonaMeta().patienceMs });
          this.loadVoices();

          // 更新静态界面文案
          const setText = function (id, text) {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
          };
          const setAttr = function (id, attr, val) {
            const el = document.getElementById(id);
            if (el) el.setAttribute(attr, val);
          };

          setAttr('netStatusPill', 'title', t('netTitle'));
          setText('topMenuLangLabel', t('topMenuLangLabel'));
          setText('topMenuSkinLabel', t('topMenuSkinLabel'));
          setText('topMenuNetLabel', t('topMenuNetLabel'));
          if (typeof UI !== 'undefined' && UI.renderWorkModeUI) UI.renderWorkModeUI();
          setText('topCheckConnLabel', t('topCheckConnBtn'));
          const _osNavMap = {
            'zh-CN': { asst: '助手', read: '阅读', mem: '记忆', task: '任务', more: '更多', light: '浅色', mono: '暖纸', dark: '暗黑', app: '形象定制', dlg: '当前对话' },
            'zh-TW': { asst: '助手', read: '閱讀', mem: '記憶', task: '任務', more: '更多', light: '淺色', mono: '暖紙', dark: '暗黑', app: '形象訂製', dlg: '目前對話' },
            'en-US': { asst: 'Assistant', read: 'Reader', mem: 'Memory', task: 'Tasks', more: 'More', light: 'Light', mono: 'Warm Paper', dark: 'Dark', app: 'Appearance', dlg: 'Current Dialog' },
            'ja-JP': { asst: 'アシスタント', read: 'リーダー', mem: 'メモリ', task: 'タスク', more: 'その他', light: 'ライト', mono: 'ウォーム紙', dark: 'ダーク', app: '外観カスタム', dlg: '現在の会話' },
            'ko-KR': { asst: '어시스턴트', read: '리더', mem: '메모리', task: '작업', more: '더보기', light: '라이트', mono: '웜 페이퍼', dark: '다크', app: '외형 커스텀', dlg: '현재 대화' },
            'fr-FR': { asst: 'Assistant', read: 'Lecteur', mem: 'Mémoire', task: 'Tâches', more: 'Plus', light: 'Clair', mono: 'Papier', dark: 'Sombre', app: 'Apparence', dlg: 'Dialogue actif' },
            'es-ES': { asst: 'Asistente', read: 'Lector', mem: 'Memoria', task: 'Tareas', more: 'Más', light: 'Claro', mono: 'Papel', dark: 'Oscuro', app: 'Apariencia', dlg: 'Diálogo actual' }
          };
          const _navTr = _osNavMap[getLangCode()] || _osNavMap['en-US'];
          setAttr('osNavAssistant', 'data-tip', _navTr.asst);
          setAttr('osNavAssistant', 'aria-label', _navTr.asst);
          setAttr('osNavReader', 'data-tip', _navTr.read);
          setAttr('osNavReader', 'aria-label', _navTr.read);
          setAttr('osNavMemory', 'data-tip', _navTr.mem);
          setAttr('osNavMemory', 'aria-label', _navTr.mem);
          setAttr('providerTaskPill', 'data-tip', _navTr.task);
          setAttr('providerTaskPill', 'aria-label', _navTr.task);
          setAttr('topMoreBtn', 'data-tip', _navTr.more);
          setAttr('topMoreBtn', 'aria-label', _navTr.more);
          setText('topOpenAppearanceLabel', _navTr.app);
          document.querySelectorAll('[data-os-theme="light"], [data-wel-theme="light"]').forEach(function (el) {
            el.setAttribute('data-tip', _navTr.light);
            el.setAttribute('aria-label', _navTr.light);
          });
          document.querySelectorAll('[data-os-theme="mono"], [data-wel-theme="mono"]').forEach(function (el) {
            el.setAttribute('data-tip', _navTr.mono);
            el.setAttribute('aria-label', _navTr.mono);
          });
          document.querySelectorAll('[data-os-theme="dark"], [data-wel-theme="dark"]').forEach(function (el) {
            el.setAttribute('data-tip', _navTr.dark);
            el.setAttribute('aria-label', _navTr.dark);
          });
          if (typeof this.syncWelcomeSkinButtons === 'function') this.syncWelcomeSkinButtons();
          const _b5 = (typeof this.getLangBucket5 === 'function') ? this.getLangBucket5() : 'en';
          const _spaceI18n = {
            'zh-CN': {
              settings: '设置',
              memHead: '记忆与知识库',
              memSub: '归档对话、任务报告与自动收录的本机书签均静默沉淀于此。',
              memTl: '记忆时间轴', memBm: '本机书签', memDocs: '文档归档',
              memDocsHint: '已结束会话或从阅读中移除的文档会沉淀于此。归档文档须先「引用到当前会话」后才能阅读；删除后将彻底抹除，不再对系统任何位置可见。',
              archSearch: '搜索归档文档文件名或类型…',
              memSearch: '搜索记忆标题、要点或主题…',
              bmHint: '书签由助手自动收录：在首页对话中直接发送网页链接，Ayuni 会自动提取标题、归类标签并保存至此。',
              bmSearch: '搜索书签名称、备注或链接…',
              taskHead: '后台任务与交付',
              taskSub: '复杂调研在后台静默运行；点击已完成任务弹出独立结果窗口阅读，可按需分享、存记忆或引入阅读列表。',
              taskQueue: '任务队列', taskLogs: '运行日志',
              taskPh: '输入后台调研或分析主题（例如：对比 2026 本地大模型部署方案）…',
              taskSubmit: '立即委派',
              kRun: '进行中', kQue: '排队中', kDel: '已交付成果',
              pdfTitle: 'PDF 阅读器', pdfHint: '可直接开口提问', pdfExp: '语音解读这段'
            },
            'zh-TW': {
              settings: '設定',
              memHead: '記憶與知識庫',
              memSub: '歸檔對話、任務報告與自動收錄的本機書籤均靜默沉澱於此。',
              memTl: '記憶時間軸', memBm: '本機書籤', memDocs: '文件歸檔',
              memDocsHint: '已結束會話或從閱讀中移除的文件會沉澱於此。歸檔文件須先「引用到目前會話」後才能閱讀；刪除後將徹底抹除，不再對系統任何位置可見。',
              archSearch: '搜尋歸檔文件檔名或類型…',
              memSearch: '搜尋記憶標題、要點或主題…',
              bmHint: '書籤由助手自動收錄：在首頁對話中直接傳送網頁連結，Ayuni 會自動擷取標題、歸類標籤並儲存至此。',
              bmSearch: '搜尋書籤名稱、備註或連結…',
              taskHead: '背景任務與交付',
              taskSub: '複雜調研在背景靜默執行；點擊已完成任務彈出獨立結果視窗閱讀，可按需分享、存記憶或引入閱讀清單。',
              taskQueue: '任務佇列', taskLogs: '執行日誌',
              taskPh: '輸入背景調研或分析主題（例如：對比 2026 本機大模型部署方案）…',
              taskSubmit: '立即委派',
              kRun: '進行中', kQue: '排隊中', kDel: '已交付成果',
              pdfTitle: 'PDF 閱讀器', pdfHint: '可直接開口提問', pdfExp: '語音解讀這段'
            },
            'en': {
              settings: 'Settings',
              memHead: 'Memory & Knowledge',
              memSub: 'Archived dialogs, task reports, and auto-saved local bookmarks live here.',
              memTl: 'Timeline', memBm: 'Bookmarks', memDocs: 'Archived Docs',
              memDocsHint: 'Documents from ended sessions or removed reading items live here. Cite a document back into an active session before reading; deleting it permanently hides it everywhere.',
              archSearch: 'Search archived documents…',
              memSearch: 'Search memories, key points, or topics…',
              bmHint: 'Auto-saved bookmarks: send any URL in chat and Ayuni will extract its title, tag it, and save it locally here.',
              bmSearch: 'Search bookmarks, notes, or URLs…',
              taskHead: 'Background Tasks & Deliverables',
              taskSub: 'Deep research runs silently in the background. Click any completed deliverable to read, share, save, or import.',
              taskQueue: 'Task Queue', taskLogs: 'Activity Logs',
              taskPh: 'Delegate a background research or analysis topic…',
              taskSubmit: 'Delegate Task',
              kRun: 'Running', kQue: 'Queued', kDel: 'Delivered',
              pdfTitle: 'PDF Reader', pdfHint: 'Ask directly by voice', pdfExp: 'Explain selection'
            },
            'ja': {
              settings: '設定',
              memHead: 'メモリとナレッジベース',
              memSub: 'アーカイブされた会話、タスクレポート、自動保存されたブックマークがここに集約されます。',
              memTl: 'タイムライン', memBm: 'ブックマーク', memDocs: 'アーカイブ文書',
              memDocsHint: '終了した会話や閲覧リストから外した文書がここに保存されます。閲覧するには先に現在の会話へ引用してください。削除すると完全に消去されます。',
              archSearch: 'アーカイブ文書を検索…',
              memSearch: 'メモリのタイトル・要点・トピックを検索…',
              bmHint: '自動ブックマーク：チャットに URL を送ると、Ayuni がタイトルとタグを自動整理してローカル保存します。',
              bmSearch: 'ブックマーク名・メモ・URL を検索…',
              taskHead: 'バックグラウンドタスクと成果物',
              taskSub: '複雑な調査はバックグラウンドで静かに実行されます。完了した成果物をクリックして閲覧・共有・保存できます。',
              taskQueue: 'タスクキュー', taskLogs: '実行ログ',
              taskPh: 'バックグラウンド調査や分析テーマを入力…',
              taskSubmit: '今すぐ依頼',
              kRun: '実行中', kQue: '待機中', kDel: '完了済み',
              pdfTitle: 'PDF リーダー', pdfHint: 'そのまま話しかけて質問', pdfExp: '選択範囲を解説'
            },
            'ko': {
              settings: '설정',
              memHead: '메모리 및 지식 베이스',
              memSub: '보관된 대화, 작업 리포트 및 자동 저장된 로컬 북마크가 이곳에 모입니다.',
              memTl: '타임라인', memBm: '북마크', memDocs: '보관 문서',
              memDocsHint: '종료된 대화나 읽기 목록에서 제거된 문서가 이곳에 보관됩니다. 읽으려면 먼저 현재 대화로 인용해야 하며, 삭제하면 시스템에서 완전히 사라집니다.',
              archSearch: '보관 문서 파일명 또는 유형 검색…',
              memSearch: '메모리 제목, 핵심 요약, 주제 검색…',
              bmHint: '자동 북마크: 대화창에 웹 링크를 보내면 Ayuni가 제목과 태그를 자동 정리해 로컬에 저장합니다.',
              bmSearch: '북마크 이름, 메모, 링크 검색…',
              taskHead: '백그라운드 작업 및 결과물',
              taskSub: '복잡한 리서치가 백그라운드에서 실행됩니다. 완료된 결과물을 클릭해 독립 창에서 읽고 공유하거나 저장할 수 있습니다.',
              taskQueue: '작업 대기열', taskLogs: '실행 로그',
              taskPh: '백그라운드 리서치 또는 분석 주제를 입력하세요…',
              taskSubmit: '작업 위임',
              kRun: '진행 중', kQue: '대기 중', kDel: '완료된 결과물',
              pdfTitle: 'PDF 리더', pdfHint: '바로 음성으로 질문 가능', pdfExp: '선택 영역 해설'
            },
            'fr': {
              settings: 'Paramètres',
              memHead: 'Mémoire et Base de connaissances',
              memSub: 'Les dialogues archivés, rapports de tâches et favoris locaux sont enregistrés ici.',
              memTl: 'Chronologie', memBm: 'Favoris', memDocs: 'Documents archivés',
              memDocsHint: 'Les documents des sessions terminées ou retirés de la lecture apparaissent ici. Citez un document dans une session active avant de le lire ; sa suppression est définitive.',
              archSearch: 'Rechercher des documents archivés…',
              memSearch: 'Rechercher titres, points clés ou sujets…',
              bmHint: 'Favoris automatiques : envoyez une URL dans le chat et Ayuni extraira son titre, l’étiquettera et l’enregistrera ici.',
              bmSearch: 'Rechercher favoris, notes ou URL…',
              taskHead: 'Tâches en arrière-plan et Livrables',
              taskSub: 'Les recherches complexes s’exécutent en arrière-plan. Cliquez sur un résultat pour le lire, partager ou enregistrer.',
              taskQueue: 'File des tâches', taskLogs: 'Journaux d’activité',
              taskPh: 'Déléguer un sujet de recherche ou d’analyse en arrière-plan…',
              taskSubmit: 'Déléguer',
              kRun: 'En cours', kQue: 'En attente', kDel: 'Livrés',
              pdfTitle: 'Lecteur PDF', pdfHint: 'Demandez directement à la voix', pdfExp: 'Expliquer la sélection'
            },
            'es': {
              settings: 'Configuración',
              memHead: 'Memoria y Base de conocimientos',
              memSub: 'Los diálogos archivados, informes de tareas y marcadores locales se guardan aquí.',
              memTl: 'Cronología', memBm: 'Marcadores', memDocs: 'Documentos archivados',
              memDocsHint: 'Los documentos de sesiones finalizadas o retirados de la lectura aparecen aquí. Cita un documento en una sesión activa antes de leerlo; eliminarlo es permanente.',
              archSearch: 'Buscar documentos archivados…',
              memSearch: 'Buscar títulos, puntos clave o temas…',
              bmHint: 'Marcadores automáticos: envía cualquier URL en el chat y Ayuni extraerá su título, lo etiquetará y lo guardará aquí.',
              bmSearch: 'Buscar marcadores, notas o URL…',
              taskHead: 'Tareas en segundo plano y Entregables',
              taskSub: 'La investigación profunda se ejecuta en segundo plano. Haz clic en cualquier resultado para leerlo, compartirlo o guardarlo.',
              taskQueue: 'Cola de tareas', taskLogs: 'Registros de actividad',
              taskPh: 'Delegar un tema de investigación o análisis en segundo plano…',
              taskSubmit: 'Delegar',
              kRun: 'En curso', kQue: 'En cola', kDel: 'Entregados',
              pdfTitle: 'Lector PDF', pdfHint: 'Pregunta directamente por voz', pdfExp: 'Explicar selección'
            }
          };
          const _sp = _spaceI18n[_b5] || _spaceI18n['en'];
          setText('osMemHeading', _sp.memHead);
          setText('osMemSub', _sp.memSub);
          setAttr('osMemTabTimeline', 'data-tip', _sp.memTl);
          setAttr('osMemTabBookmarks', 'data-tip', _sp.memBm);
          setAttr('osMemTabDocs', 'data-tip', _sp.memDocs);
          setText('osMemDocsHint', _sp.memDocsHint);
          setAttr('osArchDocSearchInput', 'placeholder', _sp.archSearch);
          setAttr('osMemSearchInput', 'placeholder', _sp.memSearch);
          setText('osMemBmHint', _sp.bmHint);
          setAttr('osBmSearchInput', 'placeholder', _sp.bmSearch);
          setText('osTasksHeading', _sp.taskHead);
          setText('osTasksSub', _sp.taskSub);
          setAttr('osTaskSubQueueBtn', 'data-tip', _sp.taskQueue);
          setAttr('osTaskSubLogsBtn', 'data-tip', _sp.taskLogs);
          setAttr('osCustomTaskInput', 'placeholder', _sp.taskPh);
          setAttr('osCustomTaskSubmitBtn', 'data-tip', _sp.taskSubmit);
          setText('osTaskRunningKicker', _sp.kRun);
          setText('osTaskQueuedKicker', _sp.kQue);
          setText('osTaskDeliveredKicker', _sp.kDel);
          setText('pdfReaderTitle', _sp.pdfTitle);
          setText('pdfFsBubbleHintText', _sp.pdfHint);
          setText('pdfFsBubbleExplainBtn', _sp.pdfExp);
          if (this.activeOsSpace === 'memory' && typeof this.renderOsMemorySpace === 'function') this.renderOsMemorySpace();
          if (this.activeOsSpace === 'tasks' && typeof this.renderOsTasksSpace === 'function') this.renderOsTasksSpace();
          const setTabText = function (id, val) {
            const el = document.getElementById(id);
            if (!el) return;
            const lbl = el.querySelector('.ws-tab-label');
            if (lbl) lbl.textContent = val;
            else el.textContent = val;
          };
          setText('openWorkspaceBtnLabel', _sp.settings);
          if (typeof this.ensureWelcomeMenuIcon === 'function') this.ensureWelcomeMenuIcon();
          setAttr('orbButton', 'aria-label', t('orbAria'));
          setAttr('orbButton', 'title', t('orbTitle'));
          setText('stopArchiveBtnText', t('stopArchiveBtn'));
          const _startChatLabel = this.tr5({
            'zh-CN': '开始对话',
            'zh-TW': '開始對話',
            'en': 'Start Chat',
            'ja': 'チャットを開始',
            'ko': '대화 시작',
            'fr': 'Démarrer',
            'es': 'Iniciar chat'
          });
          setText('enterSilentTextLabel', _startChatLabel);
          setAttr('textSessionSendBtn', 'aria-label', t('textSendBtn'));
          setAttr('textSessionSendBtn', 'data-tip', t('textSendBtn'));
          if (typeof this.syncComposerMicUI === 'function') this.syncComposerMicUI();
          setText('stageUploadDocLabel', t('stageUploadDocLabel'));
          setText('pdfTextSelectionSendBtn', t('textSendBtn'));
          setText('pdfFsTextSendBtn', t('textSendBtn'));
          if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.syncFullscreenBubble) {
            WorkModePdfReader.syncFullscreenBubble();
          }

          setText('topMenuLangLabel', t('topMenuLangLabel'));
          setText('topMenuNetLabel', t('topMenuNetLabel'));
          setText('topOpenHelpLabel', t('topOpenHelpBtn'));
          setText('topCheckConnLabel', t('topCheckConnBtn'));
          setText('closeLegalModalBtn', t('summaryCloseBtn'));
          if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.syncOverviewBtnState) {
            WorkModePdfReader.syncOverviewBtnState();
          } else {
            setAttr('pdfFullOverviewBtn', 'title', t('pdfFullOverviewBtn'));
            setAttr('pdfFullOverviewBtn', 'aria-label', t('pdfFullOverviewBtn'));
          }
          setAttr('closePdfReaderBtn', 'title', t('summaryCloseBtn'));
          setAttr('closePdfReaderBtn', 'aria-label', t('summaryCloseBtn'));
          setText('helpModalTitle', t('helpModalTitle'));
          setText('helpRefreshBtn', t('helpRefreshBtn'));
          setText('closeHelpReaderBtn', t('helpBackHomeBtn'));
          setText('helpRawMdLink', t('helpRawMdLink'));
          setText('helpCopyLinkBtn', t('helpCopyLinkBtn'));
          setText('helpGuideChatTitle', t('helpGuideChatTitle'));
          setText('helpQuickHowToBtn', t('helpQuickHowToBtn'));
          setAttr('helpChatInput', 'placeholder', t('helpChatPlaceholder'));
          setText('helpChatSendBtn', t('textSendBtn'));
          setAttr('stageUploadDocBtn', 'title', t('stageUploadDocLabel'));
          setAttr('stageUploadDocBtn', 'aria-label', t('stageUploadDocLabel'));
          setAttr('textCapsuleWorkHoldBtn', 'title', t('capsuleModeBtnTitle'));
          setAttr('pdfReaderModeBtn', 'title', t('capsuleModeBtnTitle'));
          setText('srvHeaderTitle', t('srvTitle'));
          setText('srvHeaderSub', t('srvSub'));
          setAttr('pdfZoomOutBtn', 'title', t('pdfZoomOutTitle'));
          setAttr('pdfZoomInBtn', 'title', t('pdfZoomInTitle'));
          setAttr('pdfZoomResetBtn', 'title', t('pdfZoomResetTitle'));
          setAttr('pdfFullscreenBtn', 'title', t('pdfFsBtnTitle'));
          setText('pdfReaderIdleBannerText', t('pdfIdleBannerText'));
          setText('pdfReaderKeepSessionBtn', t('pdfIdleKeepBtn'));
          setText('pdfReaderEndSessionBtn', t('pdfIdleEndBtn'));
          setText('pdfSelBubbleTitle', t('pdfSelBubbleTitle'));
          setText('pdfFsBubbleClearBtn', t('pdfSelBubbleClear'));
          setText('pdfReplyBubbleTitle', t('pdfReplyBubbleTitle'));
          setText('pdfFsReplyCloseBtn', t('pdfReplyBubbleClose'));
          setText('taskResBadge', t('taskResBadge'));
          setAttr('taskResultWinShareBtn', 'data-tip', ayuniTr('shareBtnLabel'));
          setAttr('taskResultWinShareBtn', 'aria-label', ayuniTr('shareModalTitle'));
          const _wsSbLbl = document.querySelector('.ws-sidebar-section-label');
          if (_wsSbLbl) _wsSbLbl.textContent = ayuniTr('wsSidebarTitle');
          setAttr('taskResultWinExportPdfBtn', 'data-tip', t('summaryExportPdfBtn'));
          setAttr('taskResultWinExportPdfBtn', 'aria-label', t('summaryExportPdfBtn'));
          setAttr('taskResultWinVaultBtn', 'data-tip', t('taskBtnVault'));
          setAttr('taskResultWinVaultBtn', 'aria-label', t('taskBtnVault'));
          setAttr('taskResultWinRerunBtn', 'data-tip', t('taskBtnRerun'));
          setAttr('taskResultWinRerunBtn', 'aria-label', t('taskBtnRerun'));
          setAttr('taskResultWinDelBtn', 'data-tip', t('taskBtnDelete'));
          setAttr('taskResultWinDelBtn', 'aria-label', t('taskBtnDelete'));
          setAttr('closeTaskResultWinBtn', 'data-tip', t('summaryCloseBtn'));
          setAttr('closeTaskResultWinBtn', 'aria-label', t('summaryCloseBtn'));
          const _winModalEl = document.getElementById('taskResultWindowModal');
          const _isWinFs = !!(_winModalEl && _winModalEl.classList.contains('is-fullscreen'));
          const _fsTipNow = _isWinFs ? t('pdfFullscreenExit') : t('pdfFullscreenEnter');
          setAttr('taskResultWinFullscreenBtn', 'data-tip', _fsTipNow);
          setAttr('taskResultWinFullscreenBtn', 'aria-label', _fsTipNow);
          setText('imageLightboxCaption', t('imgLightboxCaption'));
          setText('imageLightboxDownloadBtn', t('imgLightboxDownload'));
          setText('closeImageLightboxBtn', t('summaryCloseBtn'));
          if (typeof this.renderBookmarksTab === 'function') this.renderBookmarksTab();
          if (typeof this.renderServicesTab === 'function') this.renderServicesTab();
          setAttr('bmSearchInput', 'placeholder', t('bmSearchPlaceholder'));
          const _syncMenuLabels = function (menuId, attrName) {
            const menu = document.getElementById(menuId);
            if (!menu) return;
            menu.querySelectorAll('[' + attrName + ']').forEach(function (it) {
              const spans = it.querySelectorAll('span');
              const txtSpan = spans[spans.length - 1];
              if (txtSpan) txtSpan.textContent = (it.getAttribute(attrName) === 'task') ? t('modeTaskShort') : t('modeChatShort');
            });
          };
          _syncMenuLabels('textCapsuleModeMenu', 'data-capsule-intent');
          _syncMenuLabels('pdfReaderModeMenu', 'data-reader-intent');
          const _capLbl = document.getElementById('textCapsuleWorkLabel');
          if (_capLbl) {
            const _isCapTask = document.querySelector('#textCapsuleModeMenu [data-capsule-intent="task"].is-selected');
            _capLbl.textContent = _isCapTask ? t('modeTaskShort') : t('modeChatShort');
          }
          const _rdLbl = document.getElementById('pdfReaderModeLabel');
          if (_rdLbl) {
            const _isRdTask = document.querySelector('#pdfReaderModeMenu [data-reader-intent="task"].is-selected');
            _rdLbl.textContent = _isRdTask ? t('modeTaskShort') : t('modeChatShort');
          }
          if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.syncFullscreenUi) {
            WorkModePdfReader.syncFullscreenUi();
          }

          setTabText('wsTabVault', t('tabVault'));
          setTabText('wsTabBookmarks', t('tabBookmarks'));
          setTabText('wsTabServices', t('tabServices'));
          setTabText('wsTabVoice', t('tabVoice'));
          setTabText('wsTabDisplay', this.tr5({ 'zh-CN': '显示与字体', 'zh-TW': '顯示與字體', 'en': 'Display & Font', 'ja': '表示とフォント', 'ko': '화면 및 글꼴', 'fr': 'Affichage & Police', 'es': 'Pantalla y Fuente' }));
          setTabText('wsTabModel', t('tabModel'));
          setTabText('wsTabLogs', t('tabLogs'));
          setText('wsDevReonboardBtn', t('devReonboardBtn'));
          setText('closeWorkspaceBtn', t('closeWsBtn'));

          setAttr('vaultSearchInput', 'placeholder', t('vaultSearchPlaceholder'));
          setText('vaultExportBtn', t('vaultExportAllBtn'));
          setText('vaultImportBtn', t('vaultImportAllBtn'));

          setText('wsPersonaCardTitle', t('personaCardTitle'));
          setText('wsPersonaLockedTag', t('personaLockedTag'));
          setText('wsPersonaRhythmLabel', t('personaRhythmLabel'));
          setText('wsVoiceLabel', t('voiceSelectLabel'));
          setText('wsRateLabel', t('rateSelectLabel'));
          setText('wsLangLabel', t('langSelectLabel'));
          setText('wsPreviewVoiceBtn', t('previewVoiceBtn'));

          setText('msSelectProviderTitle', t('selectProviderTitle'));
          setText('msFastBrainTitleText', this.tr5({
            'zh-CN': '日常对话',
            'zh-TW': '日常對話',
            'en': 'Daily Chat',
            'ja': '通常チャット',
            'ko': '일반 대화',
            'fr': 'Conversation',
            'es': 'Chat diario'
          }));
          setText('msFastBrainDesc', this.tr5({
            'zh-CN': '首页对话与常规问答',
            'zh-TW': '首頁對話與一般問答',
            'en': 'Homepage dialogue and everyday questions',
            'ja': 'ホーム画面での通常会話',
            'ko': '홈 대화 및 일반 질문',
            'fr': 'Dialogues et questions courantes',
            'es': 'Conversaciones y consultas diarias'
          }));
          setText('msSlowBrainTitleText', this.tr5({
            'zh-CN': '深度任务',
            'zh-TW': '深度任務',
            'en': 'Deep Tasks',
            'ja': 'バックグラウンド処理',
            'ko': '심층 작업',
            'fr': 'Tâches approfondies',
            'es': 'Tareas complejas'
          }));
          setText('msSlowBrainDesc', this.tr5({
            'zh-CN': '深度分析 · 后台任务 · 记忆整理',
            'zh-TW': '深度分析 · 背景任務 · 記憶整理',
            'en': 'Deep analysis · Background tasks · Memory',
            'ja': '詳細分析 · バックグラウンドタスク · メモリ整理',
            'ko': '심층 분석 · 백그라운드 작업 · 메모리 정리',
            'fr': 'Analyse approfondie · Tâches · Mémoire',
            'es': 'Análisis profundo · Tareas · Memoria'
          }));
          setText('msApiKeyLabel', t('apiKeyLabel'));
          setAttr('msModelCustomInput', 'placeholder', this.tr5({
            'zh-CN': '输入或选择 Chat 模型 ID',
            'zh-TW': '輸入或選擇 Chat 模型 ID',
            'en': 'Enter or pick a Chat model ID',
            'ja': 'Chat モデル ID を入力または選択',
            'ko': 'Chat 모델 ID 입력 또는 선택',
            'fr': 'Saisir ou choisir un modèle Chat',
            'es': 'Ingresa o elige un modelo Chat'
          }));
          setAttr('msTaskModelInput', 'placeholder', this.tr5({
            'zh-CN': '输入或选择性能模型 ID',
            'zh-TW': '輸入或選擇效能模型 ID',
            'en': 'Enter or pick a Performance model ID',
            'ja': 'パフォーマンスモデル ID を入力または選択',
            'ko': '성능 모델 ID 입력 또는 선택',
            'fr': 'Saisir ou choisir un modèle Performance',
            'es': 'Ingresa o elige un modelo de Rendimiento'
          }));
          setText('msBaseUrlLabel', t('baseUrlLabel'));
          setText('msSaveVerifyBtn', t('saveVerifyBtn'));
          setText('msSaveOnlyBtn', t('saveOnlyBtn'));
          setText('msClearKeyBtn', t('clearKeyBtn'));

          const logLevelSel = document.getElementById('logLevelSelect');
          if (logLevelSel && logLevelSel.options.length >= 4) {
            logLevelSel.options[0].textContent = t('logLevelAll');
            logLevelSel.options[1].textContent = t('logLevelInfo');
            logLevelSel.options[2].textContent = t('logLevelWarn');
            logLevelSel.options[3].textContent = t('logLevelError');
          }
          setAttr('logSearchInput', 'placeholder', t('logSearchPlaceholder'));
          setText('logCopyBtn', t('logCopyBtn'));
          setText('logClearBtn', t('logClearBtn'));

          if (typeof this.normalizeAllI18nBrand === 'function') this.normalizeAllI18nBrand();
          setText('summaryModalTitle', this.normalizeBrandAyn(t('summaryModalTitle')));
          setAttr('summaryCloseBtn', 'data-tip', t('summaryCloseBtn')); setAttr('summaryCloseBtn', 'aria-label', t('summaryCloseBtn'));
          setText('summaryArchiveLabel', this.normalizeBrandAyn(t('summaryArchiveLabel')));
          const _discTip = this.tr5({ 'zh-CN': '稍后再聊', 'zh-TW': '稍後再聊', 'en': 'Keep Chatting', 'ja': 'あとで続ける', 'ko': '나중에 계속하기', 'fr': 'Continuer plus tard', 'es': 'Seguir luego' });
          setAttr('summaryDiscardBtn', 'data-tip', _discTip);
          setAttr('summaryDiscardBtn', 'aria-label', _discTip);
          if (typeof this.syncSummaryActionTips === 'function') {
            this.syncSummaryActionTips();
          }

          setText('welcomeSubText', this.tr5({
            'zh-CN': '本地桌面阅读、写作与对话',
            'zh-TW': '本機桌面閱讀、寫作與對話',
            'en': 'Local desktop workspace for reading, writing & chat',
            'ja': 'ローカルで動く読書・執筆・会話ワークスペース',
            'ko': '로컬 데스크톱 읽기·쓰기·대화 워크스페이스',
            'fr': 'Espace local de lecture, d’écriture et de discussion',
            'es': 'Espacio local de lectura, escritura y conversación'
          }));
          setText('welcomeBackBtnLabel', ayuniTr('welBackBtn'));
          setAttr('topBrandHomeBtn', 'title', this.tr5({
            'zh-CN': '返回欢迎页',
            'zh-TW': '返回歡迎頁',
            'en': 'Welcome',
            'ja': 'ウェルカム画面へ',
            'ko': '환영 화면으로',
            'fr': 'Écran d’accueil',
            'es': 'Pantalla de bienvenida'
          }));
          setText('mobOverlayTitle', this.tr5({
            'zh-CN': '请在桌面浏览器使用 Ayuni',
            'zh-TW': '請在桌面瀏覽器使用 Ayuni',
            'en': 'Use Ayuni on a Desktop Browser',
            'ja': 'デスクトップブラウザで Ayuni をご利用ください',
            'ko': '데스크톱 브라우저에서 Ayuni를 사용해 주세요',
            'fr': 'Utilisez Ayuni sur un navigateur de bureau',
            'es': 'Usa Ayuni en un navegador de escritorio'
          }));
          setText('mobOverlayDesc', this.tr5({
            'zh-CN': 'Ayuni 网页版专为桌面深度阅读、写作与本地隐私存储打造，请使用桌面端浏览器打开。',
            'zh-TW': 'Ayuni 網頁版專為桌面深度閱讀、寫作與本機隱私儲存打造，請使用桌面端瀏覽器開啟。',
            'en': 'Ayuni Web is built for focused desktop reading, writing, and local-first storage. Please open it in a desktop browser.',
            'ja': 'Ayuni Web はデスクトップでの読書・執筆とローカル保存向けに設計されています。デスクトップブラウザから開いてください。',
            'ko': 'Ayuni 웹 버전은 데스크톱 집중 읽기, 글쓰기 및 로컬 저장에 최적화되어 있습니다. 데스크톱 브라우저로 열어 주세요.',
            'fr': 'Ayuni Web est conçu pour la lecture, l’écriture et le stockage local sur ordinateur. Ouvrez-le dans un navigateur de bureau.',
            'es': 'Ayuni Web está diseñado para lectura, escritura y almacenamiento local en escritorio. Ábrelo desde un navegador de escritorio.'
          }));
          setText('msAdvancedToggleText', this.tr5({
            'zh-CN': '高级接口设置（自定义 Base URL）',
            'zh-TW': '進階介面設定（自訂 Base URL）',
            'en': 'Advanced Endpoint Settings (Custom Base URL)',
            'ja': '高度なエンドポイント設定（カスタム Base URL）',
            'ko': '고급 엔드포인트 설정 (사용자 지정 Base URL)',
            'fr': 'Paramètres avancés (Base URL personnalisée)',
            'es': 'Configuración avanzada (Base URL personalizada)'
          }));
          setText('offlineBannerText', ayuniTr('offlineBannerText'));
          setText('stageGalleryHeadline', ayuniTr('homeGalleryHeadline'));
          setText('stageFooterLocalNote', ayuniTr('homeFooterLocalNote'));
          const _isOnbNow = !!(AppState && AppState.settings && AppState.settings.onboarded);
          setText('welcomeStartBtn', _isOnbNow ? ayuniTr('welReturnWorkspace') : ayuniTr('welStartWeb'));
          if (typeof this.renderWelcomeDownloads === 'function') this.renderWelcomeDownloads();
          setText('obPrevBtn', t('obPrevBtn'));
          setText('obSkipBtn', t('obSkipBtn'));
          setText('confirmCancelBtn', t('confirmCancelBtn'));
          setText('confirmOkBtn', t('confirmOkBtn'));
          setText('taskDrawerTitle', t('taskDrawerTitle'));
          setText('closeTaskDrawerBtn', t('closeWsBtn'));
          setAttr('taskDrawerBackdrop', 'aria-label', t('taskDrawerTitle'));

          setText('topLockNowLabel', t('lockBtn'));
          setAttr('topLockNowBtn', 'title', t('lockBtnTitle'));
          const lockTitleEl = document.getElementById('lockScreenTitle');
          if (lockTitleEl) {
            lockTitleEl.innerHTML = '<span class="ayuni-wordmark"><span class="ayuni-ayn-green">Ay</span>u<span class="ayuni-ayn-green">n</span>i</span> ' + this.escapeHtml(t('lockScreenLockedSuffix'));
          }
          setText('lockScreenSub', t('lockScreenSub'));
          setAttr('lockUnlockInput', 'placeholder', t('lockUnlockPlaceholder'));
          setText('lockUnlockBtn', t('lockUnlockBtn'));
          setText('lockBadgeText', ayuniTr('lockBadgeText'));
          setText('lockFooterNote', ayuniTr('lockFooterNote'));
          setText('wsVoiceLockedTag', t('voiceLockedTag'));
          setText('wsVoiceLockedNotice', t('voiceLockedNotice'));

          // 同步补充静态 HTML 元素、动态菜单、任务浮窗、上传按钮、工作台面包屑、读写工作室与外观抽屉多语言
          setAttr('mobileProviderTaskBtn', 'title', t('mobileProviderTaskTitle'));
          setAttr('enterSilentTextBtn', 'title', this.tr5({
            'zh-CN': '开始对话',
            'zh-TW': '開始對話',
            'en': 'Start Chat',
            'ja': 'チャットを開始',
            'ko': '대화 시작',
            'fr': 'Démarrer la conversation',
            'es': 'Iniciar conversación'
          }));
          setAttr('textSessionCapsule', 'aria-label', t('textSessionCapsuleAria'));
          setAttr('textSessionInput', 'placeholder', this.getShortComposerPlaceholder());
          setText('composerRwBtnLabel', t('composerRwBtn'));
          setAttr('composerEnterWorkHoldBtn', 'title', t('composerRwTitle'));
          setText('composerShiftEnterHint', t('composerShiftEnterHint'));
          setText('vaultTopicAllOpt', t('vaultTopicAll'));
          setText('bmTagAllOpt', t('bmAllTags'));
          setText('summaryExportPdfBtn', t('summaryExportPdfBtn'));
          setText('confirmTitle', t('confirmDefaultTitle'));
          setText('globalLoadingText', t('loadingArchiveManual'));
          setText('globalLoadingSub', t('loadingArchiveSub'));
          setAttr('taskResultWinImportDocBtn', 'data-tip', t('taskQuoteToDocsBtn'));
          setAttr('taskResultWinImportDocBtn', 'aria-label', t('taskQuoteToDocsBtn'));
          setAttr('pdfReaderModal', 'aria-label', t('pdfReaderAria'));
          setAttr('pdfZoomCluster', 'aria-label', t('pdfZoomAria'));
          setAttr('pdfFsSelectionBubble', 'aria-label', t('pdfFsSelAria'));
          setAttr('pdfFsReplyBubble', 'aria-label', t('pdfFsReplyAria'));
          setAttr('pdfFsTextBar', 'aria-label', t('pdfFsBarAria'));
          setAttr('pdfFsTextInput', 'placeholder', t('pdfFsInputPlaceholder'));
          setAttr('imageLightboxModal', 'aria-label', t('imgLightboxAria'));
          setAttr('taskTabTasksBtn', 'data-tip', t('taskTabTasks'));
          setAttr('taskTabTasksBtn', 'aria-label', t('taskTabTasks'));
          setAttr('taskTabLogBtn', 'data-tip', t('taskTabLog'));
          setAttr('taskTabLogBtn', 'aria-label', t('taskTabLog'));
          setAttr('stageUploadDocBtn', 'title', t('stageUploadDocTitle'));
          setAttr('stageUploadDocBtn', 'aria-label', t('stageUploadDocTitle'));
          if (typeof this.updateWorkspaceHeaderMeta === 'function') {
            this.updateWorkspaceHeaderMeta(AppState.activeWorkspaceTab || 'vault');
          }
          if (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.refreshLanguage === 'function') {
            UnifiedStudio.refreshLanguage();
          }
          if (typeof AynCustomizer !== 'undefined' && AynCustomizer._activeInstance && typeof AynCustomizer._activeInstance.refreshLanguage === 'function') {
            AynCustomizer._activeInstance.refreshLanguage();
          }

          // 重绘动态区域
          syncAyuniFaviconAndSlots();
          this.renderStatusPills();
          this.renderStateUI();
          this.renderVaultTab();
          if (typeof this.renderBookmarksTab === 'function') this.renderBookmarksTab();
          if (this.activeOsSpace === 'memory') this.renderOsMemorySpace();
          if (typeof this.renderServicesTab === 'function') this.renderServicesTab();
          this.renderVoiceAndPersonaTab();
          if (typeof this.renderStageDisplaySettings === 'function') this.renderStageDisplaySettings();
          this.renderProfileCard();
          this.renderModelTab();
          if (typeof TaskBrain !== 'undefined') TaskBrain.renderUI();
          if (DEBUG_MODE) this.renderLogs();
          this.updateIdleArchivePrompt();

          const obModal = document.getElementById('onboardingModal');
          if (obModal && !obModal.classList.contains('hidden')) {
            this.renderOnboardingStep();
          }
        },

        escapeHtml: function (str) {
          return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        },

        isSafeMediaUrl: function (url, kind) {
          const u = String(url || '').trim();
          if (!u) return false;
          if (/^https?:\/\//i.test(u)) return true;
          if (kind === 'image' && /^data:image\/(png|jpeg|jpg|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i.test(u)) {
            return true;
          }
          if (/^blob:/i.test(u)) return true;
          return false;
        },

        detectMediaKindByUrl: function (url) {
          const u = String(url || '').trim();
          if (!u) return '';
          if (/^data:image\//i.test(u)) return 'image';
          const cleanPath = u.split('#')[0].split('?')[0].toLowerCase();
          if (/\.(mp4|webm|mov|m4v|ogv)$/.test(cleanPath)) return 'video';
          if (/\.(mp3|wav|ogg|m4a|aac)$/.test(cleanPath)) return 'audio';
          if (/\.(png|jpe?g|gif|webp|avif|bmp)$/.test(cleanPath)) return 'image';
          return '';
        },

        parseVideoEmbedInfo: function (rawUrl) {
          const u = String(rawUrl || '').trim();
          if (!/^https?:\/\//i.test(u)) return null;
          let parsed = null;
          try {
            parsed = new URL(u);
          } catch (e) {
            return null;
          }
          const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
          const path = parsed.pathname || '';

          // YouTube: watch?v=ID, youtu.be/ID, /embed/ID, /shorts/ID, /live/ID
          if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtu.be') {
            let vid = '';
            if (host === 'youtu.be') {
              vid = path.replace(/^\//, '').split('/')[0] || '';
            } else if (parsed.searchParams && parsed.searchParams.get('v')) {
              vid = parsed.searchParams.get('v') || '';
            } else {
              const m = path.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{6,})/);
              if (m) vid = m[1];
            }
            vid = String(vid || '').replace(/[^A-Za-z0-9_-]/g, '');
            if (vid.length >= 6) {
              const tParam = String(parsed.searchParams.get('t') || parsed.searchParams.get('start') || '').replace(/\D/g, '');
              const embedUrl = 'https://www.youtube-nocookie.com/embed/' + vid + (tParam ? ('?start=' + tParam) : '');
              return {
                platform: 'YouTube',
                embedUrl: embedUrl,
                watchUrl: parsed.href,
                key: 'yt:' + vid
              };
            }
          }

          // Bilibili: /video/BVxxxx 或 av数字（支持 bilibili.com / m.bilibili.com / player.bilibili.com / 子域名）
          if (host === 'bilibili.com' || host === 'm.bilibili.com' || host === 'player.bilibili.com' || host.endsWith('.bilibili.com')) {
            const bvMatch = path.match(/\/video\/(BV[0-9A-Za-z]{4,})/i) || parsed.href.match(/(BV[0-9A-Za-z]{4,})/);
            const avMatch = path.match(/\/video\/av(\d+)/i) || String(parsed.searchParams.get('aid') || '').match(/^(\d+)$/);
            if (bvMatch && bvMatch[1]) {
              const rawBv = bvMatch[1];
              const bvid = 'BV' + rawBv.slice(2);
              return {
                platform: 'Bilibili',
                embedUrl: 'https://player.bilibili.com/player.html?bvid=' + encodeURIComponent(bvid) + '&autoplay=0',
                watchUrl: parsed.href,
                key: 'bili:' + bvid
              };
            }
            if (avMatch && avMatch[1]) {
              const aid = avMatch[1];
              return {
                platform: 'Bilibili',
                embedUrl: 'https://player.bilibili.com/player.html?aid=' + encodeURIComponent(aid) + '&autoplay=0',
                watchUrl: parsed.href,
                key: 'bili:av' + aid
              };
            }
          }

          return null;
        },

        buildMediaCardHtml: function (item) {
          const self = this;
          const kind = item.kind;
          const url = String(item.url || '').trim();
          const alt = String(item.alt || '').trim();
          if (!this.isSafeMediaUrl(url, kind)) return '';
          const safeUrl = this.escapeHtml(url);
          const safeAlt = this.escapeHtml(alt || (kind === 'video' ? ayuniTr('mediaVideo') : (kind === 'audio' ? ayuniTr('mediaAudio') : ayuniTr('mediaImage'))));
          const isExternal = /^https?:\/\//i.test(url);
          const openLinkHtml = isExternal
            ? ('<a class="chat-media-open" href="' + safeUrl + '" target="_blank" rel="noopener noreferrer">' + this.escapeHtml(ayuniTr('mediaOrigLink')) + '</a>')
            : '';

          if (kind === 'embed') {
            const embedUrl = String(item.embedUrl || '').trim();
            const platform = String(item.platform || 'Video').trim();
            if (!/^https?:\/\//i.test(embedUrl)) return '';
            const safeEmbedUrl = self.escapeHtml(embedUrl);
            const safePlatform = self.escapeHtml(platform);
            return (
              '<div class="chat-media-card" data-media-kind="embed" data-media-url="' + safeUrl + '" data-embed-src="' + safeEmbedUrl + '" data-embed-title="' + safeAlt + '">' +
                '<div class="chat-embed-poster" data-embed-activate="1" role="button" tabindex="0" title="' + self.escapeHtml(ayuniTr('mediaClickPlayer')) + '">' +
                  '<span class="chat-embed-platform">' + safePlatform + '</span>' +
                  '<span class="chat-embed-play-btn" aria-hidden="true">' +
                    '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"></polygon></svg>' +
                  '</span>' +
                  '<span class="chat-embed-title">' + safeAlt + '</span>' +
                  '<button type="button" class="persona-bubble-btn" data-embed-activate="1" style="padding:4px 12px;font-size:11.5px;color:var(--text-mint);border-color:var(--accent-border);background:var(--accent-soft);">' + self.escapeHtml(ayuniTr('mediaPlayVideoBtn')) + '</button>' +
                '</div>' +
                '<div class="chat-media-bar">' +
                  '<span class="chat-media-cap">▶ ' + safePlatform + ' · ' + safeAlt + '</span>' +
                  '<span style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0;">' +
                    '<button type="button" class="chat-media-open" data-embed-activate="1" style="font-size:11px;">' + self.escapeHtml(ayuniTr('mediaPlayShort')) + '</button>' +
                    openLinkHtml +
                  '</span>' +
                '</div>' +
              '</div>'
            );
          }
          if (kind === 'video') {
            return (
              '<div class="chat-media-card" data-media-kind="video" data-media-url="' + safeUrl + '">' +
                '<video class="chat-media-video" controls playsinline preload="metadata" src="' + safeUrl + '"></video>' +
                '<div class="chat-media-bar">' +
                  '<span class="chat-media-cap"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:4px;opacity:0.7;" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"/></svg>' + safeAlt + '</span>' +
                  openLinkHtml +
                '</div>' +
              '</div>'
            );
          }
          if (kind === 'audio') {
            return (
              '<div class="chat-media-card" style="padding:6px 10px;" data-media-kind="audio" data-media-url="' + safeUrl + '">' +
                '<audio class="chat-media-audio" controls preload="metadata" src="' + safeUrl + '"></audio>' +
                '<div class="chat-media-bar" style="padding:4px 2px 0;background:transparent;">' +
                  '<span class="chat-media-cap"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:4px;opacity:0.7;" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>' + safeAlt + '</span>' +
                  openLinkHtml +
                '</div>' +
              '</div>'
            );
          }
          return (
            '<div class="chat-media-card" data-media-kind="image" data-media-url="' + safeUrl + '">' +
              '<img class="chat-media-img" referrerpolicy="no-referrer" src="' + safeUrl + '" alt="' + safeAlt + '" loading="lazy" data-bubble-preview-img="' + safeUrl + '" data-bubble-preview-alt="' + safeAlt + '" />' +
              '<div class="chat-media-bar">' +
                '<span class="chat-media-cap">' + safeAlt + '</span>' +
                openLinkHtml +
              '</div>' +
            '</div>'
          );
        },

        extractBubbleMedia: function (rawText) {
          const self = this;
          const mediaItems = [];
          const seenUrls = new Set();
          const MAX_ITEMS = 6;
          const pushItem = function (kind, url, alt) {
            if (mediaItems.length >= MAX_ITEMS) return false;
            const cleanUrl = String(url || '').trim().replace(/[),.;!?]+$/, '');
            if (!cleanUrl) return false;
            if (kind === 'video' || kind === 'embed') {
              const embedInfo = self.parseVideoEmbedInfo(cleanUrl);
              if (embedInfo) {
                if (seenUrls.has(cleanUrl) || seenUrls.has(embedInfo.key)) return false;
                seenUrls.add(cleanUrl);
                seenUrls.add(embedInfo.key);
                mediaItems.push({
                  kind: 'embed',
                  url: cleanUrl,
                  alt: String(alt || '').trim() || (embedInfo.platform + ' 视频'),
                  platform: embedInfo.platform,
                  embedUrl: embedInfo.embedUrl
                });
                return true;
              }
            }
            const normUrl = cleanUrl.replace(/([?&])inline=1(?:&|$)/i, function (_m, sep) { return sep === '?' ? '?' : '&'; }).replace(/[?&]$/, '');
            if (seenUrls.has(cleanUrl) || seenUrls.has(normUrl)) return false;
            if (!self.isSafeMediaUrl(cleanUrl, kind)) return false;
            seenUrls.add(cleanUrl);
            seenUrls.add(normUrl);
            mediaItems.push({ kind: kind, url: cleanUrl, alt: String(alt || '').trim() });
            return true;
          };

          // 保护代码块，不从代码块内部抽取媒体链接
          const codeBlocks = [];
          let working = String(rawText || '').replace(/```[\s\S]*?```|`[^`\n]+`/g, function (blk) {
            const token = '@@AYN_CODE_' + codeBlocks.length + '@@';
            codeBlocks.push(blk);
            return token;
          });

          // 1. 解析显式标记：[image: url] / [img: url] / [video: url] / [vid: url] / [embed: url] / [youtube: url] / [bilibili: url] / [audio: url]
          working = working.replace(/\[(image|img|video|vid|embed|youtube|bilibili|audio)\s*[:：]\s*([^\]\s]+)(?:\s+([^\]]+))?\]/gi, function (m, tag, url, alt) {
            const tLow = String(tag || '').toLowerCase();
            const kind = (tLow === 'video' || tLow === 'vid' || tLow === 'embed' || tLow === 'youtube' || tLow === 'bilibili')
              ? 'video'
              : (tLow === 'audio' ? 'audio' : 'image');
            return pushItem(kind, url, alt) ? '' : m;
          });

          // 2. 解析 Markdown 图片语法 ![alt](url)（兼容图片、视频直链及 YouTube/B站 链接）
          working = working.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, function (m, alt, url) {
            const detected = self.detectMediaKindByUrl(url) || (self.parseVideoEmbedInfo(url) ? 'embed' : 'image');
            return pushItem(detected, url, alt) ? '' : m;
          });

          // 3. 解析 Markdown 链接 [label](url) 中的直接视频/音频/图片直链或 YouTube/B站 链接
          working = working.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi, function (m, label, url) {
            const detected = self.detectMediaKindByUrl(url) || (self.parseVideoEmbedInfo(url) ? 'embed' : '');
            if (!detected) return m;
            pushItem(detected, url, label);
            return m;
          });

          // 4. 解析独立或正文中的裸露图片/视频/音频直链或 YouTube/B站 链接
          working = working.replace(/(^|[\s(（])(https?:\/\/[^\s<>)"'\]]+)/gi, function (m, lead, url) {
            const cleanUrl = String(url || '').replace(/[),.;!?]+$/, '');
            const detected = self.detectMediaKindByUrl(cleanUrl) || (self.parseVideoEmbedInfo(cleanUrl) ? 'embed' : '');
            if (!detected) return m;
            pushItem(detected, cleanUrl, '');
            return m;
          });

          // 还原代码块
          working = working.replace(/@@AYN_CODE_(\d+)@@/g, function (_, idx) {
            return codeBlocks[Number(idx)] || '';
          });

          return { text: working.trim(), mediaItems: mediaItems };
        },

        bindBubbleMediaEvents: function (container) {
          if (!container) return;
          const self = this;
          container.querySelectorAll('img[data-bubble-preview-img], .md-content img').forEach(function (img) {
            if (img.dataset.aynMediaBound === '1') return;
            img.dataset.aynMediaBound = '1';
            img.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const src = img.getAttribute('data-bubble-preview-img') || img.getAttribute('src') || '';
              const alt = img.getAttribute('data-bubble-preview-alt') || img.getAttribute('alt') || '';
              if (!src) return;
              const existing = document.getElementById('aynChatImgLightbox');
              if (existing) existing.remove();
              const lb = document.createElement('div');
              lb.id = 'aynChatImgLightbox';
              lb.className = 'us-img-lightbox';
              lb.innerHTML =
                '<button type="button" class="us-img-lightbox-close" aria-label="Close">&times;</button>' +
                '<div class="us-img-lightbox-stage">' +
                  '<img src="' + self.escapeHtml(src) + '" alt="' + self.escapeHtml(alt) + '" referrerpolicy="no-referrer" />' +
                  (alt ? ('<div class="us-img-lightbox-cap">' + self.escapeHtml(alt) + '</div>') : '') +
                '</div>';
              const closeLb = function () {
                lb.remove();
                document.removeEventListener('keydown', onKey);
              };
              const onKey = function (ke) {
                if (ke.key === 'Escape') closeLb();
              };
              lb.addEventListener('click', closeLb);
              lb.querySelector('.us-img-lightbox-close')?.addEventListener('click', function (ce) {
                ce.stopPropagation();
                closeLb();
              });
              document.addEventListener('keydown', onKey);
              document.body.appendChild(lb);
            });
            img.addEventListener('error', function () {
              const card = img.closest('.chat-media-card');
              const url = (card && card.getAttribute('data-media-url')) || img.getAttribute('src') || '';
              if (card) {
                const safeUrl = self.escapeHtml(url);
                const link = /^https?:\/\//i.test(url)
                  ? ('<a class="chat-media-open" href="' + safeUrl + '" target="_blank" rel="noopener noreferrer">' + self.escapeHtml(ayuniTr('mediaOpenNewWin')) + '</a>')
                  : '';
                card.innerHTML = '<div class="chat-media-fallback"><span>' + self.escapeHtml(ayuniTr('mediaImgLoadErr')) + '</span>' + link + '</div>';
              } else {
                img.style.display = 'none';
              }
            });
          });

          container.querySelectorAll('[data-embed-activate="1"]').forEach(function (triggerEl) {
            if (triggerEl.dataset.aynEmbedBound === '1') return;
            triggerEl.dataset.aynEmbedBound = '1';
            const activateEmbed = function (ev) {
              if (ev) {
                ev.preventDefault();
                ev.stopPropagation();
              }
              const card = triggerEl.closest('.chat-media-card');
              const poster = card ? card.querySelector('.chat-embed-poster') : null;
              const embedSrc = (card && card.getAttribute('data-embed-src')) || '';
              const titleAttr = (card && card.getAttribute('data-embed-title')) || 'Video Player';
              if (!/^https?:\/\//i.test(embedSrc)) return;
              if (!poster) return;
              const wrap = document.createElement('div');
              wrap.className = 'chat-embed-frame-wrap';
              const iframe = document.createElement('iframe');
              iframe.className = 'chat-embed-iframe';
              iframe.src = embedSrc;
              iframe.title = titleAttr;
              iframe.allow = 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
              iframe.allowFullscreen = true;
              iframe.referrerPolicy = 'strict-origin-when-cross-origin';
              iframe.loading = 'lazy';
              wrap.appendChild(iframe);
              poster.replaceWith(wrap);
            };
            triggerEl.addEventListener('click', activateEmbed);
            triggerEl.addEventListener('keydown', function (ev) {
              if (ev.key === 'Enter' || ev.key === ' ') {
                activateEmbed(ev);
              }
            });
          });

          container.querySelectorAll('video.chat-media-video').forEach(function (vid) {
            if (vid.dataset.aynMediaBound === '1') return;
            vid.dataset.aynMediaBound = '1';
            vid.addEventListener('error', function () {
              const card = vid.closest('.chat-media-card');
              const url = (card && card.getAttribute('data-media-url')) || vid.getAttribute('src') || '';
              if (card) {
                const safeUrl = self.escapeHtml(url);
                const link = /^https?:\/\//i.test(url)
                  ? ('<a class="chat-media-open" href="' + safeUrl + '" target="_blank" rel="noopener noreferrer">' + self.escapeHtml(ayuniTr('mediaOpenVideoLink')) + '</a>')
                  : '';
                card.innerHTML = '<div class="chat-media-fallback"><span>' + self.escapeHtml(ayuniTr('mediaVideoLoadErr')) + '</span>' + link + '</div>';
              }
            });
          });
        },

        _mdCodeCopyDelegated: false,

        _ensureMdCodeCopyDelegation: function () {
          if (this._mdCodeCopyDelegated || typeof document === 'undefined') return;
          this._mdCodeCopyDelegated = true;
          document.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('[data-md-copy-code="1"]') : null;
            if (!btn) return;
            ev.preventDefault();
            ev.stopPropagation();
            const wrap = btn.closest('.md-code-block');
            const codeEl = wrap ? (wrap.querySelector('pre code') || wrap.querySelector('pre')) : null;
            const rawCode = codeEl ? String(codeEl.textContent || '') : '';
            if (!rawCode) return;

            const showCopied = function () {
              const orig = btn.getAttribute('data-orig-label') || ayuniTr('codeCopyBtn');
              if (!btn.getAttribute('data-orig-label')) btn.setAttribute('data-orig-label', orig);
              btn.textContent = ayuniTr('codeCopiedBtn');
              btn.classList.add('is-copied');
              clearTimeout(btn._copyResetTimer);
              btn._copyResetTimer = setTimeout(function () {
                btn.textContent = orig;
                btn.classList.remove('is-copied');
              }, 1800);
            };

            const fallbackCopy = function () {
              try {
                const ta = document.createElement('textarea');
                ta.value = rawCode;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                ta.style.pointerEvents = 'none';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
                showCopied();
              } catch (_) {}
            };

            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
              navigator.clipboard.writeText(rawCode).then(showCopied).catch(fallbackCopy);
            } else {
              fallbackCopy();
            }
          });
        },

        enhanceMarkdownCodeBlocks: function (htmlStr) {
          this._ensureMdCodeCopyDelegation();
          const s = String(htmlStr || '');
          if (s.indexOf('<pre') < 0) return s;
          const copyLabel = ayuniTr('codeCopyBtn');
          const self = this;
          return s.replace(/<pre\b[^>]*>\s*<code(?:\s+class="([^"]*)")?[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, function (match, cls, inner) {
            let lang = '';
            if (cls) {
              const lm = String(cls).match(/language-([a-z0-9_+#.-]+)/i);
              if (lm && lm[1]) lang = lm[1];
            }
            const langLabel = lang ? self.escapeHtml(lang) : 'code';
            return '<div class="md-code-block">' +
              '<div class="md-code-head" contenteditable="false">' +
                '<span class="md-code-lang">' + langLabel + '</span>' +
                '<button type="button" class="md-code-copy-btn" data-md-copy-code="1" data-orig-label="' + copyLabel + '">' + copyLabel + '</button>' +
              '</div>' +
              match +
            '</div>';
          });
        },

        renderMarkdown: function (raw) {
          const cleanedRaw = String(raw == null ? '' : raw).replace(/\bspan_\d+\b/gi, '');
          if (!cleanedRaw.trim()) return '';
          const extracted = this.extractBubbleMedia(cleanedRaw);
          const text = extracted.text;
          const mediaHtml = extracted.mediaItems.length
            ? ('<div class="chat-media-grid">' + extracted.mediaItems.map(this.buildMediaCardHtml.bind(this)).filter(Boolean).join('') + '</div>')
            : '';

          let bodyHtml = '';
          if (text) {
            if (!window.marked || typeof window.marked.parse !== 'function') {
              bodyHtml = '<span style="white-space:pre-wrap;">' + this.escapeHtml(text) + '</span>';
            } else {
              try {
                let html = window.marked.parse(text, { gfm: true, breaks: true });
                if (window.DOMPurify && typeof window.DOMPurify.sanitize === 'function') {
                  html = window.DOMPurify.sanitize(html, {
                    USE_PROFILES: { html: true },
                    ADD_TAGS: ['video', 'audio', 'source'],
                    ADD_ATTR: ['controls', 'playsinline', 'preload', 'loading', 'target', 'rel']
                  });
                } else {
                  const dp = new DOMParser();
                  const doc = dp.parseFromString(html, 'text/html');
                  doc.querySelectorAll('script, iframe, object, embed, style').forEach(function (el) { el.remove(); });
                  doc.querySelectorAll('*').forEach(function (el) {
                    Array.from(el.attributes || []).forEach(function (attr) {
                      if (/^on/i.test(attr.name) || (/^(href|src)$/i.test(attr.name) && /^\s*javascript:/i.test(attr.value))) {
                        el.removeAttribute(attr.name);
                      }
                    });
                  });
                  html = doc.body ? doc.body.innerHTML : html;
                }
                bodyHtml = html
                  .replace(/<a\s+/gi, '<a target="_blank" rel="noopener noreferrer" ')
                  .replace(/<img\s+(?![^>]*\breferrerpolicy\s*=)/gi, '<img referrerpolicy="no-referrer" loading="lazy" ');
                bodyHtml = this.enhanceMarkdownCodeBlocks(bodyHtml);
              } catch (e) {
                bodyHtml = '<span style="white-space:pre-wrap;">' + this.escapeHtml(text) + '</span>';
              }
            }
          }
          return bodyHtml + mediaHtml;
        },

        showLoading: function (title, sub) {
          const el = document.getElementById('globalLoadingOverlay');
          const titleEl = document.getElementById('globalLoadingText');
          const subEl = document.getElementById('globalLoadingSub');
          if (titleEl && title !== undefined) titleEl.textContent = title;
          if (subEl && sub !== undefined) subEl.textContent = sub;
          if (el) {
            el.style.zIndex = '2147483642';
            el.classList.remove('hidden');
          }
        },

        hideLoading: function () {
          const el = document.getElementById('globalLoadingOverlay');
          if (el) el.classList.add('hidden');
        },

        toast: function (message, type) {
          const stack = document.getElementById('toastStack');
          if (!stack) return;
          while (stack.children.length >= 3) {
            stack.removeChild(stack.firstChild);
          }
          const el = document.createElement('div');
          el.className = 'toast-item is-' + (type || 'info');
          el.textContent = message;
          stack.appendChild(el);
          setTimeout(function () {
            if (!el.parentNode) return;
            el.style.opacity = '0';
            el.style.transition = 'opacity 0.2s ease';
            setTimeout(function () { if (el.parentNode) el.remove(); }, 220);
          }, 3200);
        },

        confirm: function (title, message) {
          return new Promise(function (resolve) {
            AppState.confirmResolver = resolve;
            document.getElementById('confirmTitle').textContent = title || t('confirmDefaultTitle');
            document.getElementById('confirmMessage').textContent = message;
            const _cmEl = document.getElementById('confirmModal'); if (_cmEl) { _cmEl.style.zIndex = '2147483640'; _cmEl.classList.remove('hidden'); }
          });
        },

        closeConfirm: function (result) {
          document.getElementById('confirmModal').classList.add('hidden');
          if (AppState.confirmResolver) {
            const fn = AppState.confirmResolver;
            AppState.confirmResolver = null;
            fn(result);
          }
        },

        loadVoices: function () {
          AppState.voices = tts.listVoices();
          const wsSelect = document.getElementById('wsVoiceSelect');
          if (wsSelect) this.populateVoiceSelect(wsSelect);
          const obSelect = document.getElementById('obVoiceSelect');
          if (obSelect) this.populateVoiceSelect(obSelect);
        },

        populateVoiceSelect: function (selectEl) {
          const langCode = getLangCode();
          const sorted = AppState.voices.slice().sort(function (a, b) {
            const diff = tts.scoreVoice(b, langCode) - tts.scoreVoice(a, langCode);
            if (diff !== 0) return diff;
            return String(a.name || '').localeCompare(String(b.name || ''));
          });
          const options = ['<option value="">' + this.escapeHtml(t('voiceDefaultOption')) + '</option>'];
          for (let i = 0; i < sorted.length; i++) {
            const v = sorted[i];
            const isMaleHit = tts.scoreVoice(v, langCode) >= 395;
            const badge = isMaleHit ? ayuniTr('voiceMaleRec') : '';
            options.push('<option value="' + this.escapeHtml(v.name) + '">' + this.escapeHtml(v.name + badge) + ' (' + this.escapeHtml(v.lang) + ')</option>');
          }
          selectEl.innerHTML = options.join('');
          const savedName = AppState.settings.voiceName || '';
          const existsInLocal = savedName && sorted.some(function (v) { return v.name === savedName; });
          if (existsInLocal) {
            selectEl.value = savedName;
          } else if (sorted.length > 0) {
            // 未手动指定时，默认选中跨系统打分最高的本机音色（优先中文男声 + 中英混读）
            const best = sorted[0];
            selectEl.value = best.name;
            if (!AppState.settings.voiceName) {
              AppState.settings = Store.saveSettings({ voiceName: best.name });
            }
          } else {
            selectEl.value = '';
          }
        },

        // 已移除语音转文字显示（保留空实现，避免旧调用报错）
        renderInterim: function () {},

        // 个性管理器的页面文字：以对话气泡显示在光球右上角（仅未倾听时使用；倾听时用语音）
        _personaBubbleRO: null,
        _personaBubbleResizeBound: false,

        // 严格按未缩放布局高度将主舞台气泡锚定在顶栏下方安全区（彻底防止长文本、动画过冲、图片异步加载或缩放导致被顶栏遮挡）
        positionPersonaBubble: function (el) {
          const bubble = el || document.getElementById('personaBubble');
          if (!bubble) return;
          try {
            const isTextReply = bubble.classList.contains('is-text-reply');
            const hdr = document.querySelector('.top-bar, header');
            const hdrBottom = hdr ? Math.ceil(hdr.getBoundingClientRect().bottom) : 60;
            const safeTop = hdrBottom + 14;
            const footerEl = document.getElementById('complianceFooterBar');
            const footerRect = (footerEl && footerEl.offsetHeight > 0) ? footerEl.getBoundingClientRect() : null;
            const bottomLimit = (footerRect && footerRect.top > safeTop + 160 && footerRect.top < window.innerHeight)
              ? Math.floor(footerRect.top) - 12
              : (window.innerHeight - 16);
            const safeBottom = Math.max(safeTop + 140, bottomLimit);
            const availH = Math.max(140, safeBottom - safeTop);

            // 动态限定最大高度，让内部 .persona-bubble-body 在安全可视区内自然滚动
            const capH = isTextReply ? Math.min(availH, 520) : Math.min(availH, 300);
            bubble.style.setProperty('--bubble-max-h', Math.floor(capH) + 'px');

            // 窄屏/小视口：自动切换为水平居中定宽浮层，避免右侧空间不足导致气泡被挤成超长细条顶出顶栏
            const parentEl = bubble.offsetParent || bubble.parentElement;
            const parentRect = parentEl ? parentEl.getBoundingClientRect() : null;
            const rightAvail = parentRect ? (window.innerWidth - parentRect.right - 28) : 0;
            const useFixedNarrow = (isTextReply && (window.innerWidth <= 760 || rightAvail < 250))
              || (!isTextReply && window.innerWidth <= 640);

            bubble.classList.toggle('is-fixed-narrow', !!useFixedNarrow);
            bubble.classList.add('is-pinned-pos');

            // 读取未受 scale() 动画影响的真实布局高度 offsetHeight
            const bubbleH = Math.min(bubble.offsetHeight || 0, capH);
            if (bubbleH <= 0) return;

            if (useFixedNarrow) {
              const capsule = document.querySelector('.text-session-capsule');
              const capRect = (capsule && capsule.offsetHeight > 0) ? capsule.getBoundingClientRect() : null;
              const narrowBottom = (capRect && capRect.top > safeTop + 120)
                ? Math.min(safeBottom, Math.floor(capRect.top) - 12)
                : safeBottom;
              const narrowAvail = Math.max(120, narrowBottom - safeTop);
              const narrowCap = Math.min(narrowAvail, capH);
              bubble.style.setProperty('--bubble-max-h', Math.floor(narrowCap) + 'px');
              const finalH = Math.min(bubble.offsetHeight || bubbleH, narrowCap);
              let topPx = safeTop;
              if (parentRect) {
                const ideal = Math.round(parentRect.top - finalH - 12);
                topPx = Math.max(safeTop, Math.min(ideal, narrowBottom - finalH));
              }
              bubble.style.bottom = 'auto';
              bubble.style.top = Math.round(topPx) + 'px';
              return;
            }

            if (!parentRect) return;
            const orbCenterY = parentRect.top + parentRect.height / 2;
            const idealTop = isTextReply
              ? (orbCenterY - bubbleH / 2)
              : (parentRect.top + parentRect.height * 0.26 - bubbleH);

            let targetTop = idealTop;
            if (targetTop + bubbleH > safeBottom) targetTop = safeBottom - bubbleH;
            if (targetTop < safeTop) targetTop = safeTop;

            bubble.style.bottom = 'auto';
            bubble.style.top = Math.round(targetTop - parentRect.top) + 'px';

            if (isTextReply) {
              const tailY = Math.max(22, Math.min(bubbleH - 22, Math.round(orbCenterY - targetTop)));
              bubble.style.setProperty('--bubble-tail-top', tailY + 'px');
            }
          } catch (_) {}
        },

        _ensurePersonaBubbleWatchers: function (el) {
          const self = this;
          if (!this._personaBubbleResizeBound && typeof window !== 'undefined') {
            this._personaBubbleResizeBound = true;
            window.addEventListener('resize', function () {
              const b = document.getElementById('personaBubble');
              if (b && b.classList.contains('show')) self.positionPersonaBubble(b);
            });
          }
          if (!this._personaBubbleRO && typeof ResizeObserver !== 'undefined' && el) {
            this._personaBubbleRO = new ResizeObserver(function () {
              if (el.classList.contains('show')) {
                self.positionPersonaBubble(el);
              }
            });
            try { this._personaBubbleRO.observe(el); } catch (_) {}
          }
        },

        showPersonaTyping: function () {
          if (this._stageStreaming && this._stageStreaming.active) return;
          if (document.body && document.body.classList.contains('has-stage-dialogue')) return;
          const el = document.getElementById('personaBubble');
          if (!el) return;
          const self = this;
          clearTimeout(this._captionTimer);
          clearTimeout(this._bubbleDissolveTimer);
          this._ensurePersonaBubbleWatchers(el);
          el.classList.remove('is-text-reply', 'is-fixed-narrow');
          el.classList.add('is-typing');
          el.style.top = '';
          el.style.bottom = '';
          el.style.maxWidth = '';
          el.style.whiteSpace = '';
          el.onclick = null;
          el.innerHTML =
            '<div class="persona-bubble-body" aria-label="Thinking">' +
              '<span class="ios-typing-dots" aria-hidden="true"><span></span><span></span><span></span></span>' +
            '</div>';
          this.positionPersonaBubble(el);
          el.classList.add('show');
          requestAnimationFrame(function () { self.positionPersonaBubble(el); });
        },

        clearPersonaTypingIfStillTyping: function () {
          const el = document.getElementById('personaBubble');
          if (!el || !el.classList.contains('is-typing')) return;
          el.classList.remove('show', 'is-typing');
        },

        setPersonaCaption: function (text, ttlMs, opts) {
          const el = document.getElementById('personaBubble');
          if (!el) return;
          const self = this;
          clearTimeout(this._captionTimer);
          clearTimeout(this._bubbleDissolveTimer);
          el.classList.remove('is-typing', 'is-has-block');
          const clean = String(text || '').trim();
          if (!clean) {
            el.classList.remove('show');
            el.onclick = null;
            this._bubbleDissolveTimer = setTimeout(function () {
              if (!el.classList.contains('show')) {
                el.classList.remove('is-text-reply', 'is-typing', 'is-pinned-pos', 'is-fixed-narrow', 'is-has-block');
                el.style.top = '';
                el.style.bottom = '';
              }
            }, 580);
            return;
          }

          if (document.body && document.body.classList.contains('has-stage-dialogue')) {
            el.classList.remove('show');
            return;
          }
          this._ensurePersonaBubbleWatchers(el);
          const hasInlineMedia = !!(this.extractBubbleMedia && this.extractBubbleMedia(clean).mediaItems.length);
          const isTextReply = !!((opts && opts.textReply) || hasInlineMedia);
          if (isTextReply) {
            el.classList.add('is-text-reply');
            el.style.top = '';
            el.style.bottom = '';
            el.style.maxWidth = '';
            el.style.whiteSpace = '';
            el.onclick = null;
            const closeTip = this.escapeHtml(t('pdfReplyBubbleClose'));
            el.innerHTML =
              '<div class="persona-bubble-head">' +
                '<span class="persona-bubble-title"><span class="dot dot-mint"></span><span>Ayuni</span></span>' +
                '<span class="persona-bubble-actions">' +
                  '<button type="button" class="icon-action-btn" data-bubble-action="close" style="min-width:24px;height:24px;padding:0;" title="' + closeTip + '" aria-label="' + closeTip + '">' +
                    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
                  '</button>' +
                '</span>' +
              '</div>' +
              '<div class="persona-bubble-body md-content selectable"></div>';
            const bodyEl = el.querySelector('.persona-bubble-body');
            if (bodyEl) {
              bodyEl.innerHTML = (opts && opts.rawHtml) ? clean : ((typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(clean) : clean);
              if (typeof UI !== 'undefined' && UI.bindBubbleMediaEvents) UI.bindBubbleMediaEvents(bodyEl);
              bodyEl.scrollTop = 0;
              // 异步图片加载完成后重新校准高度与顶边边界
              bodyEl.querySelectorAll('img').forEach(function (img) {
                img.addEventListener('load', function () { self.positionPersonaBubble(el); }, { once: true });
              });
            }
            const closeBtn = el.querySelector('[data-bubble-action="close"]');
            if (closeBtn) {
              closeBtn.addEventListener('click', function (ev) {
                ev.stopPropagation();
                el.classList.remove('show');
                clearTimeout(UI._bubbleDissolveTimer);
                UI._bubbleDissolveTimer = setTimeout(function () {
                  if (!el.classList.contains('show')) {
                    el.classList.remove('is-text-reply', 'is-pinned-pos', 'is-fixed-narrow');
                    el.style.top = '';
                    el.style.bottom = '';
                  }
                }, 580);
              });
            }
            if (!el.dataset.aynMediaDelegateBound) {
              el.dataset.aynMediaDelegateBound = '1';
              el.addEventListener('click', function (ev) {
                const actTrigger = ev.target && ev.target.closest ? ev.target.closest('[data-embed-activate="1"]') : null;
                if (actTrigger) {
                  ev.preventDefault();
                  ev.stopPropagation();
                  const card = actTrigger.closest('.chat-media-card');
                  const poster = card ? card.querySelector('.chat-embed-poster') : null;
                  const embedSrc = (card && card.getAttribute('data-embed-src')) || '';
                  const titleAttr = (card && card.getAttribute('data-embed-title')) || 'Video Player';
                  if (poster && /^https?:\/\//i.test(embedSrc)) {
                    const wrap = document.createElement('div');
                    wrap.className = 'chat-embed-frame-wrap';
                    const iframe = document.createElement('iframe');
                    iframe.className = 'chat-embed-iframe';
                    iframe.src = embedSrc;
                    iframe.title = titleAttr;
                    iframe.allow = 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
                    iframe.allowFullscreen = true;
                    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
                    iframe.loading = 'lazy';
                    wrap.appendChild(iframe);
                    poster.replaceWith(wrap);
                  }
                }
              });
            }
            // 先同步定位再显示，避免首帧闪到顶栏下方后才跳回
            this.positionPersonaBubble(el);
            el.classList.add('show');
            requestAnimationFrame(function () { self.positionPersonaBubble(el); });
            // 文字模式回复常驻显示，不设自动隐藏，确保长文能完整阅读完
            return;
          }

          el.classList.remove('is-text-reply', 'is-fixed-narrow');
          el.style.top = '';
          el.style.bottom = '';
          el.textContent = clean;
          el.style.maxWidth = clean.length > 36 ? 'min(320px, calc(50vw - 12px))' : '';
          el.style.whiteSpace = clean.length > 36 ? 'pre-line' : '';
          el.onclick = function () {
            el.classList.remove('show');
            const hasRealDialog = (typeof Conversation !== 'undefined' && Conversation.hasUserConversation)
              ? Conversation.hasUserConversation(AppState.turns)
              : (AppState.turns && AppState.turns.length >= 2);
            if (hasRealDialog && typeof UI !== 'undefined' && UI.openSessionSummaryModal) {
              UI.openSessionSummaryModal();
            }
          };
          this.positionPersonaBubble(el);
          el.classList.add('show');
          requestAnimationFrame(function () { self.positionPersonaBubble(el); });
          const ttl = ttlMs || Math.max(9000, clean.length * 260);
          this._captionTimer = setTimeout(function () { el.classList.remove('show'); }, ttl);
        },

        setSubHint: function (text) {
          const el = document.getElementById('subHint');
          if (el) el.textContent = text;
        },

        renderStatusPills: function () {
          const online = navigator.onLine !== false;
          document.getElementById('netDot').className = 'dot ' + (online ? 'dot-mint' : 'dot-rose');
          document.getElementById('netText').textContent = online ? t('netOnline') : t('netOffline');

          const active = Store.getActiveProviderConfig();
          const pDot = document.getElementById('providerDot');
          const hasKey = !!((active.meta && active.meta.noKeyRequired) || (active.config.apiKey && active.config.apiKey.trim()));

          if (!hasKey) {
            pDot.className = 'dot dot-amber';
          } else if (AppState.providerStatus === 'ok') {
            pDot.className = 'dot dot-mint';
          } else if (AppState.providerStatus === 'checking') {
            pDot.className = 'dot dot-sky pulse-dot';
          } else if (AppState.providerStatus === 'error') {
            pDot.className = 'dot dot-rose';
          } else {
            pDot.className = 'dot dot-mint';
          }
          const mDot = document.getElementById('mobileProviderDot');
          if (mDot && pDot) mDot.className = pDot.className;
          if (typeof TaskBrain !== 'undefined') {
            TaskBrain.renderUI();
          }
          if (typeof this.syncStageModelQuickBtn === 'function') {
            this.syncStageModelQuickBtn();
          }

          const _topPersonaTagEl = document.getElementById('topPersonaTag');
          if (_topPersonaTagEl) _topPersonaTagEl.textContent = getPersonaMeta().label;
        },


        isVoiceFeatureEnabled: function () {
          if (typeof AyuniVoiceConfig !== 'undefined' && typeof AyuniVoiceConfig.isEnabled === 'function') {
            return AyuniVoiceConfig.isEnabled();
          }
          if (typeof window !== 'undefined' && window.AYN_VOICE_CONFIG) {
            return window.AYN_VOICE_CONFIG.enabled === true;
          }
          return true;
        },

        enterVoiceSessionMode: function () {
          if (!this.isVoiceFeatureEnabled()) {
            const b = (typeof this.getLangBucket5 === 'function') ? this.getLangBucket5() : 'en';
            const msgMap = {
              'zh-CN': '语音功能当前已通过配置禁用',
              'zh-TW': '語音功能目前已透過設定停用',
              'en': 'Voice chat is currently disabled by configuration',
              'ja': '音声チャットは現在設定により無効になっています',
              'ko': '음성 대화 기능은 현재 설정으로 비활성화되어 있습니다',
              'fr': 'Le chat vocal est actuellement désactivé par configuration',
              'es': 'El chat de voz está desactivado actualmente por configuración'
            };
            if (typeof this.toast === 'function') this.toast(msgMap[b] || msgMap['en'], 'info');
            return false;
          }
          if (!Store.hasActiveApiKey()) {
            this.toast(t('toastNeedKeyListen'), 'warn');
            this.openWorkspace('model');
            return false;
          }
          if (AppState.sessionInputMode === 'text') {
            this.toast(ayuniTr('toastLockedTextMode'), 'warn');
            return false;
          }
          AppState.sessionInputMode = 'voice';
          AppState.textMode = false;
          // Enter-mode sound effect disabled per user preference
          if (typeof orb !== 'undefined' && orb) {
            orb.setMuted(false);
            orb.setState('listening');
            orb.burstFlash = 0.65;
          }
          if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) {
            pdfReaderOrb.setMuted(false);
            pdfReaderOrb.setState('listening');
          }
          if (!AppState.settings.alwaysListen && typeof Conversation !== 'undefined' && typeof Conversation.applyAlwaysListen === 'function') {
            AppState.settings = Store.saveSettings({ alwaysListen: true });
            Conversation.applyAlwaysListen(true, false);
          } else {
            this.renderStateUI();
          }
          return true;
        },

        enterTextSessionMode: function () {
          if (!Store.hasActiveApiKey()) {
            this.toast(t('toastNeedKeyListen'), 'warn');
            this.openWorkspace('model');
            return false;
          }
          if (AppState.sessionInputMode === 'voice') {
            this.toast(ayuniTr('toastLockedVoiceMode'), 'warn');
            return false;
          }
          AppState.sessionInputMode = 'text';
          AppState.textMode = true;
          // Enter-mode sound effect disabled per user preference
          if (typeof orb !== 'undefined' && orb) {
            orb.setMuted(false);
            orb.setState('idle');
            orb.burstFlash = 0.65;
          }
          if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) {
            pdfReaderOrb.setMuted(false);
            pdfReaderOrb.setState('idle');
          }
          try { if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel(); } catch (e) {}
          if (AppState.settings.alwaysListen && typeof Conversation !== 'undefined' && typeof Conversation.applyAlwaysListen === 'function') {
            AppState.settings = Store.saveSettings({ alwaysListen: false });
            Conversation.applyAlwaysListen(false, false);
          }
          this.renderStateUI();
          const inp = document.getElementById('textSessionInput');
          if (inp) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 30);
          return true;
        },

        resetSessionModeLock: function () {
          AppState.sessionInputMode = '';
          AppState.textMode = false;
          const inp = document.getElementById('textSessionInput');
          if (inp) inp.value = '';
          this.renderStateUI();
        },

        setWorkMode: function (enabled, opts) {
          const next = !!enabled;
          const endFlow = !!(opts && opts.endConversationFlow);
          if (next && !Store.hasActiveApiKey()) {
            UI.toast(t('workModeNeedKeyToast'), 'warn');
            UI.openWorkspace('model');
            return false;
          }
          if (endFlow && typeof Conversation !== 'undefined' && typeof Conversation.completeEndSessionFlow === 'function') {
            Conversation.completeEndSessionFlow({ silent: true, keepListening: next });
          }
          AppState.workMode = next;
          if (next) {
            if (typeof Conversation !== 'undefined' && Conversation.resetInterimEval) {
              Conversation.resetInterimEval(true);
            }
            AppState.deferredUserText = '';
            if (typeof orb !== 'undefined' && orb) orb.burstFlash = 0.55;
            const isTextModeNow = !!(AppState.textMode || AppState.sessionInputMode === 'text');
            if (!isTextModeNow && !AppState.settings.alwaysListen && typeof Conversation !== 'undefined' && typeof Conversation.applyAlwaysListen === 'function') {
              AppState.settings = Store.saveSettings({ alwaysListen: true });
              Conversation.applyAlwaysListen(true, false);
            }
            const enterMsg = endFlow
              ? ayuniTr('workModeEnteredEndFlow')
              : t('workModeEnteredToast');
            UI.setPersonaCaption(enterMsg, 8000);
            // toast suppressed for cleaner UX
            Logger.info('work', '已进入工作模式', { endConversationFlow: endFlow });
          } else {
            if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen()) {
              WorkModePdfReader.exitPromptForWorkReview = false;
              WorkModePdfReader.close();
            }
            const exitMsg = endFlow
              ? ayuniTr('workModeExitedEndFlow')
              : t('workModeExitedToast');
            // toast suppressed for cleaner UX
            Logger.info('work', '已退出工作模式', { endConversationFlow: endFlow });
            const hasDialog = (typeof Conversation !== 'undefined' && Conversation.hasUserConversation)
              ? Conversation.hasUserConversation(AppState.turns)
              : (Array.isArray(AppState.turns) && AppState.turns.length >= 2);
            if (hasDialog) {
              this.renderWorkModeUI();
              this.renderStateUI();
              this.updateChatHistoryBadge();
              this.openSessionSummaryModal(false, { allowExportPdf: true });
              return true;
            }
          }
          this.renderWorkModeUI();
          this.renderStateUI();
          this.updateChatHistoryBadge();
          return true;
        },

        activeOsSpace: 'assistant',
        osMemSubTab: 'timeline',
        osMemCat: 'all',
        osBmTag: 'all',
        osTaskSubTab: 'tasks',

        syncOsNavActive: function (space) {
          const target = space || 'assistant';
          this.activeOsSpace = target;
          document.querySelectorAll('.os-nav-pill [data-os-nav]').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.getAttribute('data-os-nav') === target);
          });
        },

        switchOsSpace: function (space) {
          const target = space || 'assistant';
          const stageMain = document.querySelector('main.main-stage');
          const memSec = document.getElementById('space-memory');
          const taskSec = document.getElementById('space-tasks');
          const footerBar = document.getElementById('complianceFooterBar');
          const taskPop = document.getElementById('taskDrawerBackdrop');
          if (taskPop) taskPop.classList.add('hidden');
          if (typeof this.closeWorkspace === 'function') {
            const wsModal = document.getElementById('workspaceModal');
            if (wsModal && !wsModal.classList.contains('hidden')) wsModal.classList.add('hidden');
          }
          if (target !== 'reader' && typeof UnifiedStudio !== 'undefined' && UnifiedStudio.isOpen && UnifiedStudio.isOpen()) {
            UnifiedStudio.close();
          }

          const isSocialSpace = (target === 'messages' || target === 'public');
          if (typeof AyuniSocialUI !== 'undefined' && AyuniSocialUI) {
            if (isSocialSpace && typeof AyuniSocialUI.openSpace === 'function') {
              AyuniSocialUI.openSpace(target);
            } else if (!isSocialSpace && typeof AyuniSocialUI.closeSocialSpaces === 'function') {
              AyuniSocialUI.closeSocialSpaces();
            }
          }

          if (stageMain) stageMain.classList.toggle('hidden', target !== 'assistant');
          if (memSec) memSec.classList.toggle('hidden', target !== 'memory');
          if (taskSec) taskSec.classList.toggle('hidden', target !== 'tasks');
          if (footerBar) footerBar.classList.toggle('hidden', target === 'reader' || isSocialSpace);

          this._workspaceReturnSpace = '';
          this.syncOsNavActive(target);

          if (target === 'reader') {
            if (typeof UnifiedStudio !== 'undefined' && UnifiedStudio.open) {
              UnifiedStudio.open('read');
            }
          } else if (target === 'memory') {
            this.renderOsMemorySpace();
          } else if (target === 'tasks') {
            if (typeof TaskBrain !== 'undefined' && TaskBrain.state) {
              TaskBrain.state.unreadCount = 0;
              TaskBrain.persist();
              TaskBrain.renderUI();
            }
            this.renderOsTasksSpace();
          }
        },

        renderOsMemorySpace: function () {
          const self = this;
          const esc = this.escapeHtml.bind(this);
          const L = {
            'zh-CN': { all: '全部', empty: '暂无匹配的记忆记录。完成对话归档或保存任务报告后将自动沉淀在此时间轴。', defPt: '已归档至本机记忆库', showRaw: '展开原始对话记录', unit: ' 条', readWin: '独立窗口阅读', expMd: '导出 MD', kp: '核心要点', tr: '对话记录', mem: '记忆卡片' },
            'zh-TW': { all: '全部', empty: '暫無符合的記憶記錄。完成對話歸檔或儲存任務報告後將自動沉澱在此時間軸。', defPt: '已歸檔至本機記憶庫', showRaw: '展開原始對話記錄', unit: ' 條', readWin: '獨立視窗閱讀', expMd: '匯出 MD', kp: '核心要點', tr: '對話記錄', mem: '記憶卡片' },
            'en':    { all: 'All', empty: 'No memories yet. Archive a conversation or save a task report to see it here.', defPt: 'Archived to local memory', showRaw: 'Show original transcript', unit: '', readWin: 'Open in Window', expMd: 'Export MD', kp: 'Key Points', tr: 'Transcript', mem: 'Memory' },
            'ja':    { all: 'すべて', empty: '一致するメモリがありません。会話をアーカイブするかタスクレポートを保存するとここに表示されます。', defPt: 'ローカルメモリに保存済み', showRaw: '元の会話履歴を表示', unit: ' 件', readWin: '別ウィンドウで読む', expMd: 'MD を出力', kp: '要点', tr: '会話履歴', mem: 'メモリカード' },
            'ko':    { all: '전체', empty: '일치하는 메모리가 없습니다. 대화를 보관하거나 작업 리포트를 저장하면 이곳에 표시됩니다.', defPt: '로컬 메모리에 보관됨', showRaw: '원본 대화 기록 보기', unit: '건', readWin: '독립 창에서 읽기', expMd: 'MD 내보내기', kp: '핵심 요약', tr: '대화 기록', mem: '메모리 카드' },
            'fr':    { all: 'Tout', empty: 'Aucune mémoire correspondante. Archivez une conversation ou enregistrez un rapport pour le voir ici.', defPt: 'Archivé dans la mémoire locale', showRaw: 'Afficher la transcription originale', unit: '', readWin: 'Ouvrir dans une fenêtre', expMd: 'Exporter MD', kp: 'Points clés', tr: 'Transcription', mem: 'Mémoire' },
            'es':    { all: 'Todo', empty: 'Aún no hay memorias. Archiva una conversación o guarda un informe de tarea para verlo aquí.', defPt: 'Archivado en memoria local', showRaw: 'Ver transcripción original', unit: '', readWin: 'Abrir en ventana', expMd: 'Exportar MD', kp: 'Puntos clave', tr: 'Transcripción', mem: 'Memoria' }
          }[this.getLangBucket5()] || { all: 'All', empty: 'No memories yet.', defPt: 'Archived to local memory', showRaw: 'Show original transcript', unit: '', readWin: 'Open in Window', expMd: 'Export MD', kp: 'Key Points', tr: 'Transcript', mem: 'Memory' };
          const sub = this.osMemSubTab || 'timeline';
          document.querySelectorAll('[data-os-mem-sub]').forEach(function (b) {
            b.classList.toggle('is-active', b.getAttribute('data-os-mem-sub') === sub);
          });
          const tlView = document.getElementById('osMemTimelineView');
          const bmView = document.getElementById('osMemBookmarksView');
          const docsView = document.getElementById('osMemDocsView');
          if (tlView) tlView.classList.toggle('hidden', sub !== 'timeline');
          if (bmView) bmView.classList.toggle('hidden', sub !== 'bookmarks');
          if (docsView) docsView.classList.toggle('hidden', sub !== 'docs');

          const bms = (typeof BookmarkStore !== 'undefined' && BookmarkStore.getAll) ? BookmarkStore.getAll() : [];
          const bmCnt = document.getElementById('osMemBmCount');
          if (bmCnt) bmCnt.textContent = String(bms.length);

          const archDocs = (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.getAll) ? ArchivedDocStore.getAll() : [];
          const docsCnt = document.getElementById('osMemDocsCount');
          if (docsCnt) docsCnt.textContent = String(archDocs.length);

          if (sub === 'bookmarks') {
            this.renderOsBookmarksSpace();
            return;
          }
          if (sub === 'docs') {
            this.renderOsArchivedDocsSpace();
            return;
          }

          const mems = Array.isArray(AppState.memories) ? AppState.memories : [];
          const topics = [];
          mems.forEach(function (m) {
            const tp = String((m && m.topic) || '').trim();
            if (tp && topics.indexOf(tp) === -1) topics.push(tp);
          });
          const chipsEl = document.getElementById('osMemTopicChips');
          if (chipsEl) {
            const allLabel = L.all;
            const chipItems = [{ id: 'all', label: allLabel }].concat(topics.slice(0, 8).map(function (tp) { return { id: tp, label: tp }; }));
            chipsEl.innerHTML = chipItems.map(function (c) {
              return '<button type="button" class="os-chip' + (self.osMemCat === c.id ? ' is-active' : '') + '" data-os-mem-cat="' + esc(c.id) + '">' + esc(c.label) + '</button>';
            }).join('');
            chipsEl.querySelectorAll('[data-os-mem-cat]').forEach(function (btn) {
              btn.addEventListener('click', function () {
                self.osMemCat = btn.getAttribute('data-os-mem-cat') || 'all';
                self.renderOsMemorySpace();
              });
            });
          }

          const qEl = document.getElementById('osMemSearchInput');
          const q = qEl ? String(qEl.value || '').trim().toLowerCase() : '';
          const filtered = mems.filter(function (m) {
            if (!m) return false;
            if (self.osMemCat !== 'all' && String(m.topic || '') !== self.osMemCat) return false;
            if (!q) return true;
            const hay = [m.title, m.topic].concat(Array.isArray(m.points) ? m.points : []).join(' ').toLowerCase();
            return hay.indexOf(q) !== -1;
          });

          const listEl = document.getElementById('osMemTimelineList');
          if (!listEl) return;
          if (!filtered.length) {
            listEl.innerHTML = '<div class="os-empty-state">' + esc(L.empty) + '</div>';
            return;
          }

          const loc = getLangConfig().locale;
          listEl.innerHTML = filtered.map(function (m) {
            const dt = m.createdAt ? new Date(m.createdAt).toLocaleString(loc, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
            const pts = Array.isArray(m.points) && m.points.length ? m.points : [L.defPt];
            const trs = Array.isArray(m.transcript) ? m.transcript : [];
            const rawHtml = trs.length
              ? ('<details class="os-mem-raw"><summary>' + esc(L.showRaw + ' (' + trs.length + L.unit + ')') + '</summary>' +
                  '<div class="os-mem-raw-body">' +
                  trs.map(function (tr) {
                    const who = tr.role === 'user' ? t('roleMe') : self.normalizeBrandAyn(t('roleAyn'));
                    const taskBtn = tr.taskId
                      ? ('<div><button type="button" class="chat-task-ref-btn" style="margin-left:0;margin-top:4px;" data-os-mem-jump-task="' + esc(tr.taskId) + '" data-os-mem-card-id="' + esc(m.id) + '"><span>↗ ' + esc(t('taskRefLabel', { title: tr.taskTitle || t('taskDefaultTitle') })) + '</span></button></div>')
                      : '';
                    return '<div><strong style="color:' + (tr.role === 'user' ? 'var(--text-primary)' : 'var(--accent)') + ';">' + esc(who) + '：</strong>' + esc(tr.text || '') + taskBtn + '</div>';
                  }).join('') +
                  '</div></details>')
              : '';
            return (
              '<article class="os-card" data-os-mem-id="' + esc(m.id) + '">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' +
                  '<div style="display:flex;align-items:center;gap:8px;">' +
                    '<span class="os-badge is-accent">' + esc(m.topic || t('defaultTopic')) + '</span>' +
                    '<span class="mono" style="font-size:11px;color:var(--text-muted);">' + esc(dt) + '</span>' +
                  '</div>' +
                '</div>' +
                '<h3 style="margin:0 0 10px;font-size:16px;font-weight:600;color:var(--text-primary);">' + esc(m.title || '') + '</h3>' +
                '<ul class="os-mem-points">' + pts.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
                rawHtml +
                '<div class="os-card-foot">' +
                  '<button type="button" class="os-icon-btn" data-os-mem-read="' + esc(m.id) + '" data-tip="' + esc(L.readWin) + '" aria-label="' + esc(L.readWin) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg></button>' +
                  '<button type="button" class="os-icon-btn" data-os-mem-export="' + esc(m.id) + '" data-tip="' + esc(L.expMd) + '" aria-label="' + esc(L.expMd) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button>' +
                  '<button type="button" class="os-icon-btn is-danger" data-os-mem-del="' + esc(m.id) + '" data-tip="' + esc(t('vaultDeleteBtn')) + '" data-tip-align="right" aria-label="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg></button>' +
                '</div>' +
              '</article>'
            );
          }).join('');

          listEl.querySelectorAll('[data-os-mem-jump-task]').forEach(function (btn) {
            btn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const tid = btn.getAttribute('data-os-mem-jump-task');
              const mid = btn.getAttribute('data-os-mem-card-id');
              const card = mems.find(function (x) { return x && x.id === mid; });
              if (typeof TaskBrain !== 'undefined' && typeof TaskBrain.openTaskRef === 'function') {
                TaskBrain.openTaskRef(tid, { archivedTasks: card && card.archivedTasks ? card.archivedTasks : [] });
              }
            });
          });
          listEl.querySelectorAll('[data-os-mem-read]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const hit = mems.find(function (x) { return x && x.id === btn.getAttribute('data-os-mem-read'); });
              if (!hit) return;
              const ptsSection = Array.isArray(hit.points) && hit.points.length
                ? ('## ' + L.kp + '\n\n' + hit.points.map(function (p) { return '- ' + p; }).join('\n'))
                : '';
              const trSection = Array.isArray(hit.transcript) && hit.transcript.length
                ? ('\n\n## ' + L.tr + '\n\n' + hit.transcript.map(function (tr) {
                    const who = tr.role === 'user' ? t('roleMe') : self.normalizeBrandAyn(t('roleAyn'));
                    return '**' + who + '**：' + (tr.text || '');
                  }).join('\n\n'))
                : '';
              const md = '# ' + (hit.title || '') + '\n\n' + ptsSection + trSection;
              if (typeof TaskBrain !== 'undefined' && typeof TaskBrain.openDocumentWindow === 'function') {
                TaskBrain.openDocumentWindow({
                  title: hit.title || L.mem,
                  markdown: md,
                  badge: hit.topic || L.mem,
                  createdAt: hit.createdAt || Date.now(),
                  filePrefix: 'Ayuni-memory'
                });
              }
            });
          });
          listEl.querySelectorAll('[data-os-mem-export]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const hit = mems.find(function (x) { return x && x.id === btn.getAttribute('data-os-mem-export'); });
              if (!hit) return;
              const md = '# ' + (hit.title || '') + '\n\n' + (Array.isArray(hit.points) ? hit.points.map(function (p) { return '- ' + p; }).join('\n') : '');
              const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = String(hit.title || 'ayuni-memory').replace(/[\\/:*?"<>|]+/g, '_') + '.md';
              a.click();
              setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (_) {} }, 1200);
            });
          });
          listEl.querySelectorAll('[data-os-mem-del]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const id = btn.getAttribute('data-os-mem-del');
              AppState.memories = Store.saveMemories((AppState.memories || []).filter(function (x) { return x && x.id !== id; }));
              self.renderVaultTab();
              self.renderOsMemorySpace();
            });
          });
        },

        renderOsArchivedDocsSpace: function () {
          const self = this;
          const esc = this.escapeHtml.bind(this);
          const A = {
            'zh-CN': { empty: '暂无归档文档。结束会话或从阅读中移除的文档会自动沉淀在此，需要时可重新引用到当前会话。', ch: ' 字符', task: '任务产物', internal: '内部文档', up: '本地上传', read: '去阅读', cite: '引用到当前会话', cited: '当前会话已引用', del: '彻底删除', needKey: '请先配置模型 API Key 或本地模型后再引用到会话', unavail: '引用失败，文档可能已被删除', citedOk: '已引用「{name}」到当前会话，现可打开阅读', delTitle: '彻底删除归档文档', delBody: '彻底删除「{name}」后将无法恢复，且不再对系统任何位置可见（包括会话历史引用）。确定继续吗？', delOk: '已彻底删除「{name}」' },
            'zh-TW': { empty: '暫無歸檔文件。結束會話或從閱讀中移除的文件會自動沉澱在此，需要時可重新引用到目前會話。', ch: ' 字元', task: '任務產物', internal: '內部文件', up: '本機上傳', read: '去閱讀', cite: '引用到目前會話', cited: '目前會話已引用', del: '徹底刪除', needKey: '請先設定模型 API Key 或本機模型後再引用到會話', unavail: '引用失敗，文件可能已被刪除', citedOk: '已引用「{name}」到目前會話，現可開啟閱讀', delTitle: '徹底刪除歸檔文件', delBody: '徹底刪除「{name}」後將無法復原，且不再對系統任何位置可見（包括會話歷史引用）。確定繼續嗎？', delOk: '已徹底刪除「{name}」' },
            'en':    { empty: 'No archived documents yet. Leftover files from ended sessions or removed reading items appear here.', ch: ' chars', task: 'Task', internal: 'Internal', up: 'Uploaded', read: 'Read', cite: 'Cite in Session', cited: 'Cited', del: 'Delete Permanently', needKey: 'Please configure an AI model before citing a document.', unavail: 'Document unavailable', citedOk: 'Cited "{name}" in current session', delTitle: 'Delete Permanently', delBody: 'Permanently deleting "{name}" removes it from everywhere in Ayuni and cannot be undone. Continue?', delOk: 'Permanently deleted "{name}"' },
            'ja':    { empty: 'アーカイブ文書はありません。終了した会話や閲覧リストから外した文書がここに保存されます。', ch: ' 文字', task: 'タスク成果物', internal: '内部文書', up: 'アップロード', read: '読む', cite: '現在の会話へ引用', cited: '引用済み', del: '完全に削除', needKey: '文書を引用する前に、設定で AI モデルを構成してください。', unavail: '引用できません。文書が削除されている可能性があります', citedOk: '「{name}」を現在の会話に引用しました', delTitle: 'アーカイブ文書を完全削除', delBody: '「{name}」を完全に削除すると復元できず、システム全体から見えなくなります。続行しますか？', delOk: '「{name}」を完全に削除しました' },
            'ko':    { empty: '보관된 문서가 없습니다. 종료된 대화나 읽기 목록에서 제거된 문서가 이곳에 저장됩니다.', ch: '자', task: '작업 결과물', internal: '내부 문서', up: '로컬 업로드', read: '읽기', cite: '현재 대화로 인용', cited: '인용됨', del: '영구 삭제', needKey: '문서를 인용하기 전에 설정에서 AI 모델을 구성하세요.', unavail: '문서를 불러올 수 없습니다', citedOk: '"{name}" 문서를 현재 대화에 인용했습니다', delTitle: '보관 문서 영구 삭제', delBody: '"{name}" 문서를 영구 삭제하면 복구할 수 없으며 시스템 전체에서 사라집니다. 계속할까요?', delOk: '"{name}" 문서를 영구 삭제했습니다' },
            'fr':    { empty: 'Aucun document archivé. Les fichiers des sessions terminées ou retirés de la lecture apparaissent ici.', ch: ' car.', task: 'Tâche', internal: 'Interne', up: 'Importé', read: 'Lire', cite: 'Citer dans la session', cited: 'Cité', del: 'Supprimer définitivement', needKey: 'Configurez un modèle IA dans Paramètres avant de citer un document.', unavail: 'Document indisponible', citedOk: '« {name} » cité dans la session active', delTitle: 'Supprimer définitivement', delBody: 'La suppression définitive de « {name} » est irréversible et le retire partout dans Ayuni. Continuer ?', delOk: '« {name} » supprimé définitivement' },
            'es':    { empty: 'Aún no hay documentos archivados. Los archivos de sesiones finalizadas o retirados de la lectura aparecen aquí.', ch: ' car.', task: 'Tarea', internal: 'Interno', up: 'Subido', read: 'Leer', cite: 'Citar en la sesión', cited: 'Citado', del: 'Eliminar permanentemente', needKey: 'Configura un modelo de IA en Configuración antes de citar un documento.', unavail: 'Documento no disponible', citedOk: '«{name}» citado en la sesión actual', delTitle: 'Eliminar permanentemente', delBody: 'Eliminar permanentemente «{name}» no se puede deshacer y lo quita de todo Ayuni. ¿Continuar?', delOk: '«{name}» eliminado permanentemente' }
          }[this.getLangBucket5()] || { empty: 'No archived documents yet.', ch: ' chars', task: 'Task', internal: 'Internal', up: 'Uploaded', read: 'Read', cite: 'Cite in Session', cited: 'Cited', del: 'Delete Permanently', needKey: 'Please configure an AI model before citing a document.', unavail: 'Document unavailable', citedOk: 'Cited "{name}" in current session', delTitle: 'Delete Permanently', delBody: 'Permanently delete "{name}"?', delOk: 'Permanently deleted "{name}"' };
          const all = (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.getAll) ? ArchivedDocStore.getAll() : [];
          const qEl = document.getElementById('osArchDocSearchInput');
          const q = qEl ? String(qEl.value || '').trim().toLowerCase() : '';
          const filtered = all.filter(function (d) {
            if (!d) return false;
            if (!q) return true;
            return (String(d.fileName || '') + ' ' + String(d.kind || '') + ' ' + String(d.source || '')).toLowerCase().indexOf(q) !== -1;
          });
          const listEl = document.getElementById('osArchivedDocsList');
          if (!listEl) return;
          if (!filtered.length) {
            listEl.innerHTML = '<div class="os-empty-state">' + esc(A.empty) + '</div>';
            return;
          }

          const activeIds = {};
          if (typeof SessionDocStore !== 'undefined' && SessionDocStore.getAll) {
            SessionDocStore.getAll().forEach(function (d) { if (d && d.id) activeIds[String(d.id)] = true; });
          }
          if (typeof UnifiedStudio !== 'undefined' && Array.isArray(UnifiedStudio.docs)) {
            UnifiedStudio.docs.forEach(function (d) { if (d && d.id) activeIds[String(d.id)] = true; });
          }

          const loc = getLangConfig().locale;
          listEl.innerHTML = filtered.map(function (d) {
            const extMatch = String(d.fileName || '').match(/\.([a-z0-9]+)$/i);
            const extLabel = extMatch ? extMatch[1].toUpperCase().slice(0, 5) : String(d.kind || 'DOC').toUpperCase().slice(0, 5);
            const dt = d.archivedAt ? new Date(d.archivedAt).toLocaleString(loc, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
            const chars = Number(d.charCount) || String(d.text || '').length;
            const charsText = chars + A.ch;
            const srcLabel = d.source === 'task' ? A.task : (d.isUploaded === false ? A.internal : A.up);
            const isRef = !!activeIds[String(d.id)];

            const actionBtn = isRef
              ? ('<button type="button" class="os-ref-session-btn is-secondary" data-os-arch-open="' + esc(d.id) + '">' +
                  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>' +
                  '<span>' + esc(A.read) + '</span>' +
                '</button>')
              : ('<button type="button" class="os-ref-session-btn" data-os-arch-ref="' + esc(d.id) + '">' +
                  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>' +
                  '<span>' + esc(A.cite) + '</span>' +
                '</button>');

            return (
              '<article class="os-card os-arch-doc-card" data-os-arch-id="' + esc(d.id) + '">' +
                '<div class="os-arch-doc-main">' +
                  '<div class="os-arch-doc-title" title="' + esc(d.fileName) + '">' + esc(d.fileName) + '</div>' +
                  '<div class="os-arch-doc-meta">' +
                    '<span class="os-badge is-accent">' + esc(extLabel) + '</span>' +
                    '<span class="os-badge">' + esc(srcLabel) + '</span>' +
                    (isRef ? ('<span class="os-badge is-accent">' + esc(A.cited) + '</span>') : '') +
                    '<span class="mono">' + esc(charsText) + '</span>' +
                    (dt ? ('<span>· ' + esc(dt) + '</span>') : '') +
                  '</div>' +
                '</div>' +
                '<div class="os-arch-doc-actions">' +
                  actionBtn +
                  '<button type="button" class="os-icon-btn is-danger" data-os-arch-purge="' + esc(d.id) + '" data-tip="' + esc(A.del) + '" data-tip-align="right" aria-label="' + esc(A.del) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg></button>' +
                '</div>' +
              '</article>'
            );
          }).join('');

          listEl.querySelectorAll('[data-os-arch-ref]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const id = btn.getAttribute('data-os-arch-ref');
              if (!Store.hasActiveApiKey()) {
                self.toast(A.needKey, 'warn');
                self.openWorkspace('model');
                return;
              }
              const restored = (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.referenceToSession)
                ? ArchivedDocStore.referenceToSession(id)
                : null;
              if (!restored) {
                self.toast(A.unavail, 'error');
                self.renderOsArchivedDocsSpace();
                return;
              }
              // Ensure an active conversation session is started so workflow remains: session -> cite -> read
              if (AppState.sessionInputMode !== 'text' && AppState.sessionInputMode !== 'voice') {
                AppState.sessionInputMode = 'text';
                AppState.textMode = true;
                self.renderStateUI();
              }
              self.renderOsArchivedDocsSpace();
              self.toast(A.citedOk.replace('{name}', restored.fileName), 'success');
            });
          });

          listEl.querySelectorAll('[data-os-arch-open]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const id = btn.getAttribute('data-os-arch-open');
              if (typeof UnifiedStudio !== 'undefined' && UnifiedStudio.openDocById) {
                self.switchOsSpace('reader');
                UnifiedStudio.openDocById(id);
              }
            });
          });

          listEl.querySelectorAll('[data-os-arch-purge]').forEach(function (btn) {
            btn.addEventListener('click', async function () {
              const id = btn.getAttribute('data-os-arch-purge');
              const hit = all.find(function (x) { return x && x.id === id; });
              const nm = (hit && hit.fileName) ? hit.fileName : 'document';
              const ok = await self.confirm(
                A.delTitle,
                A.delBody.replace('{name}', nm)
              );
              if (!ok) return;
              if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.purge) {
                ArchivedDocStore.purge(id);
              }
              self.renderOsMemorySpace();
              self.toast(A.delOk.replace('{name}', nm), 'info');
            });
          });
        },

        renderOsBookmarksSpace: function () {
          const self = this;
          const esc = this.escapeHtml.bind(this);
          const B = {
            'zh-CN': { all: '全部', empty: '暂无匹配书签，在助手对话中发送链接即可自动收录。', noNote: '暂无备注', copy: '复制链接', copied: '已复制链接' },
            'zh-TW': { all: '全部', empty: '暫無符合書籤，在助手對話中傳送連結即可自動收錄。', noNote: '暫無備註', copy: '複製連結', copied: '已複製連結' },
            'en':    { all: 'All', empty: 'No bookmarks yet. Send a URL in chat to save it automatically.', noNote: 'No note', copy: 'Copy URL', copied: 'URL copied' },
            'ja':    { all: 'すべて', empty: '一致するブックマークがありません。チャットで URL を送ると自動保存されます。', noNote: 'メモなし', copy: 'URL をコピー', copied: 'URL をコピーしました' },
            'ko':    { all: '전체', empty: '일치하는 북마크가 없습니다. 대화에서 URL을 보내면 자동 저장됩니다.', noNote: '메모 없음', copy: '링크 복사', copied: '링크가 복사되었습니다' },
            'fr':    { all: 'Tout', empty: 'Aucun favori pour l’instant. Envoyez une URL dans le chat pour l’enregistrer automatiquement.', noNote: 'Aucune note', copy: 'Copier l’URL', copied: 'URL copiée' },
            'es':    { all: 'Todo', empty: 'Aún no hay marcadores. Envía una URL en el chat para guardarla automáticamente.', noNote: 'Sin notas', copy: 'Copiar URL', copied: 'URL copiada' }
          }[this.getLangBucket5()] || { all: 'All', empty: 'No bookmarks yet.', noNote: 'No note', copy: 'Copy URL', copied: 'URL copied' };
          const all = (typeof BookmarkStore !== 'undefined' && BookmarkStore.getAll) ? BookmarkStore.getAll() : [];
          const tags = [];
          all.forEach(function (b) {
            const tg = String((b && b.tag) || '').trim();
            if (tg && tags.indexOf(tg) === -1) tags.push(tg);
          });
          const tagChipsEl = document.getElementById('osBmTagChips');
          if (tagChipsEl) {
            const items = [{ id: 'all', label: B.all }].concat(tags.slice(0, 8).map(function (tg) { return { id: tg, label: tg }; }));
            tagChipsEl.innerHTML = items.map(function (c) {
              return '<button type="button" class="os-chip' + (self.osBmTag === c.id ? ' is-active' : '') + '" data-os-bm-tag="' + esc(c.id) + '">' + esc(c.label) + '</button>';
            }).join('');
            tagChipsEl.querySelectorAll('[data-os-bm-tag]').forEach(function (btn) {
              btn.addEventListener('click', function () {
                self.osBmTag = btn.getAttribute('data-os-bm-tag') || 'all';
                self.renderOsBookmarksSpace();
              });
            });
          }

          const qEl = document.getElementById('osBmSearchInput');
          const q = qEl ? String(qEl.value || '').trim().toLowerCase() : '';
          const filtered = all.filter(function (b) {
            if (!b) return false;
            if (self.osBmTag !== 'all' && String(b.tag || '') !== self.osBmTag) return false;
            if (!q) return true;
            return (String(b.title || '') + ' ' + String(b.url || '') + ' ' + String(b.note || '')).toLowerCase().indexOf(q) !== -1;
          });
          const grid = document.getElementById('osBookmarksGrid');
          if (!grid) return;
          if (!filtered.length) {
            grid.innerHTML = '<div class="os-empty-state" style="grid-column:1/-1;">' + esc(B.empty) + '</div>';
            return;
          }
          grid.innerHTML = filtered.map(function (b) {
            const initial = String(b.title || 'B').trim().charAt(0).toUpperCase() || 'B';
            return (
              '<article class="os-card" style="padding:15px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">' +
                '<div>' +
                  '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">' +
                    '<div class="os-favicon-badge">' + esc(initial) + '</div>' +
                    '<div style="min-width:0;flex:1;">' +
                      '<div style="font-size:13.5px;font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(b.title) + '</div>' +
                      '<a href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer" style="display:block;font-size:11px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:none;">' + esc(b.url) + '</a>' +
                    '</div>' +
                  '</div>' +
                  '<div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">' + esc(b.note || B.noNote) + '</div>' +
                  '<span class="os-badge">' + esc(b.tag || '') + '</span>' +
                '</div>' +
                '<div class="os-card-foot">' +
                  '<button type="button" class="os-icon-btn" data-os-bm-copy="' + esc(b.url) + '" data-tip="' + esc(B.copy) + '" aria-label="' + esc(B.copy) + '"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>' +
                  '<button type="button" class="os-icon-btn is-danger" data-os-bm-del="' + esc(b.id) + '" data-tip="' + esc(t('bmDeleteBtn')) + '" data-tip-align="right" aria-label="Delete"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>' +
                '</div>' +
              '</article>'
            );
          }).join('');
          grid.querySelectorAll('[data-os-bm-copy]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const u = btn.getAttribute('data-os-bm-copy') || '';
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(u).then(function () {
                  self.toast(B.copied, 'success');
                }).catch(function () {});
              }
            });
          });
          grid.querySelectorAll('[data-os-bm-del]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              BookmarkStore.remove(btn.getAttribute('data-os-bm-del'));
              self.renderBookmarksTab();
              self.renderOsMemorySpace();
            });
          });
        },

        renderOsTasksSpace: function () {
          const sec = document.getElementById('space-tasks');
          if (!sec || sec.classList.contains('hidden')) return;
          if (typeof TaskBrain === 'undefined' || !TaskBrain.state) return;
          const self = this;
          const esc = this.escapeHtml.bind(this);
          const T5 = {
            'zh-CN': { noLogs: '暂无任务运行日志。', delivered: '已送达' },
            'zh-TW': { noLogs: '暫無任務執行日誌。', delivered: '已送達' },
            'en':    { noLogs: 'No activity logs recorded yet.', delivered: 'Delivered' },
            'ja':    { noLogs: 'タスク実行ログはまだありません。', delivered: '完了' },
            'ko':    { noLogs: '기록된 작업 로그가 없습니다.', delivered: '완료됨' },
            'fr':    { noLogs: 'Aucun journal d’activité enregistré.', delivered: 'Livré' },
            'es':    { noLogs: 'Aún no hay registros de actividad.', delivered: 'Entregado' }
          }[this.getLangBucket5()] || { noLogs: 'No activity logs recorded yet.', delivered: 'Delivered' };
          const sub = this.osTaskSubTab || 'tasks';
          document.querySelectorAll('[data-os-task-sub]').forEach(function (b) {
            b.classList.toggle('is-active', b.getAttribute('data-os-task-sub') === sub);
          });
          const qView = document.getElementById('osTaskQueueView');
          const lView = document.getElementById('osTaskLogsView');
          if (qView) qView.classList.toggle('hidden', sub !== 'tasks');
          if (lView) lView.classList.toggle('hidden', sub !== 'logs');

          const runList = Array.isArray(TaskBrain.state.runningList) ? TaskBrain.state.runningList : (TaskBrain.state.running ? [TaskBrain.state.running] : []);
          const queueList = Array.isArray(TaskBrain.state.queue) ? TaskBrain.state.queue : [];
          const compList = Array.isArray(TaskBrain.state.completed) ? TaskBrain.state.completed : [];
          const logsList = Array.isArray(TaskBrain.state.logs) ? TaskBrain.state.logs : [];

          if (sub === 'logs') {
            const logsEl = document.getElementById('osTaskLogsList');
            if (!logsEl) return;
            logsEl.innerHTML = logsList.length
              ? logsList.slice(0, 40).map(function (lg) {
                  const ts = new Date(lg.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                  return '<div class="os-log-row"><span><strong>[' + esc(lg.event) + ']</strong> ' + esc(lg.title) + '</span><span class="mono" style="font-size:11px;color:var(--text-muted);flex-shrink:0;">' + esc(ts) + '</span></div>';
                }).join('')
              : '<div class="os-empty-state">' + esc(T5.noLogs) + '</div>';
            return;
          }

          const runWrap = document.getElementById('osRunningTasksWrap');
          const runEl = document.getElementById('osRunningTasksList');
          if (runWrap && runEl) {
            runWrap.classList.toggle('hidden', !runList.length);
            runEl.innerHTML = runList.map(function (r) {
              return (
                '<div class="os-card">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
                    '<strong style="font-size:14.5px;color:var(--text-primary);">' + esc(r.title) + '</strong>' +
                    '<button type="button" class="os-icon-btn is-danger" data-os-task-cancel="' + esc(r.id) + '" data-tip="' + esc(t('taskActionCancel')) + '" data-tip-align="right" aria-label="Cancel"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="6" width="12" height="12" rx="2"/></svg></button>' +
                  '</div>' +
                  '<div class="task-progress-bar" style="height:4px;margin-bottom:8px;"><div class="task-progress-indeterminate"></div></div>' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;color:var(--text-muted);">' +
                    '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(r.stage || t('taskStageRunningPlain')) + '</span>' +
                    (typeof TaskBrain !== 'undefined' && TaskBrain.formatRoundProgress
                      ? ('<span class="mono" style="flex-shrink:0;font-size:11.5px;font-weight:600;color:var(--text-secondary);">' + esc(TaskBrain.formatRoundProgress(r)) + '</span>')
                      : '') +
                  '</div>' +
                '</div>'
              );
            }).join('');
            runEl.querySelectorAll('[data-os-task-cancel]').forEach(function (btn) {
              btn.addEventListener('click', function () { TaskBrain.cancelTask(btn.getAttribute('data-os-task-cancel')); });
            });
          }

          const qWrap = document.getElementById('osQueuedTasksWrap');
          const qEl = document.getElementById('osQueuedTasksList');
          if (qWrap && qEl) {
            qWrap.classList.toggle('hidden', !queueList.length);
            qEl.innerHTML = queueList.map(function (q, idx) {
              return (
                '<div class="os-card" style="padding:12px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
                  '<span style="font-size:13.5px;font-weight:500;color:var(--text-primary);">' + (idx + 1) + '. ' + esc(q.title) + '</span>' +
                  '<button type="button" class="os-icon-btn is-danger" data-os-task-rmq="' + esc(q.id) + '" data-tip="' + esc(t('taskActionCancel')) + '" data-tip-align="right" aria-label="Remove"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
                '</div>'
              );
            }).join('');
            qEl.querySelectorAll('[data-os-task-rmq]').forEach(function (btn) {
              btn.addEventListener('click', function () { TaskBrain.removeQueued(btn.getAttribute('data-os-task-rmq')); });
            });
          }

          const delEl = document.getElementById('osDeliveredTasksList');
          if (delEl) {
            if (!compList.length) {
              delEl.innerHTML = '<div class="os-empty-state">' + esc(t('taskPopEmpty')) + '</div>';
            } else {
              delEl.innerHTML = compList.slice(0, 30).map(function (c) {
                const dt = new Date(c.finishedAt || c.createdAt).toLocaleString(getLangConfig().locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                const snippet = String(c.spokenSummary || c.result || '').replace(/[#*`>]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
                return (
                  '<article class="os-card is-clickable" data-os-task-open="' + esc(c.id) + '" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">' +
                    '<div style="flex:1;min-width:220px;">' +
                      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">' +
                        '<span class="os-badge is-accent">' + esc(c.status === 'error' ? 'Error' : T5.delivered) + '</span>' +
                        '<span class="mono" style="font-size:11.5px;color:var(--text-muted);">' + esc(dt) + '</span>' +
                      '</div>' +
                      '<div style="font-size:15px;font-weight:600;color:var(--text-primary);margin-bottom:4px;">' + esc(c.title) + '</div>' +
                      '<div style="font-size:12.5px;color:var(--text-secondary);line-height:1.55;">' + esc(snippet || t('taskSecCompletedPlain')) + '</div>' +
                    '</div>' +
                    '<div style="display:flex;align-items:center;gap:4px;">' +
                      '<button type="button" class="os-icon-btn" data-os-task-open="' + esc(c.id) + '" data-tip="' + esc(t('taskActionRead')) + '" aria-label="Read"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg></button>' +
                      '<button type="button" class="os-icon-btn" data-os-task-rerun="' + esc(c.id) + '" data-tip="' + esc(t('taskActionRerun')) + '" aria-label="Rerun"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg></button>' +
                      '<button type="button" class="os-icon-btn is-danger" data-os-task-del="' + esc(c.id) + '" data-tip="' + esc(t('taskActionDelete')) + '" data-tip-align="right" aria-label="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>' +
                    '</div>' +
                  '</article>'
                );
              }).join('');
              delEl.querySelectorAll('[data-os-task-open]').forEach(function (el) {
                el.addEventListener('click', function (ev) {
                  if (ev.target && ev.target.closest && ev.target.closest('[data-os-task-rerun], [data-os-task-del]')) return;
                  TaskBrain.openResultWindow(el.getAttribute('data-os-task-open'));
                });
              });
              delEl.querySelectorAll('[data-os-task-rerun]').forEach(function (btn) {
                btn.addEventListener('click', function (ev) {
                  ev.stopPropagation();
                  TaskBrain.rerunCompleted(btn.getAttribute('data-os-task-rerun'));
                });
              });
              delEl.querySelectorAll('[data-os-task-del]').forEach(function (btn) {
                btn.addEventListener('click', function (ev) {
                  ev.stopPropagation();
                  const id = btn.getAttribute('data-os-task-del');
                  if (typeof TransientImageStore !== 'undefined' && TransientImageStore.revoke) TransientImageStore.revoke(id);
                  TaskBrain.deleteCompleted(id);
                });
              });
            }
          }
        },

        STAGE_DIALOGUE_WINDOW_LIMIT: 15,
        _stageStandbyCollapsed: true,
        _stageStreaming: { active: false, userText: '', rawText: '', headAnchored: false, userScrolledUp: false, lastPaintAt: 0, rafId: 0 },
        _stageDialogueBound: false,

        _ensureStageDialogueEvents: function () {
          if (this._stageDialogueBound) return;
          const scrollEl = document.getElementById('stageDialogueScroll');
          const morePill = document.getElementById('stageDialogueMorePill');
          if (!scrollEl) return;
          this._stageDialogueBound = true;
          const self = this;

          scrollEl.addEventListener('scroll', function () {
            self.syncStageDialogueMasks();
            if (self._stageStreaming.active) {
              const distToBottom = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
              if (distToBottom > 42) {
                self._stageStreaming.userScrolledUp = true;
              } else {
                self._stageStreaming.userScrolledUp = false;
              }
            }
          }, { passive: true });

          if (morePill) {
            morePill.addEventListener('click', function () {
              scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: 'smooth' });
              morePill.classList.add('hidden');
            });
          }
        },

        syncStageDialogueMasks: function () {
          const scrollEl = document.getElementById('stageDialogueScroll');
          const morePill = document.getElementById('stageDialogueMorePill');
          if (!scrollEl) return;
          const canScrollTop = scrollEl.scrollTop > 8;
          const distToBottom = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
          const canScrollBottom = distToBottom > 12;
          scrollEl.classList.toggle('has-fade-top', canScrollTop);
          scrollEl.classList.toggle('has-fade-bottom', canScrollBottom);
          if (morePill && !canScrollBottom) {
            morePill.classList.add('hidden');
          }
        },

        enterStageStandby: function () {
          this._stageStandbyCollapsed = true;
          const vp = document.getElementById('stageDialogueViewport');
          if (vp) vp.classList.add('hidden');
          if (document.body) document.body.classList.remove('has-stage-dialogue');
          if (typeof this.renderStateUI === 'function') this.renderStateUI();
          if (typeof this.updateChatHistoryBadge === 'function') this.updateChatHistoryBadge();
        },

        beginStageStreamingTurn: function (userText) {
          this._stageStandbyCollapsed = false;
          this._stageStreaming = {
            active: true,
            userText: String(userText || '').trim(),
            rawText: '',
            headAnchored: false,
            userScrolledUp: false,
            lastPaintAt: 0,
            rafId: 0
          };
          if (typeof this.setPersonaCaption === 'function') this.setPersonaCaption('');
          this.renderStageDialogueStream({ scrollToBottom: true });
          if (typeof this.updateChatHistoryBadge === 'function') this.updateChatHistoryBadge({ skipStreamRender: true });
        },

        updateStageStreamingReply: function (cleanText, opts) {
          if (!this._stageStreaming.active) return;
          this._stageStreaming.rawText = String(cleanText || '');
          this._stageStreaming.pendingBlock = !!(opts && opts.pendingBlock);
          const now = Date.now();
          if (now - this._stageStreaming.lastPaintAt < 55) {
            if (!this._stageStreaming.rafId) {
              const self = this;
              this._stageStreaming.rafId = requestAnimationFrame(function () {
                self._stageStreaming.rafId = 0;
                self._paintStageStreamingNode();
              });
            }
            return;
          }
          this._paintStageStreamingNode();
        },

        _paintStageStreamingNode: function () {
          if (!this._stageStreaming.active) return;
          this._stageStreaming.lastPaintAt = Date.now();
          const bodyEl = document.getElementById('stageLiveStreamBody');
          const rowEl = document.getElementById('stageLiveStreamRow');
          const scrollEl = document.getElementById('stageDialogueScroll');
          const morePill = document.getElementById('stageDialogueMorePill');
          if (!bodyEl || !rowEl || !scrollEl) return;

          const txt = this._stageStreaming.rawText;
          const pendingBlock = !!this._stageStreaming.pendingBlock;
          const pendingHtml = pendingBlock
            ? ('<div class="sd-pending-block-pill"><span class="sd-pending-block-dot" aria-hidden="true"></span><span>' +
                this.escapeHtml(this.tr5({
                  'zh-CN': '正在生成交互组件…',
                  'zh-TW': '正在產生互動元件…',
                  'en': 'Building interactive block…',
                  'ja': 'インタラクティブ UI を生成中…',
                  'ko': '인터랙티브 컴포넌트 생성 중…',
                  'fr': 'Génération du bloc interactif…',
                  'es': 'Generando bloque interactivo…'
                })) + '</span></div>')
            : '';
          if (!txt && !pendingBlock) {
            bodyEl.innerHTML = '<span class="ios-typing-dots" aria-label="Thinking"><span></span><span></span><span></span></span>';
            rowEl.classList.add('is-typing');
          } else {
            rowEl.classList.remove('is-typing');
            const textPart = txt ? (this.renderMarkdown(txt) + (pendingBlock ? '' : '<span class="sd-stream-cursor" aria-hidden="true"></span>')) : '';
            bodyEl.innerHTML = textPart + pendingHtml;
          }

          // Head-anchoring (Plan B): if reply exceeds 78% of viewport height, keep its head anchored at top
          const maxInlineH = Math.max(180, scrollEl.clientHeight * 0.78);
          if (rowEl.offsetHeight > maxInlineH) {
            if (!this._stageStreaming.headAnchored) {
              this._stageStreaming.headAnchored = true;
              if (!this._stageStreaming.userScrolledUp) {
                scrollEl.scrollTop = Math.max(0, rowEl.offsetTop - 12);
              }
            }
            if (morePill) {
              const distToBottom = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
              morePill.classList.toggle('hidden', distToBottom <= 24);
            }
          } else if (!this._stageStreaming.userScrolledUp) {
            scrollEl.scrollTop = scrollEl.scrollHeight;
          }
          this.syncStageDialogueMasks();
        },

        endStageStreamingTurn: function (opts) {
          if (this._stageStreaming.rafId) {
            try { cancelAnimationFrame(this._stageStreaming.rafId); } catch (_) {}
          }
          this._stageStreaming = { active: false, userText: '', rawText: '', pendingBlock: false, headAnchored: false, userScrolledUp: false, lastPaintAt: 0, rafId: 0 };
          this.renderStageDialogueStream(opts || { preserveHeadOfLast: true });
        },

        ensureLatestBlockRendered: function (blockEntry) {
          const listEl = document.getElementById('stageDialogueList');
          if (!listEl) return;
          const lastRow = listEl.lastElementChild;
          const bodyNode = lastRow && lastRow.classList.contains('is-assistant') ? lastRow.querySelector('.sd-assistant-body') : null;
          if (bodyNode && bodyNode.querySelector('.ayn-blk-turn-slot')) {
            // Already rendered inline by commitTurn -> renderStageDialogueStream; avoid wiping interactive state
            return;
          }
          this.renderStageDialogueStream({ preserveHeadOfLast: true });
        },

        getShortComposerPlaceholder: function () {
          return this.tr5({
            'zh-CN': '输入内容，Enter 发送',
            'zh-TW': '輸入內容，Enter 傳送',
            'en': 'Type a message, Enter to send',
            'ja': 'メッセージを入力（Enter で送信）',
            'ko': '메시지 입력 (Enter로 전송)',
            'fr': 'Écrivez un message (Entrée pour envoyer)',
            'es': 'Escribe un mensaje (Enter para enviar)'
          });
        },

        getShortBusyPlaceholder: function () {
          return this.tr5({
            'zh-CN': '回复中…',
            'zh-TW': '回覆中…',
            'en': 'Replying…',
            'ja': '回答中…',
            'ko': '답변 중…',
            'fr': 'Réponse…',
            'es': 'Respondiendo…'
          });
        },

        STAGE_DRAFT_KEY: 'ayn_stage_draft_v1',
        _stageDraftTimer: 0,
        _quickModelMenuOpen: false,
        _quickOllamaFetchedAt: 0,

        saveStageDraft: function (val) {
          try {
            if (!window.localStorage) return;
            const s = String(val == null ? '' : val);
            if (s.trim()) window.localStorage.setItem(this.STAGE_DRAFT_KEY, s);
            else window.localStorage.removeItem(this.STAGE_DRAFT_KEY);
          } catch (_) {}
        },

        loadStageDraft: function () {
          try {
            return (window.localStorage && window.localStorage.getItem(this.STAGE_DRAFT_KEY)) || '';
          } catch (_) {
            return '';
          }
        },

        clearStageDraft: function () {
          clearTimeout(this._stageDraftTimer);
          try {
            if (window.localStorage) window.localStorage.removeItem(this.STAGE_DRAFT_KEY);
          } catch (_) {}
        },

        isStageConversationBusy: function () {
          const readerBusy = (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.isFloatingBusy === 'function' && UnifiedStudio.isFloatingBusy());
          return !!(
            (this._stageStreaming && this._stageStreaming.active) ||
            AppState.convState === 'thinking' ||
            AppState.convState === 'speaking' ||
            AppState.convState === 'speaking_thinking' ||
            readerBusy
          );
        },

        regenerateStageTurn: function (assistantIdx) {
          if (this.isStageConversationBusy()) {
            this.toast(this.tr5({
              'zh-CN': '当前正在生成回复，请稍候再试',
              'zh-TW': '目前正在產生回覆，請稍後再試',
              'en': 'Still generating a reply, please wait…',
              'ja': '応答を生成中です。少々お待ちください…',
              'ko': '답변을 생성 중입니다. 잠시만 기다려 주세요…',
              'fr': 'Génération en cours, veuillez patienter…',
              'es': 'Generando respuesta, espera un momento…'
            }), 'info');
            return;
          }
          const turns = Array.isArray(AppState.turns) ? AppState.turns : [];
          let userIdx = -1;
          for (let i = Math.min(Number(assistantIdx) - 1, turns.length - 1); i >= 0; i--) {
            if (turns[i] && turns[i].role === 'user' && turns[i].type !== 'pdf_upload' && String(turns[i].text || '').trim()) {
              userIdx = i;
              break;
            }
          }
          if (userIdx < 0) return;
          const userText = String(turns[userIdx].text || '').trim();
          if (!userText) return;
          if (!Store.hasActiveApiKey()) {
            this.toast(t('toastNeedKeyListen'), 'warn');
            this.openWorkspace('model');
            return;
          }
          AppState.turns = turns.slice(0, userIdx);
          Store.saveTurns(AppState.turns);
          AppState.sessionInputMode = 'text';
          AppState.textMode = true;
          this.updateChatHistoryBadge({ skipStreamRender: true });
          if (typeof Conversation !== 'undefined' && typeof Conversation.runTurn === 'function') {
            Conversation.runTurn(userText);
          }
        },

        openStageUserEdit: function (userIdx, rowNode) {
          if (this.isStageConversationBusy()) {
            this.toast(this.tr5({
              'zh-CN': '当前正在生成回复，请稍候再编辑',
              'zh-TW': '目前正在產生回覆，請稍後再編輯',
              'en': 'Wait until the current reply finishes before editing',
              'ja': '生成完了後に編集してください',
              'ko': '현재 답변이 끝난 뒤 편집해 주세요',
              'fr': 'Attendez la fin de la réponse avant de modifier',
              'es': 'Espera a que termine la respuesta antes de editar'
            }), 'info');
            return;
          }
          const turns = Array.isArray(AppState.turns) ? AppState.turns : [];
          const target = turns[userIdx];
          if (!target || target.role !== 'user' || !rowNode) return;
          if (rowNode.classList.contains('is-editing')) return;

          const self = this;
          const origText = String(target.text || '');
          rowNode.classList.add('is-editing');
          const cancelLbl = this.tr5({ 'zh-CN': '取消', 'zh-TW': '取消', 'en': 'Cancel', 'ja': 'キャンセル', 'ko': '취소', 'fr': 'Annuler', 'es': 'Cancelar' });
          const sendLbl = this.tr5({ 'zh-CN': '保存并发送', 'zh-TW': '儲存並傳送', 'en': 'Save & Send', 'ja': '保存して送信', 'ko': '저장 후 전송', 'fr': 'Enregistrer et envoyer', 'es': 'Guardar y enviar' });

          rowNode.innerHTML =
            '<div class="sd-user-edit-box">' +
              '<textarea class="sd-user-edit-ta" rows="2"></textarea>' +
              '<div class="sd-user-edit-actions">' +
                '<button type="button" class="sd-edit-cancel-btn">' + this.escapeHtml(cancelLbl) + '</button>' +
                '<button type="button" class="sd-edit-send-btn">' + this.escapeHtml(sendLbl) + '</button>' +
              '</div>' +
            '</div>';

          const ta = rowNode.querySelector('.sd-user-edit-ta');
          const cancelBtn = rowNode.querySelector('.sd-edit-cancel-btn');
          const sendBtn = rowNode.querySelector('.sd-edit-send-btn');

          const resizeTa = function () {
            if (!ta) return;
            ta.style.height = 'auto';
            ta.style.height = Math.min(200, Math.max(44, ta.scrollHeight)) + 'px';
          };

          const cancelEdit = function () {
            self.renderStageDialogueStream({ preserveHeadOfLast: false });
          };

          const submitEdit = function () {
            if (!ta) return;
            const nextText = String(ta.value || '').trim();
            if (!nextText) {
              cancelEdit();
              return;
            }
            if (!Store.hasActiveApiKey()) {
              self.toast(t('toastNeedKeyListen'), 'warn');
              self.openWorkspace('model');
              return;
            }
            AppState.turns = (Array.isArray(AppState.turns) ? AppState.turns : []).slice(0, userIdx);
            Store.saveTurns(AppState.turns);
            AppState.sessionInputMode = 'text';
            AppState.textMode = true;
            self.updateChatHistoryBadge({ skipStreamRender: true });
            if (typeof Conversation !== 'undefined' && typeof Conversation.runTurn === 'function') {
              Conversation.runTurn(nextText);
            }
          };

          if (ta) {
            ta.value = origText;
            resizeTa();
            ta.addEventListener('input', resizeTa);
            ta.addEventListener('keydown', function (ev) {
              if (ev.key === 'Escape') {
                ev.preventDefault();
                cancelEdit();
                return;
              }
              if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(ev) : (ev.isComposing || ev.keyCode === 229 || ev.which === 229 || ev.key === 'Process'))) return;
              if (ev.key === 'Enter' && !ev.shiftKey) {
                ev.preventDefault();
                submitEdit();
              }
            });
            setTimeout(function () {
              try {
                ta.focus();
                ta.setSelectionRange(ta.value.length, ta.value.length);
              } catch (_) {}
            }, 20);
          }
          if (cancelBtn) cancelBtn.addEventListener('click', cancelEdit);
          if (sendBtn) sendBtn.addEventListener('click', submitEdit);
        },

        formatQuickModelShortName: function (modelId) {
          const s = String(modelId || '').trim();
          if (!s) return 'Model';
          const tail = s.indexOf('/') !== -1 ? s.split('/').pop() : s;
          return tail.length > 22 ? (tail.slice(0, 20) + '…') : tail;
        },

        syncStageModelQuickBtn: function () {
          const btn = document.getElementById('stageModelQuickBtn');
          if (!btn) return;
          const active = Store.getActiveProviderConfig();
          const pid = (active && active.providerId) || AppState.settings.activeProvider || 'gemini';
          const modelId = (active && active.config && active.config.model) || (active && active.meta && active.meta.defaultModel) || '';
          const provName = (active && active.meta) ? this.getProviderDisplayName(active.meta) : pid;
          const icoSlot = btn.querySelector('.smq-ico');
          if (icoSlot) {
            const logoSvg = (typeof getProviderLogoSvg === 'function') ? getProviderLogoSvg(pid, 16) : '';
            icoSlot.innerHTML = logoSvg || '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>';
          }
          const tip = this.tr5({
            'zh-CN': '切换模型',
            'zh-TW': '切換模型',
            'en': 'Switch model',
            'ja': 'モデル切替',
            'ko': '모델 전환',
            'fr': 'Changer de modèle',
            'es': 'Cambiar modelo'
          }) + (modelId ? (' · ' + provName + ' / ' + modelId) : '');
          btn.setAttribute('data-tip', tip);
          btn.setAttribute('aria-label', tip);
        },

        closeStageModelQuickMenu: function () {
          const menu = document.getElementById('stageModelQuickMenu');
          if (menu) menu.classList.add('hidden');
          const btn = document.getElementById('stageModelQuickBtn');
          if (btn) btn.setAttribute('aria-expanded', 'false');
          this._quickModelMenuOpen = false;
        },

        _msEditingProviderId: null,
        _workspaceReturnSpace: '',

        getProviderAllModels: function (pid) {
          const meta = (typeof PROVIDERS_META !== 'undefined' && PROVIDERS_META && PROVIDERS_META[pid]) || {};
          const cfg = (AppState.providers && AppState.providers[pid]) || {};
          const seen = Object.create(null);
          const out = [];
          const push = function (m) {
            const s = String(m || '').trim();
            if (!s || seen[s]) return;
            seen[s] = true;
            out.push(s);
          };
          if (meta.defaultModel) push(meta.defaultModel);
          if (meta.defaultTaskModel) push(meta.defaultTaskModel);
          (meta.presets || []).forEach(push);
          (meta.fastPresets || []).forEach(push);
          (meta.slowPresets || []).forEach(push);
          if (pid === 'ollama' && Array.isArray(this._quickOllamaDetected)) {
            this._quickOllamaDetected.forEach(push);
          }
          if (cfg.model) push(cfg.model);
          if (cfg.taskModel) push(cfg.taskModel);
          return out;
        },

        findConfiguredFallbackProvider: function (excludePid) {
          const ordered = this.getOrderedProviders();
          for (let i = 0; i < ordered.length; i++) {
            const m = ordered[i];
            if (!m || m.id === excludePid) continue;
            const c = (AppState.providers && AppState.providers[m.id]) || {};
            if (!m.noKeyRequired && c.apiKey && String(c.apiKey).trim()) return m.id;
          }
          return null;
        },

        renderStageModelQuickMenuItems: function (menuEl) {
          if (!menuEl) return;
          const self = this;
          const activeId = AppState.settings.activeProvider || 'gemini';
          const activeCfg = (AppState.providers && AppState.providers[activeId]) || {};
          const activeModel = activeCfg.model || ((PROVIDERS_META && PROVIDERS_META[activeId]) ? PROVIDERS_META[activeId].defaultModel : '');
          const ordered = this.getOrderedProviders();
          // Quick menu switches Chat model only; omit task-model tags to avoid confusion
          const uncfgTag = this.tr5({
            'zh-CN': '未配置', 'zh-TW': '未設定', 'en': 'No Key',
            'ja': '未設定', 'ko': '미설정', 'fr': 'Non configuré', 'es': 'Sin clave'
          });

          // Show ALL providers & models: configured providers first, unconfigured providers below
          const configuredGroups = [];
          const unconfiguredGroups = [];

          ordered.forEach(function (meta) {
            if (!meta) return;
            const cfg = (AppState.providers && AppState.providers[meta.id]) || {};
            const isOllama = !!meta.noKeyRequired;
            const hasKey = isOllama || !!(cfg.apiKey && String(cfg.apiKey).trim());

            const allModels = self.getProviderAllModels(meta.id);
            if (!allModels.length) return;
            const provName = self.getProviderDisplayName(meta);
            const itemsHtml = allModels.map(function (mId) {
              const isSelected = hasKey && (meta.id === activeId && mId === activeModel);
              return (
                '<button type="button" class="smq-item' + (isSelected ? ' is-selected' : '') + (!hasKey ? ' is-unconfigured' : '') + '" data-smq-pid="' + self.escapeHtml(meta.id) + '" data-smq-model="' + self.escapeHtml(mId) + '" data-smq-configured="' + (hasKey ? '1' : '0') + '">' +
                  '<span class="smq-item-name">' + self.escapeHtml(mId) + '</span>' +
                  (isSelected ? '<svg class="smq-check" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>' : '') +
                '</button>'
              );
            }).join('');

            const groupHtml =
              '<div class="smq-group' + (!hasKey ? ' is-unconfigured' : '') + '">' +
                '<div class="smq-group-head">' +
                  '<span class="smq-group-logo">' + (typeof getProviderLogoSvg === 'function' ? getProviderLogoSvg(meta.id, 13) : '') + '</span>' +
                  '<span class="smq-group-name">' + self.escapeHtml(provName) + '</span>' +
                  (!hasKey ? ('<span class="smq-group-badge">' + self.escapeHtml(uncfgTag) + '</span>') : '') +
                '</div>' +
                itemsHtml +
              '</div>';

            if (hasKey) configuredGroups.push(groupHtml);
            else unconfiguredGroups.push(groupHtml);
          });

          const groupsHtml = configuredGroups.concat(unconfiguredGroups);

          const settingsLbl = this.tr5({
            'zh-CN': '模型与密钥设置…',
            'zh-TW': '模型與金鑰設定…',
            'en': 'Model & API Key Settings…',
            'ja': 'モデルと API キー設定…',
            'ko': '모델 및 API 키 설정…',
            'fr': 'Paramètres des modèles…',
            'es': 'Configuración de modelos…'
          });

          menuEl.innerHTML =
            '<div class="smq-scroll">' + groupsHtml.join('') + '</div>' +
            '<div class="smq-footer">' +
              '<button type="button" class="smq-settings-btn" data-smq-open-settings="1">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' +
                '<span>' + this.escapeHtml(settingsLbl) + '</span>' +
              '</button>' +
            '</div>';

          menuEl.querySelectorAll('[data-smq-pid]').forEach(function (btn) {
            btn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const pid = btn.getAttribute('data-smq-pid');
              const mId = btn.getAttribute('data-smq-model');
              if (!pid || !mId) return;
              const meta = (typeof PROVIDERS_META !== 'undefined' && PROVIDERS_META && PROVIDERS_META[pid]) || {};
              const cfg = (AppState.providers && AppState.providers[pid]) || {};
              const hasKey = !!(meta.noKeyRequired || (cfg.apiKey && String(cfg.apiKey).trim()));

              if (!hasKey) {
                const provName = meta.id ? self.getProviderDisplayName(meta) : pid;
                self.closeStageModelQuickMenu();
                self.toast(self.tr5({
                  'zh-CN': '请先为 ' + provName + ' 配置 API Key（目标模型：' + mId + '）',
                  'zh-TW': '請先為 ' + provName + ' 設定 API Key（目標模型：' + mId + '）',
                  'en': 'Please configure an API Key for ' + provName + ' first (' + mId + ')',
                  'ja': '先に ' + provName + ' の API キーを設定してください（' + mId + '）',
                  'ko': '먼저 ' + provName + '의 API 키를 설정하세요 (' + mId + ')',
                  'fr': 'Veuillez d’abord configurer une clé API pour ' + provName + ' (' + mId + ')',
                  'es': 'Primero configura una clave API para ' + provName + ' (' + mId + ')'
                }), 'warn');
                self.openWorkspace('model', { providerId: pid, modelId: mId });
                return;
              }

              AppState.settings = Store.saveSettings({ activeProvider: pid });
              AppState.providers = Store.saveProviderConfig(pid, { model: mId });
              AppState.providerStatus = Store.hasActiveApiKey() ? 'ok' : 'unconfigured';
              self._msEditingProviderId = pid;
              self.renderStatusPills();
              self.syncStageModelQuickBtn();
              self.closeStageModelQuickMenu();
              self.toast(self.tr5({
                'zh-CN': '已切换模型：' + mId,
                'zh-TW': '已切換模型：' + mId,
                'en': 'Switched model: ' + mId,
                'ja': 'モデル切替：' + mId,
                'ko': '모델 전환: ' + mId,
                'fr': 'Modèle activé : ' + mId,
                'es': 'Modelo activo: ' + mId
              }), 'success');
            });
          });

          const openSetBtn = menuEl.querySelector('[data-smq-open-settings]');
          if (openSetBtn) {
            openSetBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              self.closeStageModelQuickMenu();
              self.openWorkspace('model');
            });
          }
        },

        toggleStageModelQuickMenu: function (anchorBtn) {
          if (!anchorBtn) return;
          let menu = document.getElementById('stageModelQuickMenu');
          if (!menu) {
            menu = document.createElement('div');
            menu.id = 'stageModelQuickMenu';
            menu.className = 'stage-model-quick-menu hidden';
            menu.setAttribute('role', 'menu');
            document.body.appendChild(menu);
          }
          const willOpen = menu.classList.contains('hidden');
          if (!willOpen) {
            this.closeStageModelQuickMenu();
            return;
          }
          this.renderStageModelQuickMenuItems(menu);
          menu.classList.remove('hidden');
          this._quickModelMenuOpen = true;
          anchorBtn.setAttribute('aria-expanded', 'true');

          const rect = anchorBtn.getBoundingClientRect();
          const menuW = Math.min(268, window.innerWidth - 24);
          const menuH = Math.min(340, menu.scrollHeight || 260);
          const leftPos = Math.max(12, Math.min(window.innerWidth - menuW - 12, Math.round(rect.left)));
          const topPos = Math.max(12, Math.round(rect.top - menuH - 8));
          menu.style.left = leftPos + 'px';
          menu.style.top = topPos + 'px';

          // Silent auto-probe for local Ollama models (refresh at most once per 45s)
          const now = Date.now();
          if (typeof LLM !== 'undefined' && typeof LLM.fetchOllamaModels === 'function' && (now - this._quickOllamaFetchedAt > 45000)) {
            this._quickOllamaFetchedAt = now;
            const oMeta = PROVIDERS_META && PROVIDERS_META.ollama;
            const oCfg = (AppState.providers && AppState.providers.ollama) || {};
            if (oMeta) {
              const self = this;
              LLM.fetchOllamaModels(oCfg.baseUrl || oMeta.defaultBaseUrl, oCfg.apiKey || '').then(function (models) {
                if (!Array.isArray(models) || !models.length) return;
                const chatModels = models.filter(function (m) {
                  return !/(embed|bge|nomic-embed|rerank|mxbai)/i.test(String(m || ''));
                });
                const list = chatModels.length ? chatModels : models;
                self._quickOllamaDetected = list.slice(0, 12);
                if (self._quickModelMenuOpen && !menu.classList.contains('hidden')) {
                  self.renderStageModelQuickMenuItems(menu);
                  const newH = Math.min(340, menu.scrollHeight || 260);
                  menu.style.top = Math.max(12, Math.round(rect.top - newH - 8)) + 'px';
                }
              }).catch(function () {});
            }
          }
        },

        _katexPromise: null,
        _mermaidPromise: null,
        _mermaidSeq: 0,

        _loadExternalScript: function (src, testFn) {
          if (testFn && testFn()) return Promise.resolve();
          return new Promise(function (resolve, reject) {
            const exist = document.querySelector('script[data-ayn-lazy="' + src + '"]');
            if (exist) {
              if (testFn && testFn()) { resolve(); return; }
              exist.addEventListener('load', () => resolve(), { once: true });
              exist.addEventListener('error', () => reject(new Error('load_failed')), { once: true });
              return;
            }
            const s = document.createElement('script');
            s.src = src;
            s.async = true;
            s.setAttribute('data-ayn-lazy', src);
            s.onload = () => resolve();
            s.onerror = () => reject(new Error('load_failed'));
            document.head.appendChild(s);
          });
        },

        _ensureKatexLoaded: function () {
          if (window.katex && window.renderMathInElement) return Promise.resolve();
          if (this._katexPromise) return this._katexPromise;
          const self = this;
          const cssHref = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
          if (!document.querySelector('link[data-ayn-lazy="katex-css"]')) {
            const lk = document.createElement('link');
            lk.rel = 'stylesheet';
            lk.href = cssHref;
            lk.setAttribute('data-ayn-lazy', 'katex-css');
            document.head.appendChild(lk);
          }
          this._katexPromise = self._loadExternalScript(
            'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js',
            () => !!window.katex
          ).then(function () {
            return self._loadExternalScript(
              'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js',
              () => !!window.renderMathInElement
            );
          }).catch(function () {
            self._katexPromise = null;
          });
          return this._katexPromise;
        },

        _ensureMermaidLoaded: function () {
          if (window.mermaid && typeof window.mermaid.render === 'function') return Promise.resolve();
          if (this._mermaidPromise) return this._mermaidPromise;
          const self = this;
          this._mermaidPromise = self._loadExternalScript(
            'https://cdn.jsdelivr.net/npm/mermaid@10.9.3/dist/mermaid.min.js',
            () => !!(window.mermaid && typeof window.mermaid.render === 'function')
          ).catch(function () {
            self._mermaidPromise = null;
          });
          return this._mermaidPromise;
        },

        openMermaidLightbox: function (svgStr, rawCode) {
          const self = this;
          let modal = document.getElementById('aynMermaidLightbox');
          if (!modal) {
            modal = document.createElement('div');
            modal.id = 'aynMermaidLightbox';
            modal.className = 'ayn-mmd-lightbox hidden';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            const dlLbl = self.tr5({ 'zh-CN': '导出 SVG', 'zh-TW': '匯出 SVG', 'en': 'Export SVG', 'ja': 'SVG 保存', 'ko': 'SVG 저장', 'fr': 'Exporter SVG', 'es': 'Exportar SVG' });
            const resetLbl = self.tr5({ 'zh-CN': '重置', 'zh-TW': '重設', 'en': 'Reset', 'ja': 'リセット', 'ko': '초기화', 'fr': 'Réinitialiser', 'es': 'Restablecer' });
            const closeLbl = self.tr5({ 'zh-CN': '关闭', 'zh-TW': '關閉', 'en': 'Close', 'ja': '閉じる', 'ko': '닫기', 'fr': 'Fermer', 'es': 'Cerrar' });
            const hintLbl = self.tr5({ 'zh-CN': '滚轮缩放 · 拖拽平移 · 双击重置 · Esc 关闭', 'zh-TW': '滾輪縮放 · 拖曳平移 · 雙擊重設 · Esc 關閉', 'en': 'Scroll to zoom · Drag to pan · Double-click to reset · Esc to close', 'ja': 'ホイールで拡大縮小 · ドラッグで移動 · Esc で閉じる', 'ko': '휠 확대/축소 · 드래그 이동 · Esc 닫기', 'fr': 'Molette pour zoomer · Glisser pour déplacer · Échap pour fermer', 'es': 'Rueda para zoom · Arrastrar para mover · Esc para cerrar' });
            modal.innerHTML =
              '<div class="ayn-mmd-lb-panel">' +
                '<div class="ayn-mmd-lb-head">' +
                  '<div class="ayn-mmd-lb-title">Mermaid <span class="ayn-mmd-lb-hint">' + self.escapeHtml(hintLbl) + '</span></div>' +
                  '<div class="ayn-mmd-lb-tools">' +
                    '<button type="button" class="ayn-mermaid-btn" data-mmd-zout="1">−</button>' +
                    '<span class="ayn-mmd-lb-pct" id="aynMmdLbPct">100%</span>' +
                    '<button type="button" class="ayn-mermaid-btn" data-mmd-zin="1">+</button>' +
                    '<button type="button" class="ayn-mermaid-btn" data-mmd-zreset="1">' + self.escapeHtml(resetLbl) + '</button>' +
                    '<button type="button" class="ayn-mermaid-btn" data-mmd-dl="1">' + self.escapeHtml(dlLbl) + '</button>' +
                    '<button type="button" class="ayn-mermaid-btn is-close" data-mmd-close="1">' + self.escapeHtml(closeLbl) + '</button>' +
                  '</div>' +
                '</div>' +
                '<div class="ayn-mmd-lb-stage" id="aynMmdLbStage">' +
                  '<div class="ayn-mmd-lb-canvas" id="aynMmdLbCanvas"></div>' +
                '</div>' +
              '</div>';
            document.body.appendChild(modal);

            modal._zoom = 1;
            modal._tx = 0;
            modal._ty = 0;
            const stage = modal.querySelector('#aynMmdLbStage');
            const canvas = modal.querySelector('#aynMmdLbCanvas');
            const pctEl = modal.querySelector('#aynMmdLbPct');

            const applyTx = function () {
              const svgEl = canvas.querySelector('svg');
              if (svgEl && modal._baseW > 0 && modal._baseH > 0) {
                svgEl.style.width = Math.round(modal._baseW * modal._zoom) + 'px';
                svgEl.style.height = Math.round(modal._baseH * modal._zoom) + 'px';
              }
              canvas.style.transform = 'translate(' + Math.round(modal._tx) + 'px, ' + Math.round(modal._ty) + 'px)';
              if (pctEl) pctEl.textContent = Math.round(modal._zoom * 100) + '%';
            };
            modal._applyTx = applyTx;

            const closeModal = function () {
              modal.classList.add('hidden');
            };
            modal._closeModal = closeModal;

            modal.addEventListener('click', function (e) {
              if (e.target === modal) closeModal();
            });
            modal.querySelector('[data-mmd-close]').addEventListener('click', closeModal);
            modal.querySelector('[data-mmd-zout]').addEventListener('click', function () {
              modal._zoom = Math.max(0.35, modal._zoom - 0.2);
              applyTx();
            });
            modal.querySelector('[data-mmd-zin]').addEventListener('click', function () {
              modal._zoom = Math.min(3.2, modal._zoom + 0.2);
              applyTx();
            });
            modal.querySelector('[data-mmd-zreset]').addEventListener('click', function () {
              modal._zoom = 1; modal._tx = 0; modal._ty = 0;
              applyTx();
            });
            modal.querySelector('[data-mmd-dl]').addEventListener('click', function () {
              const svgText = modal._currentSvg || '';
              if (!svgText) return;
              const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'ayuni-diagram-' + Date.now() + '.svg';
              a.click();
              setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (_) {} }, 1000);
            });

            stage.addEventListener('wheel', function (e) {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.14 : -0.14;
              modal._zoom = Math.max(0.35, Math.min(3.2, modal._zoom + delta));
              applyTx();
            }, { passive: false });

            stage.addEventListener('dblclick', function () {
              modal._zoom = 1; modal._tx = 0; modal._ty = 0;
              applyTx();
            });

            let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
            stage.addEventListener('pointerdown', function (e) {
              if (e.button !== 0) return;
              dragging = true;
              sx = e.clientX; sy = e.clientY;
              ox = modal._tx; oy = modal._ty;
              stage.classList.add('is-dragging');
              try { stage.setPointerCapture(e.pointerId); } catch (_) {}
            });
            stage.addEventListener('pointermove', function (e) {
              if (!dragging) return;
              modal._tx = ox + (e.clientX - sx);
              modal._ty = oy + (e.clientY - sy);
              applyTx();
            });
            const endDrag = function (e) {
              if (!dragging) return;
              dragging = false;
              stage.classList.remove('is-dragging');
              try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
            };
            stage.addEventListener('pointerup', endDrag);
            stage.addEventListener('pointercancel', endDrag);

            document.addEventListener('keydown', function (e) {
              if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
            });
          }

          modal._currentSvg = svgStr || '';
          modal._zoom = 1;
          modal._tx = 0;
          modal._ty = 0;
          const canvas = modal.querySelector('#aynMmdLbCanvas');
          if (canvas) {
            canvas.innerHTML = svgStr || '';
            const svgEl = canvas.querySelector('svg');
            if (svgEl) {
              svgEl.style.maxWidth = 'none';
              svgEl.style.maxHeight = 'none';
              const vb = (svgEl.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
              let bw = (vb.length === 4 && vb[2] > 0) ? vb[2] : (parseFloat(svgEl.getAttribute('width')) || 0);
              let bh = (vb.length === 4 && vb[3] > 0) ? vb[3] : (parseFloat(svgEl.getAttribute('height')) || 0);
              if (!bw || !bh) {
                modal.classList.remove('hidden');
                const r = svgEl.getBoundingClientRect();
                bw = r.width || 640;
                bh = r.height || 360;
              }
              modal._baseW = bw;
              modal._baseH = bh;
              svgEl.setAttribute('width', String(Math.round(bw)));
              svgEl.setAttribute('height', String(Math.round(bh)));
            }
          }
          modal.classList.remove('hidden');
          if (modal._applyTx) modal._applyTx();
        },

        enhanceStageRichContent: function (rootEl) {
          if (!rootEl) return;
          const self = this;
          const bodies = rootEl.querySelectorAll('.sd-assistant-body.md-content');
          if (!bodies.length) return;

          const mermaidTargets = [];
          bodies.forEach(function (bodyEl) {
            bodyEl.querySelectorAll('pre > code').forEach(function (codeEl) {
              if (codeEl.dataset.aynMermaidDone) return;
              const cls = String(codeEl.className || '');
              const raw = String(codeEl.textContent || '').trim();
              const isMermaid = /\blanguage-mermaid\b/i.test(cls) || /\bmermaid\b/i.test(cls)
                || (/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|mindmap|timeline)\b/.test(raw) && raw.length < 6000);
              if (!isMermaid || !raw) return;
              codeEl.dataset.aynMermaidDone = '1';
              mermaidTargets.push({ pre: codeEl.parentElement, code: raw });
            });
          });

          if (mermaidTargets.length) {
            this._ensureMermaidLoaded().then(function () {
              if (!window.mermaid || typeof window.mermaid.render !== 'function') return;
              const themeAttr = (document.documentElement.getAttribute('data-theme') || '').toLowerCase();
              const isDark = themeAttr === 'dark';
              try {
                window.mermaid.initialize({
                  startOnLoad: false,
                  securityLevel: 'strict',
                  theme: isDark ? 'dark' : 'neutral',
                  fontFamily: 'var(--font-sans, system-ui, sans-serif)'
                });
              } catch (_) {}

              const zoomLbl = self.tr5({ 'zh-CN': '放大', 'zh-TW': '放大', 'en': 'Zoom', 'ja': '拡大', 'ko': '확대', 'fr': 'Agrandir', 'es': 'Ampliar' });
              const srcLbl = self.tr5({ 'zh-CN': '源码', 'zh-TW': '原始碼', 'en': 'Source', 'ja': 'ソース', 'ko': '소스', 'fr': 'Source', 'es': 'Código' });
              const chartLbl = self.tr5({ 'zh-CN': '图表', 'zh-TW': '圖表', 'en': 'Diagram', 'ja': '図', 'ko': '다이어그램', 'fr': 'Diagramme', 'es': 'Diagrama' });
              const copyLbl = self.tr5({ 'zh-CN': '复制', 'zh-TW': '複製', 'en': 'Copy', 'ja': 'コピー', 'ko': '복사', 'fr': 'Copier', 'es': 'Copiar' });

              mermaidTargets.forEach(function (item) {
                if (!item.pre || !item.pre.parentNode) return;
                const renderId = 'ayn_mmd_' + (++self._mermaidSeq) + '_' + Math.random().toString(36).slice(2, 6);
                Promise.resolve(window.mermaid.render(renderId, item.code)).then(function (res) {
                  const svgStr = (res && typeof res === 'object') ? res.svg : String(res || '');
                  if (!svgStr || !item.pre.parentNode) return;
                  const wrap = document.createElement('div');
                  wrap.className = 'ayn-mermaid-card';
                  wrap.innerHTML =
                    '<div class="ayn-mermaid-bar">' +
                      '<span class="ayn-mermaid-tag">Mermaid</span>' +
                      '<div class="ayn-mermaid-acts">' +
                        '<button type="button" class="ayn-mermaid-btn" data-mmd-zoom="1">' + self.escapeHtml(zoomLbl) + '</button>' +
                        '<button type="button" class="ayn-mermaid-btn" data-mmd-toggle="1">' + self.escapeHtml(srcLbl) + '</button>' +
                        '<button type="button" class="ayn-mermaid-btn" data-mmd-copy="1">' + self.escapeHtml(copyLbl) + '</button>' +
                      '</div>' +
                    '</div>' +
                    '<div class="ayn-mermaid-svg">' + svgStr + '</div>' +
                    '<pre class="ayn-mermaid-src hidden"><code>' + self.escapeHtml(item.code) + '</code></pre>';
                  const svgBox = wrap.querySelector('.ayn-mermaid-svg');
                  const srcBox = wrap.querySelector('.ayn-mermaid-src');
                  const zoomBtn = wrap.querySelector('[data-mmd-zoom]');
                  const togBtn = wrap.querySelector('[data-mmd-toggle]');
                  const cpBtn = wrap.querySelector('[data-mmd-copy]');
                  if (zoomBtn) {
                    zoomBtn.addEventListener('click', function () { self.openMermaidLightbox(svgStr, item.code); });
                  }
                  if (svgBox) {
                    svgBox.title = zoomLbl;
                    svgBox.addEventListener('click', function () { self.openMermaidLightbox(svgStr, item.code); });
                  }
                  if (togBtn && svgBox && srcBox) {
                    togBtn.addEventListener('click', function () {
                      const showSrc = srcBox.classList.contains('hidden');
                      srcBox.classList.toggle('hidden', !showSrc);
                      svgBox.classList.toggle('hidden', showSrc);
                      togBtn.textContent = showSrc ? chartLbl : srcLbl;
                    });
                  }
                  if (cpBtn) {
                    cpBtn.addEventListener('click', function () {
                      if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(item.code).then(function () {
                          self.toast(self.tr5({ 'zh-CN': '已复制 Mermaid 代码', 'zh-TW': '已複製 Mermaid 程式碼', 'en': 'Copied Mermaid source', 'ja': 'コピーしました', 'ko': '복사되었습니다', 'fr': 'Copié', 'es': 'Copiado' }), 'success');
                        }).catch(function () {});
                      }
                    });
                  }
                  item.pre.parentNode.replaceChild(wrap, item.pre);
                }).catch(function () {});
              });
            });
          }

          const mathBodies = [];
          bodies.forEach(function (bodyEl) {
            if (bodyEl.dataset.aynKatexDone) return;
            const txt = bodyEl.textContent || '';
            if (/(\$\$[\s\S]+?\$\$|\$[^$\n]{1,180}\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/.test(txt)) {
              mathBodies.push(bodyEl);
            }
          });

          if (mathBodies.length) {
            this._ensureKatexLoaded().then(function () {
              if (typeof window.renderMathInElement !== 'function') return;
              mathBodies.forEach(function (bodyEl) {
                if (!bodyEl.isConnected || bodyEl.dataset.aynKatexDone) return;
                bodyEl.dataset.aynKatexDone = '1';
                try {
                  window.renderMathInElement(bodyEl, {
                    delimiters: [
                      { left: '$$', right: '$$', display: true },
                      { left: '\[', right: '\]', display: true },
                      { left: '$', right: '$', display: false },
                      { left: '\(', right: '\)', display: false }
                    ],
                    ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
                    throwOnError: false
                  });
                } catch (_) {}
              });
            });
          }
        },

        renderStageDialogueStream: function (opts) {
          const vp = document.getElementById('stageDialogueViewport');
          const scrollEl = document.getElementById('stageDialogueScroll');
          const listEl = document.getElementById('stageDialogueList');
          const overflowEl = document.getElementById('stageDialogueOverflowBar');
          const morePill = document.getElementById('stageDialogueMorePill');
          const moreText = document.getElementById('stageDialogueMoreText');
          if (!vp || !scrollEl || !listEl) return;

          this._ensureStageDialogueEvents();

          const turns = Array.isArray(AppState.turns) ? AppState.turns : [];
          const hasUserTurn = turns.some(function (x) { return x && x.role === 'user'; });
          const streaming = this._stageStreaming;
          const hasAny = !this._stageStandbyCollapsed && (hasUserTurn || !!(streaming && streaming.active));

          vp.classList.toggle('hidden', !hasAny);
          if (document.body) {
            document.body.classList.toggle('has-stage-dialogue', hasAny);
          }
          if (hasAny) {
            const _dlgBtn = document.getElementById('stageCurrentDialogBtn');
            if (_dlgBtn) _dlgBtn.classList.remove('hidden');
          }
          if (hasAny && Store.hasActiveApiKey() && AppState.sessionInputMode !== 'voice') {
            if (AppState.sessionInputMode !== 'text' || !AppState.textMode) {
              AppState.sessionInputMode = 'text';
              AppState.textMode = true;
            }
            const _ts = document.getElementById('textModeStageStack');
            if (_ts) _ts.classList.remove('hidden');
            const _cp = document.getElementById('modeChoicePair');
            if (_cp) _cp.classList.add('hidden');
          }
          if (!hasAny) {
            listEl.innerHTML = '';
            if (overflowEl) overflowEl.classList.add('hidden');
            if (morePill) morePill.classList.add('hidden');
            return;
          }

          if (moreText) {
            moreText.textContent = this.tr5({
              'zh-CN': '还有下文 · 向下滚动阅读',
              'zh-TW': '還有下文 · 向下捲動閱讀',
              'en': 'More below · Scroll to read',
              'ja': '続きを読む · 下へスクロール',
              'ko': '더 보기 · 아래로 스크롤',
              'fr': 'Suite ci-dessous · Faire défiler',
              'es': 'Más abajo · Desplaza para leer'
            });
          }

          const limit = this.STAGE_DIALOGUE_WINDOW_LIMIT || 15;
          const totalCount = turns.length;
          const hiddenCount = Math.max(0, totalCount - limit);
          const startIdx = hiddenCount;
          const visibleTurns = hiddenCount > 0 ? turns.slice(startIdx) : turns;

          const self = this;
          if (overflowEl) {
            if (hiddenCount > 0) {
              const ovLabel = this.tr5({
                'zh-CN': '已收起更早的 ' + hiddenCount + ' 条对话 · 仅可翻看最近 ' + limit + ' 条 · 查看完整记录 ↗',
                'zh-TW': '已收起較早的 ' + hiddenCount + ' 條對話 · 僅可翻看最近 ' + limit + ' 條 · 查看完整記錄 ↗',
                'en': hiddenCount + ' earlier message(s) hidden · Showing latest ' + limit + ' · View all ↗',
                'ja': '以前の ' + hiddenCount + ' 件を非表示 · 最新 ' + limit + ' 件を表示 · すべて見る ↗',
                'ko': '이전 대화 ' + hiddenCount + '개 숨김 · 최근 ' + limit + '개 표시 · 전체 보기 ↗',
                'fr': hiddenCount + ' message(s) antérieur(s) masqué(s) · ' + limit + ' derniers · Tout voir ↗',
                'es': hiddenCount + ' mensaje(s) anterior(es) oculto(s) · Últimos ' + limit + ' · Ver todo ↗'
              });
              overflowEl.innerHTML = '<button type="button" class="sd-overflow-btn" id="sdOverflowOpenBtn">' + this.escapeHtml(ovLabel) + '</button>';
              overflowEl.classList.remove('hidden');
              const ovBtn = document.getElementById('sdOverflowOpenBtn');
              if (ovBtn) {
                ovBtn.addEventListener('click', function () {
                  self.openSessionSummaryModal();
                });
              }
            } else {
              overflowEl.innerHTML = '';
              overflowEl.classList.add('hidden');
            }
          }

          const copyTip = this.tr5({ 'zh-CN': '复制', 'zh-TW': '複製', 'en': 'Copy', 'ja': 'コピー', 'ko': '복사', 'fr': 'Copier', 'es': 'Copiar' });
          const regenTip = this.tr5({ 'zh-CN': '重新生成', 'zh-TW': '重新產生', 'en': 'Regenerate', 'ja': '再生成', 'ko': '다시 생성', 'fr': 'Régénérer', 'es': 'Regenerar' });
          const editTip = this.tr5({ 'zh-CN': '编辑', 'zh-TW': '編輯', 'en': 'Edit', 'ja': '編集', 'ko': '편집', 'fr': 'Modifier', 'es': 'Editar' });
          const rowsHtml = visibleTurns.map(function (turn, vIdx) {
            if (!turn) return '';
            const realIdx = startIdx + vIdx;
            const isUser = turn.role === 'user';
            if (turn.type === 'pdf_upload' && turn.pdfDocId) {
              if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.isPurged && ArchivedDocStore.isPurged(String(turn.pdfDocId))) {
                return '';
              }
              const labelName = turn.pdfFileName || turn.text || 'document';
              const extMatch = String(labelName).match(/\.([a-z0-9]+)$/i);
              const badgeExt = extMatch ? extMatch[1].toUpperCase().slice(0, 5) : 'DOC';
              const charsTag = turn.pdfChars ? (' · ' + ayuniTr('summaryCharsUnit', { n: turn.pdfChars })) : '';
              return (
                '<div class="sd-row is-user" data-sd-idx="' + realIdx + '">' +
                  '<button type="button" class="summary-pdf-tag" data-sd-open-pdf="' + self.escapeHtml(turn.pdfDocId) + '">' +
                    '<span class="summary-pdf-pill">' + self.escapeHtml(badgeExt) + '</span>' +
                    '<span>' + self.escapeHtml(labelName + charsTag) + '</span>' +
                  '</button>' +
                '</div>'
              );
            }
            if (isUser) {
              return (
                '<div class="sd-row is-user" data-sd-idx="' + realIdx + '">' +
                  '<div class="sd-user-bubble">' + self.escapeHtml(turn.text || '') + '</div>' +
                  '<div class="sd-user-foot">' +
                    '<button type="button" class="sd-copy-btn" data-sd-edit-idx="' + realIdx + '" aria-label="' + self.escapeHtml(editTip) + '">' +
                      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
                      '<span>' + self.escapeHtml(editTip) + '</span>' +
                    '</button>' +
                  '</div>' +
                '</div>'
              );
            }
            const refBadge = turn.taskId
              ? '<button type="button" class="chat-task-ref-btn" style="margin-left:0;margin-top:6px;" data-sd-jump-task="' + self.escapeHtml(turn.taskId) + '">' +
                '<span>↗ ' + self.escapeHtml(t('taskRefLabel', { title: turn.taskTitle || t('taskDefaultTitle') })) + '</span>' +
                '</button>'
              : '';
            const bodyTextHtml = (turn.block && turn.blockOnlyFallbackText) ? '' : self.renderMarkdown(turn.text || '');
            let hasPrevUser = false;
            for (let pi = realIdx - 1; pi >= 0; pi--) {
              if (turns[pi] && turns[pi].role === 'user' && turns[pi].type !== 'pdf_upload' && String(turns[pi].text || '').trim()) {
                hasPrevUser = true;
                break;
              }
            }
            const regenBtnHtml = hasPrevUser
              ? ('<button type="button" class="sd-copy-btn" data-sd-regen-idx="' + realIdx + '" aria-label="' + self.escapeHtml(regenTip) + '">' +
                  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>' +
                  '<span>' + self.escapeHtml(regenTip) + '</span>' +
                '</button>')
              : '';
            return (
              '<div class="sd-row is-assistant" data-sd-idx="' + realIdx + '">' +
                '<div class="sd-assistant-body md-content selectable">' + bodyTextHtml + '</div>' +
                refBadge +
                '<div class="sd-msg-foot">' +
                  '<button type="button" class="sd-copy-btn" data-sd-copy-idx="' + realIdx + '" aria-label="' + self.escapeHtml(copyTip) + '">' +
                    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' +
                    '<span>' + self.escapeHtml(copyTip) + '</span>' +
                  '</button>' +
                  regenBtnHtml +
                '</div>' +
              '</div>'
            );
          }).join('');

          let liveHtml = '';
          if (streaming && streaming.active) {
            if (streaming.userText) {
              liveHtml +=
                '<div class="sd-row is-user" id="stageLiveUserRow">' +
                  '<div class="sd-user-bubble">' + this.escapeHtml(streaming.userText) + '</div>' +
                '</div>';
            }
            const liveInner = streaming.rawText
              ? (this.renderMarkdown(streaming.rawText) + '<span class="sd-stream-cursor" aria-hidden="true"></span>')
              : '<span class="ios-typing-dots" aria-label="Thinking"><span></span><span></span><span></span></span>';
            liveHtml +=
              '<div class="sd-row is-assistant' + (streaming.rawText ? '' : ' is-typing') + '" id="stageLiveStreamRow">' +
                '<div class="sd-assistant-body md-content selectable" id="stageLiveStreamBody">' + liveInner + '</div>' +
              '</div>';
          }

          listEl.innerHTML = rowsHtml + liveHtml;

          // Bind media, interactive ayn-ui blocks, copy buttons, PDF & task jumps
          if (this.bindBubbleMediaEvents) this.bindBubbleMediaEvents(listEl);

          if (typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.renderTurnBlock) {
            visibleTurns.forEach(function (trn, vIdx) {
              if (!trn || !trn.block) return;
              const realIdx = startIdx + vIdx;
              const rowNode = listEl.querySelector('[data-sd-idx="' + realIdx + '"]');
              const bodyNode = rowNode ? rowNode.querySelector('.sd-assistant-body') : null;
              if (!bodyNode) return;
              const blkNode = AyuniBlocksBridge.renderTurnBlock(trn);
              if (blkNode) bodyNode.appendChild(blkNode);
            });
          }

          listEl.querySelectorAll('[data-sd-copy-idx]').forEach(function (cpBtn) {
            cpBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const item = turns[Number(cpBtn.getAttribute('data-sd-copy-idx'))];
              if (!item || !navigator.clipboard || !navigator.clipboard.writeText) return;
              navigator.clipboard.writeText(String(item.text || '')).then(function () {
                self.toast(self.tr5({ 'zh-CN': '已复制消息', 'zh-TW': '已複製訊息', 'en': 'Copied', 'ja': 'コピーしました', 'ko': '복사되었습니다', 'fr': 'Copié', 'es': 'Copiado' }), 'success');
              }).catch(function () {});
            });
          });

          listEl.querySelectorAll('[data-sd-regen-idx]').forEach(function (rgBtn) {
            rgBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              self.regenerateStageTurn(Number(rgBtn.getAttribute('data-sd-regen-idx')));
            });
          });

          listEl.querySelectorAll('[data-sd-edit-idx]').forEach(function (edBtn) {
            edBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const idx = Number(edBtn.getAttribute('data-sd-edit-idx'));
              const rowNode = edBtn.closest('.sd-row.is-user');
              self.openStageUserEdit(idx, rowNode);
            });
          });

          listEl.querySelectorAll('[data-sd-open-pdf]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const targetDocId = btn.getAttribute('data-sd-open-pdf');
              if (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.openDocById === 'function') {
                self.switchOsSpace('reader');
                UnifiedStudio.openDocById(targetDocId);
              } else if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.openById) {
                WorkModePdfReader.openById(targetDocId);
              }
            });
          });

          listEl.querySelectorAll('[data-sd-jump-task]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const targetTaskId = btn.getAttribute('data-sd-jump-task');
              if (typeof TaskBrain !== 'undefined') {
                if (typeof TaskBrain.openTaskRef === 'function') TaskBrain.openTaskRef(targetTaskId);
                else if (typeof TaskBrain.openResultWindow === 'function') TaskBrain.openResultWindow(targetTaskId);
              }
            });
          });

          this.enhanceStageRichContent(listEl);

          // Scroll positioning: head-anchor long latest assistant reply (Plan B), else scroll to bottom
          requestAnimationFrame(function () {
            const lastRow = listEl.lastElementChild;
            const preserveHead = !!(opts && opts.preserveHeadOfLast) && lastRow && lastRow.classList.contains('is-assistant');
            const maxInlineH = Math.max(180, scrollEl.clientHeight * 0.78);
            if (preserveHead && lastRow.offsetHeight > maxInlineH) {
              scrollEl.scrollTop = Math.max(0, lastRow.offsetTop - 12);
              if (morePill) {
                const distToBottom = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
                morePill.classList.toggle('hidden', distToBottom <= 24);
              }
            } else {
              scrollEl.scrollTop = scrollEl.scrollHeight;
              if (morePill) morePill.classList.add('hidden');
            }
            self.syncStageDialogueMasks();
          });
        },

        updateChatHistoryBadge: function (opts) {
          const badge = document.getElementById('chatHistoryCountBadge');
          const btn = document.getElementById('openChatHistoryBtn');
          const turns = Array.isArray(AppState.turns) ? AppState.turns : [];
          const userCount = turns.filter(function (x) { return x && x.role === 'user'; }).length;
          if (badge) {
            if (userCount > 0) {
              badge.textContent = String(userCount);
              badge.classList.remove('hidden');
            } else {
              badge.classList.add('hidden');
            }
          }
          if (btn) {
            btn.classList.toggle('has-unread', userCount > 0);
          }
          const stageDlgBtn = document.getElementById('stageCurrentDialogBtn');
          const stageDlgTxt = document.getElementById('stageCurrentDialogText');
          const winLimit = this.STAGE_DIALOGUE_WINDOW_LIMIT || 15;
          const isStreamingNow = !!(this._stageStreaming && this._stageStreaming.active);
          const inStageDialogue = !!(document.body && document.body.classList.contains('has-stage-dialogue')) || isStreamingNow;
          const displayCount = Math.max(turns.length, isStreamingNow ? 1 : 0);
          const hasOverflow = turns.length > winLimit;
          if (stageDlgBtn) {
            stageDlgBtn.classList.toggle('hidden', !(inStageDialogue || userCount > 0));
            stageDlgBtn.classList.toggle('has-overflow', hasOverflow);
            if (stageDlgTxt) {
              const baseDlgLabel = this.tr5({ 'zh-CN': '当前对话', 'zh-TW': '目前對話', 'en': 'Current Dialog', 'ja': '現在の会話', 'ko': '현재 대화', 'fr': 'Dialogue actif', 'es': 'Diálogo actual' });
              if (hasOverflow) {
                const suffix = this.tr5({
                  'zh-CN': ' · 首页近 ' + winLimit + ' 条',
                  'zh-TW': ' · 首頁近 ' + winLimit + ' 條',
                  'en': ' · latest ' + winLimit,
                  'ja': ' · 最新 ' + winLimit + ' 件',
                  'ko': ' · 최근 ' + winLimit + '개',
                  'fr': ' · ' + winLimit + ' derniers',
                  'es': ' · últimos ' + winLimit
                });
                stageDlgTxt.textContent = baseDlgLabel + ' (' + displayCount + suffix + ')';
              } else {
                stageDlgTxt.textContent = baseDlgLabel + ' (' + displayCount + ')';
              }
            }
          }
          if (!(opts && opts.skipStreamRender) && typeof this.renderStageDialogueStream === 'function' && !(this._stageStreaming && this._stageStreaming.active)) {
            this.renderStageDialogueStream({ preserveHeadOfLast: true });
          }
        },

        syncComplianceFooterHeight: function () {
          const footer = document.getElementById('complianceFooterBar');
          const h = footer ? Math.max(24, Math.round(footer.getBoundingClientRect().height || 30)) : 30;
          document.documentElement.style.setProperty('--compliance-footer-h', h + 'px');
        },

        renderWorkModeUI: function () {
          const active = !!AppState.workMode;
          if (document.body) {
            document.body.classList.toggle('is-work-mode', active);
          }
          this.syncComplianceFooterHeight();
          const stageUploadBtn = document.getElementById('stageUploadDocBtn');
          const capsuleEl = document.getElementById('textSessionCapsule');
          const mainRowEl = document.querySelector('.stage-main-row');
          const isTextModeNow = !!(AppState.textMode || AppState.sessionInputMode === 'text');
          const voiceWrapEl = document.getElementById('voiceSessionWrap');
          const voiceMainBtnEl = document.getElementById('voiceSessionMainBtn');
          const isVoiceModeNow = !!(AppState.sessionInputMode === 'voice');
          if (stageUploadBtn) {
            stageUploadBtn.classList.toggle('hidden', !(isTextModeNow || isVoiceModeNow || active));
            stageUploadBtn.style.position = '';
            stageUploadBtn.style.left = '';
            stageUploadBtn.style.top = '';
            stageUploadBtn.style.transform = '';
            if (isTextModeNow && capsuleEl) {
              const targetSlot = capsuleEl.querySelector('.composer-actions-left') || capsuleEl;
              if (stageUploadBtn.parentElement !== targetSlot) {
                targetSlot.appendChild(stageUploadBtn);
              }
            } else if (isVoiceModeNow && voiceWrapEl && voiceMainBtnEl) {
              if (stageUploadBtn.parentElement !== voiceWrapEl || stageUploadBtn.previousElementSibling !== voiceMainBtnEl) {
                voiceWrapEl.appendChild(stageUploadBtn);
              }
              stageUploadBtn.style.position = 'absolute';
              stageUploadBtn.style.left = 'calc(100% + 10px)';
              stageUploadBtn.style.top = '50%';
              stageUploadBtn.style.transform = 'translateY(-50%)';
            } else if (mainRowEl) {
              if (stageUploadBtn.parentElement !== mainRowEl || mainRowEl.firstElementChild !== stageUploadBtn) {
                mainRowEl.insertBefore(stageUploadBtn, mainRowEl.firstElementChild);
              }
            }
          }
        },

        renderStateUI: function () {
          if (document.body && typeof AppState !== 'undefined') {
            const inVoice = !!(AppState.settings && AppState.settings.alwaysListen) || AppState.sessionInputMode === 'voice';
            const inText = !!AppState.textMode || AppState.sessionInputMode === 'text';
            const hasUserTurn = Array.isArray(AppState.turns) && AppState.turns.some(function (x) { return x && x.role === 'user'; });
            const isLive = inVoice || inText || (hasUserTurn && AppState.sessionInputMode !== 'none');
            document.body.classList.toggle('is-session-live', isLive);
            document.body.classList.toggle('is-session-voice', inVoice);
            document.body.classList.toggle('is-session-text', inText && !inVoice);
            document.body.dataset.convState = String(AppState.convState || 'idle');
          }
          const dot = document.getElementById('stateDot');
          const label = document.getElementById('stateLabel');
          const masterBtn = document.getElementById('masterListenBtn');
          const masterIcon = document.getElementById('masterBtnIcon');
          const masterLabel = document.getElementById('masterBtnLabel');

          const hasKey = Store.hasActiveApiKey();
          const voiceFeatureOn = this.isVoiceFeatureEnabled();
          if (!voiceFeatureOn && AppState.sessionInputMode === 'voice') {
            AppState.sessionInputMode = '';
          }
          const _hasStageDlgNow = !!(document.body && document.body.classList.contains('has-stage-dialogue'));
          const isVoiceLocked = voiceFeatureOn && hasKey && AppState.sessionInputMode === 'voice';
          // Homepage composer is directly ready whenever !isVoiceLocked; auto-activate text mode & light up orb
          const isTextLocked = hasKey && !isVoiceLocked;
          if (isTextLocked && (AppState.sessionInputMode !== 'text' || !AppState.textMode)) {
            AppState.sessionInputMode = 'text';
            AppState.textMode = true;
          }
          const listeningOn = voiceFeatureOn && hasKey && !isTextLocked && !!AppState.settings.alwaysListen;

          const choicePair = document.getElementById('modeChoicePair');
          const voiceWrap = document.getElementById('voiceSessionWrap');
          const voiceMainBtn = document.getElementById('voiceSessionMainBtn');
          const voiceMainIcon = document.getElementById('voiceSessionMainIcon');
          const voiceMainLabel = document.getElementById('voiceSessionMainLabel');
          const textStack = document.getElementById('textModeStageStack');
          const capsuleEl = document.getElementById('textSessionCapsule');
          const uploadBtnEl = document.getElementById('stageUploadDocBtn');
          const textWorkHoldEl = document.getElementById('textCapsuleWorkHoldBtn');
          const workHoldLabel = document.getElementById('textCapsuleWorkLabel');

          const inLockedSession = hasKey && (isVoiceLocked || isTextLocked);
          const galleryHeadline = document.getElementById('stageGalleryHeadline');
          if (galleryHeadline) {
            galleryHeadline.classList.add('hidden');
          }
          const statusWrapEl = document.querySelector('.stage-status-wrap');
          if (statusWrapEl) {
            const quietIdle = hasKey && AppState.convState === 'idle' && !AppState.workMode;
            statusWrapEl.classList.toggle('is-idle-quiet', quietIdle);
          }
          if (masterBtn) {
            masterBtn.classList.remove('hidden');
            masterBtn.disabled = !voiceFeatureOn;
            masterBtn.setAttribute('aria-disabled', String(!voiceFeatureOn));
            masterBtn.classList.toggle('is-voice-disabled', !voiceFeatureOn);
            if (!voiceFeatureOn) {
              const _vb = (typeof this.getLangBucket5 === 'function') ? this.getLangBucket5() : 'en';
              const _vTip = {
                'zh-CN': '语音功能暂已禁用',
                'zh-TW': '語音功能暫已停用',
                'en': 'Voice chat is currently disabled',
                'ja': '音声チャットは現在無効です',
                'ko': '음성 대화는 현재 비활성화되어 있습니다',
                'fr': 'Le chat vocal est actuellement désactivé',
                'es': 'El chat de voz está desactivado actualmente'
              }[_vb] || 'Voice chat is currently disabled';
              masterBtn.setAttribute('title', _vTip);
            } else {
              masterBtn.removeAttribute('title');
            }
          }
          const hasStageDlg = !!(document.body && document.body.classList.contains('has-stage-dialogue'));
          // Direct-ready desktop tool UX: keep composer directly accessible whenever not in voice mode
          const keepTextComposerVisible = !isVoiceLocked;
          if (choicePair) {
            choicePair.classList.toggle('hidden', true);
          }
          if (voiceWrap) {
            voiceWrap.classList.toggle('hidden', !isVoiceLocked);
          }
          if (textStack) {
            textStack.classList.toggle('hidden', !keepTextComposerVisible);
          }
          if (uploadBtnEl) {
            uploadBtnEl.classList.toggle('hidden', !(keepTextComposerVisible || isVoiceLocked || AppState.workMode));
            uploadBtnEl.style.position = '';
            uploadBtnEl.style.left = '';
            uploadBtnEl.style.top = '';
            uploadBtnEl.style.transform = '';
            if (keepTextComposerVisible && capsuleEl) {
              const targetSlot = capsuleEl.querySelector('.composer-actions-left') || capsuleEl;
              if (uploadBtnEl.parentElement !== targetSlot) {
                targetSlot.appendChild(uploadBtnEl);
              }
            } else if (isVoiceLocked && voiceWrap && voiceMainBtn) {
              if (uploadBtnEl.parentElement !== voiceWrap || uploadBtnEl.previousElementSibling !== voiceMainBtn) {
                voiceWrap.appendChild(uploadBtnEl);
              }
              uploadBtnEl.style.position = 'absolute';
              uploadBtnEl.style.left = 'calc(100% + 10px)';
              uploadBtnEl.style.top = '50%';
              uploadBtnEl.style.transform = 'translateY(-50%)';
            } else if (!isTextLocked && choicePair && choicePair.parentElement) {
              const rowEl = choicePair.parentElement;
              if (uploadBtnEl.parentElement !== rowEl || rowEl.firstElementChild !== uploadBtnEl) {
                rowEl.insertBefore(uploadBtnEl, rowEl.firstElementChild);
              }
            }
          }
          if (voiceMainBtn && voiceMainIcon && voiceMainLabel) {
            voiceMainBtn.classList.toggle('is-active', listeningOn);
            voiceMainBtn.classList.toggle('is-paused', !listeningOn);
            voiceMainBtn.setAttribute('aria-pressed', String(listeningOn));
            if (listeningOn) {
              voiceMainIcon.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M15 5v14M9 5v14"/></svg>';
              voiceMainLabel.textContent = AppState.workMode ? t('voiceWorkListening') : t('masterPause');
            } else {
              voiceMainIcon.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';
              voiceMainLabel.textContent = AppState.workMode ? t('voiceWorkPaused') : t('masterStart');
            }
          }
          if (textWorkHoldEl) {
            textWorkHoldEl.classList.remove('hidden');
          }
          if (workHoldLabel && (!workHoldLabel.textContent || workHoldLabel.textContent === t('textWorkHoldEnter'))) {
            workHoldLabel.textContent = t('modeChatShort');
          }
          const isReaderFloatingBusy = (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.isFloatingBusy === 'function' && UnifiedStudio.isFloatingBusy());
          const isBotReplyingInText = (isTextLocked && (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking')) || isReaderFloatingBusy;
          const tInp = document.getElementById('textSessionInput');
          const tSend = document.getElementById('textSessionSendBtn');
          const pInp = document.getElementById('pdfTextSelectionInput');
          const pSend = document.getElementById('pdfTextSelectionSendBtn');
          if (tInp) {
            tInp.disabled = !!isBotReplyingInText;
            tInp.placeholder = isBotReplyingInText ? this.getShortBusyPlaceholder() : this.getShortComposerPlaceholder();
          }
          if (tSend) {
            const isStageGenerating = isTextLocked && (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking');
            tSend.classList.toggle('is-stop-mode', !!isStageGenerating);
            if (isStageGenerating) {
              tSend.disabled = false;
              const stopLbl = this.tr5({ 'zh-CN': '停止生成', 'zh-TW': '停止產生', 'en': 'Stop', 'ja': '停止', 'ko': '중지', 'fr': 'Arrêter', 'es': 'Detener' });
              tSend.setAttribute('aria-label', stopLbl);
              tSend.setAttribute('data-tip', stopLbl);
              tSend.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2.5"/></svg>';
            } else {
              tSend.disabled = !!isReaderFloatingBusy;
              const sendLbl = t('textSendBtn');
              tSend.setAttribute('aria-label', sendLbl);
              tSend.setAttribute('data-tip', sendLbl);
              tSend.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>';
            }
          }
          const tMic = document.getElementById('textSessionMicBtn');
          if (tMic) {
            tMic.disabled = !!isBotReplyingInText;
            if (isBotReplyingInText && typeof this.stopComposerDictation === 'function') {
              this.stopComposerDictation(true);
            }
          }
          if (pInp) {
            pInp.disabled = !!isBotReplyingInText;
            pInp.placeholder = isBotReplyingInText ? t('textInputBusyPlaceholder') : t('pdfTextAskPlaceholder');
          }
          if (pSend) pSend.disabled = !!isBotReplyingInText;
          const fsInp = document.getElementById('pdfFsTextInput');
          const fsSend = document.getElementById('pdfFsTextSendBtn');
          if (fsInp) {
            fsInp.disabled = !!isBotReplyingInText;
            fsInp.placeholder = isBotReplyingInText ? t('textInputBusyPlaceholder') : t('pdfFsTextPlaceholder');
          }
          if (fsSend) fsSend.disabled = !!isBotReplyingInText;
          if (isTextLocked && !isBotReplyingInText && tInp && document.activeElement !== tInp) {
            const wsOpen = !document.getElementById('workspaceModal')?.classList.contains('hidden');
            const sumOpen = !document.getElementById('sessionSummaryModal')?.classList.contains('hidden');
            const pdfOpen = !document.getElementById('pdfReaderModal')?.classList.contains('hidden');
            const lockOpen = !document.getElementById('lockScreenModal')?.classList.contains('hidden');
            if (!wsOpen && !sumOpen && !pdfOpen && !lockOpen && AppState.settings.onboarded) {
              setTimeout(function () { try { if (!tInp.disabled) tInp.focus(); } catch (e) {} }, 25);
            }
          }
          const micOffSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';
          if (!hasKey) {
            if (orb) orb.setMuted(true); if (pdfReaderOrb) pdfReaderOrb.setMuted(true);
            if (masterBtn) {
              masterBtn.classList.remove('is-active', 'is-paused');
              if (!voiceFeatureOn) {
                masterBtn.classList.remove('is-locked');
                masterBtn.setAttribute('aria-pressed', 'false');
                if (masterIcon) masterIcon.innerHTML = micOffSvg;
                if (masterLabel) masterLabel.textContent = t('masterStart');
              } else {
                masterBtn.classList.add('is-locked');
                masterBtn.setAttribute('aria-pressed', 'false');
                if (masterIcon) {
                  masterIcon.innerHTML =
                    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
                    '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>' +
                    '</svg>';
                }
                if (masterLabel) masterLabel.textContent = t('masterNeedKey');
              }
            }
            if (dot) dot.className = 'dot dot-amber';
            if (label) label.textContent = t('stateNoKey');
            this.setSubHint(t('hintNoKey'));
            return;
          }

          if (isTextLocked) {
            if (typeof orb !== 'undefined' && orb && typeof orb.setMuted === 'function') orb.setMuted(false);
            if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb && typeof pdfReaderOrb.setMuted === 'function') pdfReaderOrb.setMuted(false);
          }

          if (masterBtn) {
            masterBtn.classList.remove('is-locked');
            if (!voiceFeatureOn) {
              masterBtn.classList.remove('is-active', 'is-paused');
              masterBtn.setAttribute('aria-pressed', 'false');
              if (masterIcon) masterIcon.innerHTML = micOffSvg;
              if (masterLabel) masterLabel.textContent = t('masterStart');
            } else {
              masterBtn.classList.toggle('is-active', listeningOn);
              masterBtn.classList.toggle('is-paused', !listeningOn);
              masterBtn.setAttribute('aria-pressed', String(listeningOn));

              if (AppState.workMode) {
                if (masterIcon) masterIcon.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>';
                if (masterLabel) masterLabel.textContent = t('workModeBtn');
              } else if (listeningOn) {
                if (masterIcon) masterIcon.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M15 5v14M9 5v14"/></svg>';
                if (masterLabel) masterLabel.textContent = t('masterPause');
              } else {
                if (masterIcon) masterIcon.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';
                if (masterLabel) masterLabel.textContent = t('masterStart');
              }
            }
          }

          if (isTextLocked) {
            const silentLabel = AppState.workMode ? t('stateTextSilentWork') : t('stateTextSilent');
            const silentHint = AppState.workMode ? t('hintTextSilentWork') : t('hintTextSilent');
            dot.className = AppState.workMode ? 'dot dot-sky' : 'dot dot-mint';
            label.textContent = (AppState.convState === 'thinking' || isReaderFloatingBusy) ? t('stateThinking') : silentLabel;
            this.setSubHint(silentHint);
            return;
          }

          if (!listeningOn && AppState.convState === 'idle') {
            dot.className = 'dot dot-muted';
            label.textContent = t('statePaused');
            this.setSubHint(t('hintPaused'));
            return;
          }

          const map = {
            idle: { dot: 'dot-mint', text: t('stateIdle'), hint: t('hintIdle') },
            listening: { dot: 'dot-mint pulse-dot', text: t('stateListening'), hint: t('hintListening') },
            thinking: { dot: 'dot-sky pulse-dot', text: t('stateThinking'), hint: t('hintThinking') },
            speaking: { dot: 'dot-mint pulse-dot', text: t('stateSpeaking'), hint: t('hintSpeaking') }
          };
          const info = map[AppState.convState] || map.idle;
          dot.className = 'dot ' + info.dot;
          label.textContent = info.text;
          this.setSubHint(info.hint);
          const upBtn = document.getElementById('stageUploadDocBtn');
          if (upBtn) {
            const _showUp = !!(AppState.textMode || AppState.sessionInputMode === 'text' || AppState.sessionInputMode === 'voice' || AppState.workMode);
            upBtn.classList.toggle('hidden', !_showUp);
          }
        },

        updateIdleArchivePrompt: function () {
          if (typeof StageTaskSlot !== 'undefined') StageTaskSlot.sync(Date.now());
          const wrap = document.getElementById('stopArchiveWrap');
          if (wrap) wrap.classList.add('hidden');
          return;
          const roundsEl = document.getElementById('stopArchiveRounds');
          const countdownEl = document.getElementById('autoArchiveCountdown');
          if (!wrap) return;

          const hasTurns = (typeof Conversation !== 'undefined' && Conversation.hasUserConversation)
            ? Conversation.hasUserConversation(AppState.turns)
            : (AppState.turns.length >= 2);
          const isIdle = AppState.convState === 'idle';
          if (!hasTurns || !isIdle || !AppState.lastTurnAt) {
            wrap.classList.add('hidden');
            return;
          }

          const elapsedSec = Math.floor((Date.now() - AppState.lastTurnAt) / 1000);
          if (elapsedSec < IDLE_PROMPT_SECONDS) {
            wrap.classList.add('hidden');
            return;
          }

          const remain = Math.max(0, getEffectiveAutoArchiveSeconds() - elapsedSec);
          const min = Math.floor(remain / 60);
          const sec = remain % 60;
          const rounds = Math.floor(AppState.turns.length / 2);

          wrap.classList.remove('hidden');
          roundsEl.textContent = t('roundsChip', { n: rounds });
          countdownEl.textContent = t('autoArchiveCountdown', { m: min, s: String(sec).padStart(2, '0') });
        },

        /* ---------- 欢迎页与 4 步极简单任务引导 ---------- */
        _welcomePreviewMode: false,
        _welcomeOpenedFromLock: false,

        openWelcome: function (previewMode) {
          const lockEl = document.getElementById('lockScreenModal');
          const isLockedNow = !!(
            (typeof LockScreen !== 'undefined' && LockScreen.locked) ||
            (lockEl && !lockEl.classList.contains('hidden'))
          );
          const isReturning = !!(previewMode || isLockedNow || (AppState && AppState.settings && AppState.settings.onboarded));
          this._welcomePreviewMode = isReturning;
          this._welcomeOpenedFromLock = isLockedNow;

          // Temporarily hide #lockScreenModal while previewing Welcome Screen so it never
          // fights z-index with #welcomeScreen or steals focus; LockScreen.locked stays true.
          if (isLockedNow && lockEl) {
            const pwdInp = document.getElementById('lockUnlockInput');
            if (pwdInp && typeof pwdInp.blur === 'function') {
              try { pwdInp.blur(); } catch (_) {}
            }
            lockEl.classList.add('hidden');
          }

          const ws = document.getElementById('welcomeScreen');
          if (ws) {
            ws.classList.toggle('is-above-lock', isLockedNow);
            ws.classList.remove('hidden');
          }
          const onb = document.getElementById('onboardingModal');
          if (onb) onb.classList.add('hidden');
          const backBtn = document.getElementById('welcomeBackBtn');
          if (backBtn) backBtn.classList.toggle('hidden', !isReturning);
          const backLbl = document.getElementById('welcomeBackBtnLabel');
          if (backLbl) {
            backLbl.textContent = isLockedNow ? ayuniTr('welBackToLock') : ayuniTr('welBackBtn');
          }
          const startBtn = document.getElementById('welcomeStartBtn');
          if (startBtn) {
            startBtn.textContent = isLockedNow
              ? ayuniTr('welBackToLock')
              : (isReturning ? ayuniTr('welReturnWorkspace') : ayuniTr('welStartWeb'));
          }
          const qrPop = document.getElementById('welcomeQrPopover');
          if (qrPop) qrPop.classList.add('hidden');
          this.syncWelcomeSkinButtons();
          this.renderWelcomeDownloads();
          if (welcomeOrb) {
            welcomeOrb.resize();
            welcomeOrb.start();
          }
        },

        closeWelcome: function () {
          const returnToLock = !!(this._welcomeOpenedFromLock || (typeof LockScreen !== 'undefined' && LockScreen.locked));
          const ws = document.getElementById('welcomeScreen');
          if (ws) {
            ws.classList.add('hidden');
            ws.classList.remove('is-above-lock');
          }
          const qrPop = document.getElementById('welcomeQrPopover');
          if (qrPop) qrPop.classList.add('hidden');
          if (welcomeOrb) welcomeOrb.stop();
          this._welcomePreviewMode = false;
          this._welcomeOpenedFromLock = false;

          if (returnToLock) {
            const lockEl = document.getElementById('lockScreenModal');
            if (lockEl) lockEl.classList.remove('hidden');
            const pwdInp = document.getElementById('lockUnlockInput');
            if (pwdInp) setTimeout(function () { pwdInp.focus(); }, 40);
          }
        },

        syncWelcomeSkinButtons: function () {
          const _rawCur = document.documentElement.getAttribute('data-theme');
          const cur = (_rawCur === 'dark' || _rawCur === 'light' || _rawCur === 'mono') ? _rawCur : 'mono';
          document.querySelectorAll('#welcomeSkinSwitcher [data-wel-theme]').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.getAttribute('data-wel-theme') === cur);
          });
          document.querySelectorAll('[data-os-theme]').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.getAttribute('data-os-theme') === cur);
          });
        },

        renderWelcomeDownloads: function () {
          const sec = document.getElementById('welcomeDownloadSection');
          if (sec) sec.classList.add('hidden');
          const mobBox = document.getElementById('mobDownloadBtns');
          if (mobBox) mobBox.innerHTML = '';
        },

        openOnboarding: function (resetProgress) {
          document.getElementById('welcomeScreen').classList.add('hidden');
          if (welcomeOrb) welcomeOrb.stop();
          if (resetProgress) {
            AppState.onboardingStep = 0;
          }
          AppState.onboardingProviderId = AppState.settings.activeProvider || 'gemini';
          document.getElementById('onboardingModal').classList.remove('hidden');
          this.renderOnboardingStep();
        },

        finishOnboarding: function () {
          try { stt.stop(); } catch (e) { /* 忽略 */ }
          try { meter.stop(); } catch (e) { /* 忽略 */ }
          document.getElementById('onboardingModal').classList.add('hidden');
          AppState.settings = Store.saveSettings({ onboarded: true, personaLocked: true, voiceLocked: true });
          PersonaManager.start();
          const persona = getPersonaMeta();
          Logger.info('ui', 'Ayn 初始引导完成，个性已锁定', {
            persona: persona.id,
            bargeIn: persona.bargeIn,
            bargeBias: persona.bargeBias,
            patienceMs: persona.patienceMs,
            provider: AppState.settings.activeProvider,
            hasApiKey: Store.hasActiveApiKey(),
            language: AppState.settings.language
          });
          this.renderStatusPills();
          this.renderVoiceAndPersonaTab();
          this.renderModelTab();
          if (orb) {
            orb.resize();
            orb.start();
          }

          if (AppState.settings.alwaysListen) {
            AppState.settings = Store.saveSettings({ alwaysListen: false });
          }
          Conversation.enforceApiKeyGate();
        },

        renderOnboardingStep: function () {
          const self = this;
          const step = Math.max(0, Math.min(1, Number(AppState.onboardingStep) || 0));
          AppState.onboardingStep = step;
          const body = document.getElementById('onboardBody');
          const pageEl = document.getElementById('obPageIndicator');
          const prevBtn = document.getElementById('obPrevBtn');
          const skipBtn = document.getElementById('obSkipBtn');
          const nextBtn = document.getElementById('obNextBtn');

          AppState.settings = Store.saveSettings({ persona: 'friendly_concise', personaLocked: true });
          const totalSteps = 2;
          pageEl.textContent = (step + 1) + ' / ' + totalSteps;
          prevBtn.textContent = t('obPrevBtn');
          skipBtn.textContent = t('obSkipBtn');
          prevBtn.classList.toggle('hidden', step === 0);
          skipBtn.classList.toggle('hidden', step !== 1);
          nextBtn.textContent = step === (totalSteps - 1) ? t('obFinishBtn') : t('obNextBtn');

          if (step === 0) {
            const curTheme = document.documentElement.getAttribute('data-theme') || 'mono';
            const esc = this.escapeHtml.bind(this);
            const skins = [
              { id: 'light', label: ayuniTr('ob2SkinLight') || 'Light', bg: '#FFFFFF', fg: '#0B7F58', border: 'rgba(17,24,39,0.12)' },
              { id: 'mono',  label: ayuniTr('ob2SkinMono'),  bg: '#F7F6F2', fg: '#141413', border: 'rgba(20,20,19,0.14)' },
              { id: 'dark',  label: ayuniTr('ob2SkinDark'),  bg: '#171F2A', fg: '#34D399', border: 'rgba(255,255,255,0.18)' }
            ];
            const logoSvg = function (col) {
              return '<svg width="40" height="40" viewBox="0 0 128 128" fill="none" aria-hidden="true">' +
                '<path d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="' + col + '" stroke-width="9.74" stroke-linecap="round"/>' +
                '<ellipse cx="43.44" cy="86.72" rx="5.51" ry="10.03" transform="rotate(-13.5 43.44 86.72)" fill="' + col + '"/>' +
                '<ellipse cx="77.77" cy="86.72" rx="5.51" ry="10.03" transform="rotate(13.5 77.77 86.72)" fill="' + col + '"/>' +
              '</svg>';
            };
            const cardsHtml = skins.map(function (sk) {
              const active = sk.id === ((curTheme === 'dark' || curTheme === 'light' || curTheme === 'mono') ? curTheme : 'mono');
              const txtCol = sk.id === 'dark' ? '#F1F5F9' : '#141413';
              return (
                '<button type="button" class="ob-skin-card' + (active ? ' is-active' : '') + '" data-ob-skin="' + sk.id + '" style="background:' + sk.bg + ';border-color:' + sk.border + ';">' +
                  logoSvg(sk.fg) +
                  '<span class="ob-skin-card-label" style="color:' + txtCol + ';">' + esc(sk.label) + '</span>' +
                '</button>'
              );
            }).join('');

            const langOptions = (typeof SUPPORTED_LANGS !== 'undefined' ? SUPPORTED_LANGS : [
              { code: 'zh-CN', label: '简体中文' },
              { code: 'zh-TW', label: '繁體中文' },
              { code: 'en-US', label: 'English' },
              { code: 'ja-JP', label: '日本語' },
              { code: 'ko-KR', label: '한국어' }
            ]).map(function (l) {
              const sel = (l.code === getLangCode()) ? ' selected' : '';
              return '<option value="' + esc(l.code) + '"' + sel + '>' + esc(l.label) + '</option>';
            }).join('');

            body.innerHTML =
              '<div>' +
                '<h2 class="onboard-title">' + esc(ayuniTr('ob2Step1Title')) + '</h2>' +
                '<p class="onboard-desc">' + esc(ayuniTr('ob2Step1Desc')) + '</p>' +
              '</div>' +
              '<div class="ob-skin-grid">' + cardsHtml + '</div>' +
              '<div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">' +
                '<label for="obLangSelect" style="font-size:12px;color:var(--text-secondary);">' + esc(ayuniTr('ob2LangLabel')) + '</label>' +
                '<select id="obLangSelect" class="field-select">' + langOptions + '</select>' +
              '</div>';

            body.querySelectorAll('[data-ob-skin]').forEach(function (btn) {
              btn.addEventListener('click', function () {
                const th = btn.getAttribute('data-ob-skin');
                if (!th) return;
                try { window.localStorage.setItem('ayn_preferred_theme_v1', th); } catch (_) {}
                AppState.settings = Store.saveSettings({ theme: th });
                document.documentElement.setAttribute('data-theme', th);
                if (document.body) document.body.setAttribute('data-theme', th);
                if (typeof AynAppearanceStore !== 'undefined' && AynAppearanceStore.update) {
                  AynAppearanceStore.update({ theme: th });
                }
                const skinSel = document.getElementById('topSkinSelect');
                if (skinSel) skinSel.value = th;
                if (typeof syncAyuniFaviconAndSlots === 'function') {
                  try { syncAyuniFaviconAndSlots(); } catch (_) {}
                }
                self.syncWelcomeSkinButtons();
                body.querySelectorAll('[data-ob-skin]').forEach(function (b) {
                  b.classList.toggle('is-active', b === btn);
                });
              });
            });

            const obLangSel = document.getElementById('obLangSelect');
            if (obLangSel) {
              obLangSel.addEventListener('change', function () {
                self.applyLanguage(obLangSel.value, true);
                self.renderOnboardingStep();
              });
            }
            return;
          }

          // Step 2 / 2: Minimalist Provider & API Key Setup (Advanced collapsed)
          const pId = AppState.onboardingProviderId || 'gemini';
          const pInfo = getLocalizedProviderInfo(pId);
          const meta = pInfo.meta;
          const cfg = AppState.providers[pId] || { apiKey: '', model: meta.defaultModel, baseUrl: '' };
          const esc = this.escapeHtml.bind(this);

          const orderedObProviders = self.getOrderedProviders();
          const providerOpts = orderedObProviders.map(function (m) {
            const label = self.getProviderDisplayName(m);
            return '<option value="' + esc(m.id) + '"' + (m.id === pId ? ' selected' : '') + '>' + esc(label) + '</option>';
          }).join('');

          const presetBtns = pInfo.presets.map(function (pr) {
            return (
              '<button type="button" class="preset-chip ' + ((cfg.model || meta.defaultModel) === pr.id ? 'is-active' : '') + '" data-ob-preset="' + esc(pr.id) + '">' +
                '<span>' + esc(pr.id) + '</span>' +
                '<span class="preset-tag">' + esc(pr.tag) + '</span>' +
              '</button>'
            );
          }).join('');

          const isNoKey = !!(meta && meta.noKeyRequired);
          body.innerHTML =
            '<div>' +
              '<h2 class="onboard-title">' + esc(ayuniTr('ob2Step2Title')) + '</h2>' +
              '<p class="onboard-desc">' + esc(ayuniTr('ob2Step2Desc')) + '</p>' +
            '</div>' +
            '<select id="obProviderSelect" class="field-select" aria-label="Model Provider">' + providerOpts + '</select>' +
            '<div style="display:flex;flex-direction:column;gap:12px;">' +
              (isNoKey
                ? ('<div style="font-size:12.5px;color:var(--text-secondary);padding:10px 12px;border-radius:12px;background:var(--control-bg);border:1px solid var(--glass-border);">' + esc(ayuniTr('ob2OllamaHint')) + '</div>' +
                   '<input id="obKeyInput" type="hidden" value="' + esc(cfg.apiKey) + '" />')
                : ('<div>' +
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;flex-wrap:wrap;">' +
                      '<label style="font-size:12px;color:var(--text-secondary);">' + esc(t('obKeyLabel', { name: meta.shortName })) + '</label>' +
                      '<span style="font-size:11.5px;color:var(--text-muted);">' + esc(ayuniTr('ob2DefaultModelNote', { model: cfg.model || meta.defaultModel })) + '</span>' +
                    '</div>' +
                    '<input id="obKeyInput" type="text" class="field-input masked-pwd-input" value="' + esc(cfg.apiKey) + '" placeholder="' + esc(this.getLocalizedKeyPlaceholder(pId, meta)) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" />' +
                  '</div>')) +
              '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
                '<button id="obTestConnBtn" type="button" class="btn-ghost">' + esc(t('obTestConnBtn')) + '</button>' +
                '<span id="obTestConnMsg" style="font-size:12px;color:var(--text-secondary);"></span>' +
              '</div>' +
              '<details class="ms-advanced-details"' + (isNoKey ? ' open' : '') + '>' +
                '<summary class="ms-advanced-summary">' +
                  '<span>' + esc(ayuniTr('ob2AdvancedToggle')) + '</span>' +
                  '<svg class="ms-adv-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
                '</summary>' +
                '<div class="ms-advanced-body" style="display:flex;flex-direction:column;gap:10px;">' +
                  '<div>' +
                    '<div style="font-size:12px;color:var(--text-secondary);margin-bottom:6px;">' + esc(t('obModelHint')) + '</div>' +
                    '<div class="preset-chip-wrap" id="obPresetChips" style="margin-bottom:8px;">' + presetBtns + '</div>' +
                    '<input id="obModelInput" type="text" class="field-input" value="' + esc(cfg.model || meta.defaultModel) + '" placeholder="' + esc(t('obModelPlaceholder')) + '" spellcheck="false" />' +
                  '</div>' +
                  '<div>' +
                    '<label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:5px;">' + esc(t('obBaseUrlLabel')) + '</label>' +
                    '<input id="obBaseUrlInput" type="text" class="field-input" value="' + esc(cfg.baseUrl || '') + '" placeholder="' + esc(meta.defaultBaseUrl) + '" spellcheck="false" />' +
                  '</div>' +
                '</div>' +
              '</details>' +
            '</div>';

          const obProvSel = document.getElementById('obProviderSelect');
          if (obProvSel) {
            obProvSel.addEventListener('change', function () {
              AppState.onboardingProviderId = obProvSel.value;
              self.renderOnboardingStep();
            });
          }

          const obModelInput = document.getElementById('obModelInput');
          body.querySelectorAll('[data-ob-preset]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const mId = btn.dataset.obPreset;
              if (obModelInput) obModelInput.value = mId;
              body.querySelectorAll('[data-ob-preset]').forEach(function (b) {
                b.classList.toggle('is-active', b === btn);
              });
            });
          });
          if (obModelInput) {
            obModelInput.addEventListener('input', function () {
              const val = obModelInput.value.trim();
              body.querySelectorAll('[data-ob-preset]').forEach(function (b) {
                b.classList.toggle('is-active', b.dataset.obPreset === val);
              });
            });
          }

          document.getElementById('obTestConnBtn').addEventListener('click', async function () {
            const keyEl = document.getElementById('obKeyInput');
            const modelEl = document.getElementById('obModelInput');
            const urlEl = document.getElementById('obBaseUrlInput');
            const keyVal = keyEl ? keyEl.value.trim() : '';
            const modelVal = (modelEl && modelEl.value.trim()) || meta.defaultModel;
            const urlVal = urlEl ? urlEl.value.trim() : '';
            const msgEl = document.getElementById('obTestConnMsg');
            if (!keyVal && !(meta && meta.noKeyRequired)) {
              msgEl.style.color = 'var(--text-amber)';
              msgEl.textContent = t('msgEnterApiKey');
              return;
            }
            msgEl.style.color = 'var(--text-sky)';
            msgEl.textContent = t('msgVerifying');
            const res = await LLM.verify({ providerId: pId, config: { apiKey: keyVal, model: modelVal, baseUrl: urlVal } });
            if (res.ok) {
              AppState.settings = Store.saveSettings({ activeProvider: pId });
              AppState.providers = Store.saveProviderConfig(pId, { apiKey: keyVal, model: modelVal, baseUrl: urlVal });
              AppState.providerStatus = 'ok';
              msgEl.style.color = 'var(--text-mint)';
              msgEl.textContent = t('obConnOk', { name: meta.shortName });
            } else {
              msgEl.style.color = 'var(--text-rose)';
              msgEl.textContent = res.error || t('msgVerifyFailed');
            }
          });
        },

        /* ---------- 工作台控制 ---------- */
        openWorkspace: function (tabName, opts) {
          let tab = tabName || 'model';
          if (tab === 'vault' || tab === 'bookmarks') {
            this.osMemSubTab = (tab === 'bookmarks') ? 'bookmarks' : 'timeline';
            this.switchOsSpace('memory');
            return;
          }
          if (tab === 'logs' && !DEBUG_MODE) tab = 'model';
          this._workspaceReturnSpace = this.activeOsSpace || 'assistant';
          // Initialize editing provider from explicit opts.providerId or real active runtime provider
          const optPid = opts && opts.providerId && typeof PROVIDERS_META !== 'undefined' && PROVIDERS_META && PROVIDERS_META[opts.providerId]
            ? opts.providerId
            : null;
          this._msEditingProviderId = optPid || AppState.settings.activeProvider || 'gemini';
          AppState.activeWorkspaceTab = tab;
          if (this.syncComplianceFooterHeight) this.syncComplianceFooterHeight();
          document.getElementById('workspaceModal').classList.remove('hidden');
          this.switchWorkspaceTab(tab);
          if (tab === 'model' && opts) {
            if (opts.modelId) {
              const mSel = document.getElementById('msModelCustomInput');
              if (mSel) {
                const exists = Array.from(mSel.options || []).some(function (o) { return o.value === opts.modelId; });
                if (exists) {
                  mSel.value = opts.modelId;
                  if (typeof mSel.onchange === 'function') mSel.onchange();
                }
              }
            }
            if (optPid) {
              const keyInp = document.getElementById('msApiKeyInput');
              if (keyInp) setTimeout(function () { try { keyInp.focus(); } catch (_) {} }, 60);
            }
          }
        },

        closeWorkspace: function () {
          const ws = document.getElementById('workspaceModal');
          const wasOpen = !!(ws && !ws.classList.contains('hidden'));
          if (ws) ws.classList.add('hidden');
          // Reset editing cursor so unsaved provider browsing never leaks
          this._msEditingProviderId = AppState.settings.activeProvider || 'gemini';
          // If workspace modal was already closed (e.g. defensive call from LockScreen.lock),
          // do NOT touch activeOsSpace, top nav highlight, or main.main-stage visibility.
          if (!wasOpen) {
            this._workspaceReturnSpace = '';
            return;
          }
          const readerOpen = typeof UnifiedStudio !== 'undefined' && UnifiedStudio.isOpen && UnifiedStudio.isOpen();
          const savedReturn = this._workspaceReturnSpace;
          this._workspaceReturnSpace = '';
          const returnSpace = readerOpen ? 'reader' : (savedReturn || this.activeOsSpace || 'assistant');
          if (typeof this.syncOsNavActive === 'function') {
            this.syncOsNavActive(returnSpace);
          }
          if (returnSpace === 'assistant') {
            const stageMain = document.querySelector('main.main-stage');
            if (stageMain) stageMain.classList.remove('hidden');
            if (typeof this.renderStageDialogueStream === 'function') {
              this.renderStageDialogueStream({ preserveHeadOfLast: true });
            }
            if (typeof this.renderStateUI === 'function') {
              this.renderStateUI();
            }
            if (typeof this.updateChatHistoryBadge === 'function') {
              this.updateChatHistoryBadge({ skipStreamRender: true });
            }
          }
          if (typeof this.syncStageModelQuickBtn === 'function') {
            this.syncStageModelQuickBtn();
          }
        },

        syncWorkspaceHeaderMeta: function (tab) {
          const wsHeader = document.querySelector('#workspaceModal .ws-header');
          if (!wsHeader) return;
          let metaBox = document.getElementById('wsHeaderContextMeta');
          if (!metaBox) {
            metaBox = document.createElement('div');
            metaBox.id = 'wsHeaderContextMeta';
            metaBox.className = 'ws-header-context-meta';
            const left = wsHeader.querySelector('.ws-header-left') || wsHeader.firstElementChild;
            if (left) left.appendChild(metaBox);
          }
          const map = {
            vault: { title: t('wsMetaVaultTitle'), sub: t('wsMetaVaultSub') },
            bookmarks: { title: t('wsMetaBookmarksTitle'), sub: t('wsMetaBookmarksSub') },
            services: { title: t('wsMetaServicesTitle'), sub: t('wsMetaServicesSub') },
            voice: { title: t('wsMetaVoiceTitle'), sub: t('wsMetaVoiceSub') },
            display: {
              title: this.tr5({ 'zh-CN': '显示与字体', 'zh-TW': '顯示與字體', 'en': 'Display & Font', 'ja': '表示とフォント', 'ko': '화면 및 글꼴', 'fr': 'Affichage & Police', 'es': 'Pantalla y Fuente' }),
              sub: this.tr5({ 'zh-CN': '调整首页对话字号、字体与视窗宽度', 'zh-TW': '調整首頁對話字號、字體與視窗寬度', 'en': 'Customize homepage dialogue font size, family & width', 'ja': 'ホーム会話の文字サイズ・フォント・幅を調整', 'ko': '홈 대화 글꼴 크기, 글꼴 및 너비 설정', 'fr': 'Personnaliser la taille, la police et la largeur du dialogue', 'es': 'Ajusta el tamaño, la fuente y el ancho del diálogo' })
            },
            model: { title: t('wsMetaModelTitle'), sub: t('wsMetaModelSub') },
            logs: { title: t('wsMetaLogsTitle'), sub: t('wsMetaLogsSub') }
          };
          const info = map[tab] || map.vault;
          metaBox.innerHTML =
            '<span class="ws-header-divider">/</span>' +
            '<span class="ws-header-section-title">' + this.escapeHtml(info.title) + '</span>' +
            '<span class="ws-header-section-sub">' + this.escapeHtml(info.sub) + '</span>';
        },

        switchWorkspaceTab: function (tabName) {
          if (!tabName) return;
          const tab = (tabName === 'logs' && !DEBUG_MODE) ? 'vault' : tabName;
          AppState.activeWorkspaceTab = tab;
          this.syncWorkspaceHeaderMeta(tab);
          document.querySelectorAll('#workspaceModal .ws-tab[data-tab]').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.dataset.tab === tab);
          });
          ['vault', 'schedule', 'bookmarks', 'services', 'voice', 'display', 'model', 'logs'].forEach(function (id) {
            const sec = document.getElementById('tab-' + id);
            if (sec) {
              sec.classList.toggle('hidden', id !== tab);
              if (id === tab) sec.scrollTop = 0;
            }
          });
          if (tab === 'vault') this.renderVaultTab();
          if (tab === 'schedule' && typeof this.renderScheduleTab === 'function') this.renderScheduleTab();
          if (tab === 'bookmarks') this.renderBookmarksTab();
          if (tab === 'services') this.renderServicesTab();
          if (tab === 'voice') { this.renderVoiceAndPersonaTab(); this.renderProfileCard(); }
          if (tab === 'display' && typeof this.renderStageDisplaySettings === 'function') this.renderStageDisplaySettings();
          if (tab === 'model') this.renderModelTab();
          if (tab === 'logs' && DEBUG_MODE) this.renderLogs();
        },

        renderBookmarksTab: function () {
          const listEl = document.getElementById('bmList');
          const tagSel = document.getElementById('bmTagFilterSelect');
          const statsChip = document.getElementById('bmStatsChip');
          if (!listEl || typeof BookmarkStore === 'undefined') return;

          const all = BookmarkStore.getAll();
          const tags = BookmarkStore.getTags();
          const curTagFilter = tagSel ? tagSel.value : '';

          if (tagSel) {
            const opts = ['<option value="">' + this.escapeHtml(t('bmAllTags')) + '</option>'].concat(tags.map(function (tg) {
              const sel = (tg === curTagFilter) ? ' selected' : '';
              return '<option value="' + this.escapeHtml(tg) + '"' + sel + '>' + this.escapeHtml(tg) + '</option>';
            }.bind(this)));
            tagSel.innerHTML = opts.join('');
          }

          if (statsChip) {
            statsChip.textContent = t('bmStatsText', { n: all.length });
          }

          const kw = String((document.getElementById('bmSearchInput') && document.getElementById('bmSearchInput').value) || '').trim().toLowerCase();
          const activeTag = tagSel ? tagSel.value : '';

          const filtered = all.filter(function (b) {
            if (activeTag && b.tag !== activeTag) return false;
            if (!kw) return true;
            return (b.title || '').toLowerCase().indexOf(kw) !== -1 ||
              (b.tag || '').toLowerCase().indexOf(kw) !== -1 ||
              (b.note || '').toLowerCase().indexOf(kw) !== -1 ||
              (b.url || '').toLowerCase().indexOf(kw) !== -1;
          });

          if (!filtered.length) {
            listEl.innerHTML = '<div class="glass-soft" style="border-radius:14px;padding:18px;text-align:center;font-size:12.5px;color:var(--text-secondary);">' + this.escapeHtml(t('bmEmptyShort')) + '</div>';
            return;
          }

          const self = this;
          listEl.innerHTML = filtered.map(function (b) {
            return (
              '<div class="task-card" data-bm-id="' + self.escapeHtml(b.id) + '">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
                  '<div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">' +
                    '<span class="dot dot-mint"></span>' +
                    '<span style="font-size:13.5px;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + self.escapeHtml(b.title) + '</span>' +
                    '<span class="skill-id-pill">' + self.escapeHtml(b.tag || ayuniTr('bmTagDefault')) + '</span>' +
                    '<span class="persona-badge">' + self.escapeHtml(t('bmEnabledBadge')) + '</span>' +
                  '</div>' +
                  '<div style="display:flex;align-items:center;gap:8px;">' +
                    '<button type="button" class="os-icon-btn is-danger bm-del-btn" data-bm-id="' + self.escapeHtml(b.id) + '" data-tip="' + self.escapeHtml(t('bmDeleteBtn')) + '" data-tip-align="right" aria-label="' + self.escapeHtml(t('bmDeleteBtn')) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg></button>' +
                  '</div>' +
                '</div>' +
                '<div style="font-size:11.5px;color:var(--text-sky);word-break:break-all;font-family:var(--font-mono);">' + self.escapeHtml(b.url) + '</div>' +
                (b.note ? ('<div class="bm-note-multiline" style="font-size:12.5px;line-height:1.6;color:var(--text-secondary);white-space:pre-wrap;word-break:break-word;">' + self.escapeHtml(b.note) + '</div>') : '') +
              '</div>'
            );
          }).join('');

          listEl.querySelectorAll('.bm-del-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
              BookmarkStore.remove(btn.dataset.bmId);
              self.renderBookmarksTab();
              self.toast(t('bmDeletedToast'), 'info');
            });
          });

          const batchBtn = document.getElementById('bmBatchImportBtn');
          if (batchBtn && !batchBtn.dataset.aynBound) {
            batchBtn.dataset.aynBound = '1';
            batchBtn.addEventListener('click', async function () {
              const box = document.getElementById('bmBatchUrlsInput');
              const raw = String(box ? box.value : '').trim();
              if (!raw) {
                self.toast(ayuniTr('bmNeedUrlToast'), 'warn');
                return;
              }
              batchBtn.disabled = true;
              const prevTxt = batchBtn.textContent;
              batchBtn.textContent = ayuniTr('bmImportingBtn');
              try {
                const count = await self.importBookmarksFromText(raw);
                if (count > 0) {
                  if (box) box.value = '';
                  self.renderBookmarksTab();
                  self.toast(ayuniTr('bmImportedToast', { n: count }), 'success');
                } else {
                  self.toast(ayuniTr('bmNoValidUrlToast'), 'warn');
                }
              } finally {
                batchBtn.disabled = false;
                batchBtn.textContent = prevTxt;
              }
            });
          }
        },

        inferBookmarkTagLocally: function (urlStr, titleStr, snippetStr) {
          const blob = (String(urlStr || '') + ' ' + String(titleStr || '') + ' ' + String(snippetStr || '')).toLowerCase();
          const b = this.getLangBucket5();
          const tags = {
            'zh-CN': { dev: '技术开发', ai: 'AI 前沿', design: '设计灵感', fin: '财经资讯', media: '影音媒体', news: '资讯阅读', gen: '综合精选' },
            'zh-TW': { dev: '技術開發', ai: 'AI 前沿', design: '設計靈感', fin: '財經資訊', media: '影音媒體', news: '資訊閱讀', gen: '綜合精選' },
            'en': { dev: 'Engineering', ai: 'AI & ML', design: 'Design', fin: 'Finance', media: 'Media', news: 'Reading', gen: 'General' },
            'ja': { dev: '開発・技術', ai: 'AI 最新', design: 'デザイン', fin: '金融・経済', media: '動画・音声', news: 'ニュース', gen: 'その他' },
            'ko': { dev: '개발·기술', ai: 'AI 트렌드', design: '디자인', fin: '금융·경제', media: '미디어', news: '뉴스·읽기', gen: '일반' },
            'fr': { dev: 'Développement', ai: 'IA & ML', design: 'Design', fin: 'Finance', media: 'Médias', news: 'Actualités', gen: 'Général' },
            'es': { dev: 'Desarrollo', ai: 'IA y ML', design: 'Diseño', fin: 'Finanzas', media: 'Medios', news: 'Lectura', gen: 'General' }
          };
          const dict = tags[b] || tags['en'];
          if (/github|gitlab|stackoverflow|npm|pypi|docs\.|developer|api|sdk|rust|python|javascript|typescript|linux/.test(blob)) return dict.dev;
          if (/openai|anthropic|deepseek|huggingface|arxiv|llm|agent|ai|model|machine learning|人工智能|大模型/.test(blob)) return dict.ai;
          if (/figma|dribbble|behance|apple\.com\/design|awwwards|ui|ux|design|设计|视觉/.test(blob)) return dict.design;
          if (/bloomberg|reuters|wsj|ft\.com|finance|market|stock|crypto|经济|财经|投资/.test(blob)) return dict.fin;
          if (/youtube|bilibili|vimeo|podcast|spotify|netflix|视频|播客/.test(blob)) return dict.media;
          if (/news|bbc|cnn|nytimes|techcrunch|theverge|36kr|sspai|hacker news|新闻|资讯|博客/.test(blob)) return dict.news;
          return dict.gen;
        },

        importBookmarksFromText: async function (rawText) {
          if (typeof BookmarkStore === 'undefined') return 0;
          const lines = String(rawText || '').split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
          const entries = [];
          lines.forEach(function (line) {
            const urls = line.match(/https?:\/\/[^\s"'<>，。；、）\]]+/gi) || [];
            if (!urls.length) return;
            const tagMatch = line.match(/(?:#|标签[:：]\s*)([^\s#，。；、]+)/);
            const explicitTag = tagMatch ? tagMatch[1].trim() : '';
            const leftover = line
              .replace(/https?:\/\/[^\s"'<>，。；、）\]]+/gi, '')
              .replace(/(?:#|标签[:：]\s*)([^\s#，。；、]+)/g, '')
              .replace(/^(?:帮我|请)?(?:把)?(?:这个|这些|以下)?(?:链接|网址|网页)?(?:加入|添加到)?书签[:：]?\s*/g, '')
              .trim();
            urls.forEach(function (u) {
              entries.push({ url: u, explicitTag: explicitTag, hint: leftover });
            });
          });

          if (!entries.length) return 0;

          let added = 0;
          for (let i = 0; i < entries.length; i++) {
            const item = entries[i];
            let host = '';
            try { host = new URL(item.url).hostname.replace(/^www\./, ''); } catch (_) { host = item.url; }
            let title = item.hint || host;
            let snippet = '';
            let finalTag = item.explicitTag;

            try {
              const ctrl = new AbortController();
              const timer = setTimeout(function () { ctrl.abort(); }, 3500);
              const resp = await fetch(item.url, { signal: ctrl.signal });
              clearTimeout(timer);
              if (resp && resp.ok) {
                const pageHtml = await resp.text();
                const tMatch = pageHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
                if (tMatch && tMatch[1]) {
                  const cleanT = tMatch[1].replace(/\s+/g, ' ').trim();
                  if (cleanT && !item.hint) title = cleanT.slice(0, 80);
                }
                const dMatch = pageHtml.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
                  || pageHtml.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
                if (dMatch && dMatch[1]) {
                  snippet = dMatch[1].replace(/\s+/g, ' ').trim().slice(0, 160);
                }
              }
            } catch (_) {}

            if (!finalTag) {
              if (typeof Store !== 'undefined' && Store.hasActiveApiKey && Store.hasActiveApiKey() && typeof LLM !== 'undefined' && LLM.call) {
                try {
                  const active = Store.getActiveProviderConfig();
                  const tagReply = await LLM.call({
                    providerId: active.providerId,
                    config: active.config,
                    tier: 'fast',
                    system: 'Classify the webpage into ONE concise Chinese category tag (2-4 Chinese characters, e.g., AI前沿, 技术开发, 设计灵感, 财经资讯, 资讯阅读, 效率工具, 学习资料). Output ONLY the tag text, no punctuation.',
                    messages: [{ role: 'user', content: 'URL: ' + item.url + '\nTitle: ' + title + '\nSummary: ' + snippet }],
                    json: false,
                    timeoutMs: 8000
                  });
                  const cleaned = String(tagReply || '').replace(/[#"'。，、\s]/g, '').slice(0, 8);
                  if (cleaned) finalTag = cleaned;
                } catch (_) {}
              }
              if (!finalTag) {
                finalTag = this.inferBookmarkTagLocally(item.url, title, snippet);
              }
            }

            if (typeof BookmarkStore.add === 'function') {
              BookmarkStore.add({
                title: title || host,
                url: item.url,
                tag: finalTag,
                note: snippet || (item.hint && item.hint !== title ? item.hint : '')
              });
              added++;
            }
          }
          return added;
        },

        renderServicesTab: function () {
          const self = this;
          const listEl = document.getElementById('srvList');
          if (!listEl || typeof ServiceRegistry === 'undefined') return;
          const all = ServiceRegistry.getAll();
          listEl.innerHTML = all.map(function (s) {
            const isOn = s.enabled !== false;
            return (
              '<div class="glass-soft" style="border-radius:14px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:14px;">' +
              '<div style="min-width:0;display:flex;flex-direction:column;gap:4px;">' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<span style="font-size:13.5px;font-weight:600;color:var(--text-primary);">' + self.escapeHtml(s.nameKey ? t(s.nameKey) : (s.name || s.id)) + '</span>' +
              '<span class="skill-id-pill">' + self.escapeHtml(s.id) + '</span>' +
              '</div>' +
              '<div style="font-size:12px;color:var(--text-secondary);line-height:1.5;">' + self.escapeHtml(s.descKey ? t(s.descKey) : (s.description || '')) + '</div>' +
              '</div>' +
              '<label class="toggle-switch" title="' + self.escapeHtml(t('srvToggleTitle')) + '">' +
              '<input type="checkbox" data-srv-toggle="' + self.escapeHtml(s.id) + '" ' + (isOn ? 'checked' : '') + ' />' +
              '<span class="toggle-track"></span>' +
              '</label>' +
              '</div>'
            );
          }).join('');

          listEl.querySelectorAll('[data-srv-toggle]').forEach(function (chk) {
            chk.addEventListener('change', function () {
              ServiceRegistry.toggle(chk.dataset.srvToggle, chk.checked);
              UI.toast(chk.checked ? t('srvEnabledToast') : t('srvDisabledToast'), 'success');
            });
          });
        },

        renderProfileIfOpen: function () {
          const ws = document.getElementById('workspaceModal');
          if (ws && !ws.classList.contains('hidden') && AppState.activeWorkspaceTab === 'voice') {
            this.renderProfileCard();
          }
        },

        renderVaultProfileCard: function () { this.renderProfileCard(); },

        /* ---------- Tab: 个人画像 ---------- */
        renderProfileCard: function () {
          const self = this;
          const cardEl = document.getElementById('profileCard');
          if (!cardEl) return;
          const pf = t('profile') || I18N['zh-CN'].profile;
          const L = {
            title: pf.title, sub: pf.sub, progress: pf.progress,
            nick: pf.nick, name: pf.name, gender: pf.gender, birthday: pf.birthday, age: pf.age,
            locked: pf.locked, chat: pf.chat, na: pf.na,
            nickHint: pf.nickHint, lockHint: pf.lockHint,
            cats: [['preferences', pf.catPref], ['focusTopics', pf.catFocus], ['routinesAndContext', pf.catRoutine]],
            emptyCat: pf.emptyCat, summary: pf.summary, noSummary: pf.noSummary,
            updated: pf.updated, never: pf.never, remove: pf.remove
          };
          const prof = AppState.profile || UserProfile.load();
          const id = prof.identity || {};
          const esc = this.escapeHtml.bind(this);

          const badge = function (locked) {
            return locked
              ? '<span style="margin-left:6px;padding:1px 6px;border-radius:999px;font-size:10px;color:var(--text-amber);background:var(--amber-soft);border:1px solid var(--amber-border);">' + L.locked + '</span>'
              : '<span style="margin-left:6px;padding:1px 6px;border-radius:999px;font-size:10px;color:var(--text-muted);background:var(--control-bg);">' + L.chat + '</span>';
          };
          const fields = [
            [L.nick, id.nickname, false, L.nickHint],
            [L.name, id.name, true, L.lockHint],
            [L.gender, id.gender, true, L.lockHint],
            [L.birthday, id.birthday, false, ''],
            [L.age, id.age, false, '']
          ];
          const known = fields.filter(function (f) { return !!f[1]; }).length;
          const identityHtml = fields.map(function (f) {
            return '<div class="glass-soft" style="border-radius:12px;padding:10px 12px;">' +
              '<div style="color:var(--text-muted);font-size:11px;">' + f[0] + (f[1] ? badge(f[2]) : '') + '</div>' +
              '<div style="color:' + (f[1] ? 'var(--text-primary)' : 'var(--text-muted)') + ';margin-top:4px;font-size:13.5px;">' + esc(f[1] || L.na) + '</div>' +
              (f[3] ? '<div style="color:var(--text-muted);font-size:10.5px;margin-top:4px;">' + f[3] + '</div>' : '') +
              '</div>';
          }).join('');

          const catsHtml = L.cats.map(function (pair) {
            const items = prof[pair[0]] || [];
            const chips = items.length
              ? items.map(function (item) {
                  return '<span class="task-source-chip" style="color:var(--text-primary);gap:6px;padding:4px 10px;">' +
                    '<span>' + esc(item.text) + '</span>' +
                    '<button type="button" data-del-profile-cat="' + esc(pair[0]) + '" data-del-profile-id="' + esc(item.id) + '" style="color:var(--text-rose);font-weight:700;padding:0 2px;" title="' + L.remove + '">×</button>' +
                    '</span>';
                }).join('')
              : '<span style="font-size:12px;color:var(--text-muted);">' + L.emptyCat + '</span>';
            return '<div style="display:flex;flex-direction:column;gap:8px;">' +
              '<div style="font-size:12px;color:var(--text-mint);font-weight:600;">' + pair[1] + ' · ' + items.length + '</div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:6px;">' + chips + '</div></div>';
          }).join('');

          const updatedText = prof.updatedAt ? new Date(prof.updatedAt).toLocaleString(getLangConfig().locale) : L.never;

          cardEl.innerHTML =
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
            '<span style="font-size:15px;font-weight:700;color:var(--text-primary);">' + L.title + '</span>' +
            '<span style="font-size:11.5px;color:var(--text-muted);">' + L.progress + ' ' + known + ' / ' + fields.length + '</span></div>' +
            '<div style="font-size:12px;color:var(--text-secondary);line-height:1.6;">' + L.sub + '</div></div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;">' + identityHtml + '</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;">' + catsHtml + '</div>' +
            '<div class="glass-soft" style="border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;">' +
            '<div style="font-size:11px;color:var(--text-muted);">' + L.summary + '</div>' +
            '<div style="font-size:12.5px;color:' + (prof.summary ? 'var(--text-primary)' : 'var(--text-muted)') + ';line-height:1.6;">' + esc(prof.summary || L.noSummary) + '</div></div>' +
            '<div style="font-size:11px;color:var(--text-muted);">' + L.updated + '：' + esc(updatedText) + '</div>';

          cardEl.querySelectorAll('[data-del-profile-id]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const cat = btn.dataset.delProfileCat;
              const pid = btn.dataset.delProfileId;
              const pCopy = Object.assign({}, AppState.profile || UserProfile.load());
              pCopy[cat] = (pCopy[cat] || []).filter(function (x) { return x.id !== pid; });
              pCopy.summary = UserProfile.buildSummary(pCopy);
              pCopy.updatedAt = Date.now();
              UserProfile.save(pCopy);
              self.renderProfileCard();
            });
          });
        },

        /* ---------- Tab 1: 记忆资料库 ---------- */
        renderVaultTab: function () {
          const self = this;
          const langLocale = getLangConfig().locale;
          const search = (document.getElementById('vaultSearchInput').value || '').trim().toLowerCase();
          const topicSelect = document.getElementById('vaultTopicSelect');
          const selectedTopic = topicSelect.value;

          const topicCounts = new Map();
          AppState.memories.forEach(function (m) {
            const tp = (m && m.topic) ? String(m.topic).trim() : '';
            if (tp) topicCounts.set(tp, (topicCounts.get(tp) || 0) + 1);
          });
          const topics = Array.from(topicCounts.keys());
          topicSelect.innerHTML = ['<option value="">' + this.escapeHtml(t('vaultAllTopics')) + ' (' + AppState.memories.length + ')</option>']
            .concat(topics.map(function (tp) {
              const cnt = topicCounts.get(tp) || 0;
              return '<option value="' + self.escapeHtml(tp) + '">' + self.escapeHtml(tp) + ' (' + cnt + ')</option>';
            }))
            .join('');
          if (topics.indexOf(selectedTopic) !== -1) topicSelect.value = selectedTopic;

          const filtered = AppState.memories.filter(function (m) {
            if (topicSelect.value && m.topic !== topicSelect.value) return false;
            if (!search) return true;
            const blob = [
              m.title || '',
              m.topic || '',
              (m.points || []).join(' '),
              (m.todos || []).map(function (td) { return td.text; }).join(' '),
              (m.archivedTasks || []).map(function (tk) { return (tk.title || '') + ' ' + (tk.query || '') + ' ' + (tk.result || ''); }).join(' '),
              (m.transcript || []).map(function (tr) { return tr.text; }).join(' ')
            ].join(' ').toLowerCase();
            return blob.indexOf(search) !== -1;
          });

          const listEl = document.getElementById('vaultList');
          const detailEl = document.getElementById('vaultDetail');

          if (!filtered.length) {
            listEl.innerHTML = '<div style="padding:20px 10px;text-align:center;font-size:12.5px;color:var(--text-muted);">' + this.escapeHtml(t('vaultEmptyList')) + '</div>';
            detailEl.innerHTML = '<div style="margin:auto;text-align:center;font-size:13px;color:var(--text-muted);">' + this.escapeHtml(t('vaultEmptyDetail')) + '</div>';
            return;
          }

          if (!filtered.some(function (m) { return m.id === AppState.selectedMemoryId; })) {
            AppState.selectedMemoryId = filtered[0].id;
          }

          listEl.innerHTML = filtered.map(function (m) {
            const dt = new Date(m.createdAt).toLocaleString(langLocale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
            const openTodos = (m.todos || []).filter(function (td) { return !td.done; }).length;
            const rounds = Math.floor((m.transcript || []).length / 2);
            return (
              '<button type="button" class="vault-item ' + (m.id === AppState.selectedMemoryId ? 'is-selected' : '') + '" data-mem-id="' + self.escapeHtml(m.id) + '">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
              '<span style="font-size:13px;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + self.escapeHtml(m.title) + '</span>' +
              '<span class="persona-badge" style="font-size:10px;padding:1px 7px;">' + self.escapeHtml(m.topic || t('defaultTopic')) + '</span>' +
              '</div>' +
              '<div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--text-muted);">' +
              '<span>' + dt + '</span>' +
              '<span>' + (openTodos ? t('vaultOpenTodos', { n: openTodos }) : t('roundsChip', { n: rounds })) + '</span>' +
              '</div>' +
              '</button>'
            );
          }).join('');

          listEl.querySelectorAll('[data-mem-id]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              AppState.selectedMemoryId = btn.dataset.memId;
              self.renderVaultTab();
            });
          });

          const card = filtered.find(function (m) { return m.id === AppState.selectedMemoryId; }) || filtered[0];
          const fullTime = new Date(card.createdAt).toLocaleString(langLocale);

          const pointsHtml = (card.points || []).map(function (p) {
            return '<li>' + self.escapeHtml(p) + '</li>';
          }).join('');

          const todosHtml = (card.todos && card.todos.length)
            ? '<div style="display:flex;flex-direction:column;gap:8px;">' +
            '<div style="font-size:12px;font-weight:600;color:var(--text-amber);">' + this.escapeHtml(t('vaultTodos')) + '</div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
            card.todos.map(function (td) {
              return (
                '<label style="display:flex;align-items:center;gap:8px;font-size:13px;color:' + (td.done ? 'var(--text-muted)' : 'var(--text-primary)') + ';text-decoration:' + (td.done ? 'line-through' : 'none') + ';cursor:pointer;">' +
                '<input type="checkbox" data-todo-id="' + self.escapeHtml(td.id) + '" ' + (td.done ? 'checked' : '') + ' style="accent-color:var(--accent);" />' +
                '<span>' + self.escapeHtml(td.text) + '</span>' +
                '</label>'
              );
            }).join('') +
            '</div>' +
            '</div>'
            : '';

          // 汇总档案中固化的关联任务数据（兼容历史旧档案仅有 transcript.taskId 的情况）
          const archivedTaskList = Array.isArray(card.archivedTasks) ? card.archivedTasks.slice() : [];
          const archivedIdSet = new Set(archivedTaskList.map(function (tk) { return tk.id; }));
          (card.transcript || []).forEach(function (tr) {
            if (tr && tr.taskId && !archivedIdSet.has(tr.taskId)) {
              archivedIdSet.add(tr.taskId);
              const fallbackSnap = (typeof TaskBrain !== 'undefined') ? TaskBrain.findTaskSnapshotById(tr.taskId) : null;
              archivedTaskList.push(fallbackSnap || {
                id: String(tr.taskId),
                title: String(tr.taskTitle || t('taskDefaultTitle')),
                query: '',
                notes: [],
                status: 'completed',
                result: String(tr.text || ''),
                sources: [],
                finishedAt: Number(tr.at) || card.createdAt
              });
            }
          });

          const archivedTasksHtml = archivedTaskList.length
            ? '<div style="display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--hairline);padding-top:12px;">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<span style="font-size:12px;font-weight:600;color:var(--text-mint);">' + this.escapeHtml(t('vaultArchivedTasksTitle')) + ' (' + archivedTaskList.length + ')</span>' +
              '<span class="persona-badge" style="font-size:10px;">' + this.escapeHtml(t('vaultArchivedTaskBadge')) + '</span>' +
              '</div>' +
              archivedTaskList.map(function (tk) {
                const isErr = tk.status === 'error';
                const statusText = isErr ? t('vaultArchivedTaskStatusErr') : t('vaultArchivedTaskStatusOk');
                const notesStr = (tk.notes && tk.notes.length) ? ('（' + tk.notes.join('；') + '）') : '';
                const queryLine = tk.query
                  ? '<div style="font-size:11.5px;color:var(--text-secondary);">' + self.escapeHtml(t('vaultArchivedTaskQuery') + tk.query + notesStr) + '</div>'
                  : '';
                const srcs = Array.isArray(tk.sources) ? tk.sources : [];
                const srcsHtml = srcs.length
                  ? '<div style="margin-top:4px;padding-top:6px;border-top:1px solid var(--hairline);display:flex;flex-direction:column;gap:4px;">' +
                    '<div style="font-size:11px;font-weight:600;color:var(--text-secondary);">' + self.escapeHtml(t('taskSourcesTitle')) + ' (' + srcs.length + ')</div>' +
                    srcs.map(function (s, idx) {
                      const u = typeof s === 'string' ? s : s.url;
                      const label = (typeof s === 'object' && s.title) ? s.title : u.replace(/^https?:\/\//, '');
                      return (
                        '<a class="task-source-chip" style="border-radius:8px;padding:4px 8px;justify-content:flex-start;" href="' + self.escapeHtml(u) + '" target="_blank" rel="noopener noreferrer" title="' + self.escapeHtml(u) + '">' +
                        '<span style="color:var(--text-muted);">[' + (idx + 1) + ']</span> ' +
                        '<span style="overflow:hidden;text-overflow:ellipsis;">' + self.escapeHtml(label) + ' · ' + self.escapeHtml(u) + '</span>' +
                        '</a>'
                      );
                    }).join('') +
                    '</div>'
                  : '';

                return (
                  '<div class="task-card ' + (isErr ? 'is-error' : '') + '" data-vault-archived-task="' + self.escapeHtml(tk.id) + '">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
                  '<span style="font-size:13.5px;font-weight:600;color:var(--text-primary);">' + self.escapeHtml(tk.title) + '</span>' +
                  '<span style="font-size:11px;color:' + (isErr ? 'var(--text-rose)' : 'var(--text-mint)') + ';">' + self.escapeHtml(statusText) + '</span>' +
                  '</div>' +
                  queryLine +
                  '<div class="md-content" style="font-size:12.5px;color:var(--text-primary);line-height:1.6;">' + self.renderMarkdown(tk.result || '') + '</div>' +
                  srcsHtml +
                  '</div>'
                );
              }).join('') +
              '</div>'
            : '';

          const transcriptHtml = (card.transcript || []).map(function (tr) {
            const refBadge = tr.taskId
              ? '<button type="button" class="chat-task-ref-btn" data-vault-jump-archived="' + self.escapeHtml(tr.taskId) + '" title="' + self.escapeHtml(t('taskRefJumpBtn')) + '">' +
                '<span>↓ ' + self.escapeHtml(t('taskRefLabel', { title: tr.taskTitle || t('taskDefaultTitle') })) + '</span>' +
                '</button>'
              : '';
            return (
              '<div style="font-size:12.5px;line-height:1.6;">' +
              '<span style="font-weight:600;color:' + (tr.role === 'user' ? 'var(--accent)' : 'var(--sky)') + ';">' + self.escapeHtml(tr.role === 'user' ? t('roleMe') : self.normalizeBrandAyn(t('roleAyn'))) + '：</span>' +
              (tr.role === 'user' ? ('<span style="color:var(--text-primary);white-space:pre-wrap;">' + self.escapeHtml(tr.text) + '</span>') : ('<div class="md-content" style="color:var(--text-primary);margin-top:2px;">' + self.renderMarkdown(tr.text) + '</div>')) +
              refBadge +
              '</div>'
            );
          }).join('');

          detailEl.innerHTML =
            '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">' +
            '<div>' +
            '<h3 style="font-size:17px;font-weight:700;color:var(--text-primary);">' + this.escapeHtml(card.title) + '</h3>' +
            '<div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">' + this.escapeHtml(card.topic || t('defaultTopic')) + ' · ' + fullTime + '</div>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">' +
            '<button type="button" id="vaultExportCardDocBtn" class="os-icon-btn" data-tip="' + this.escapeHtml(this.tr5({ 'zh-CN': '导出 MD', 'zh-TW': '匯出 MD', 'en': 'Export MD', 'ja': 'MD を出力', 'ko': 'MD 내보내기', 'fr': 'Exporter MD', 'es': 'Exportar MD' })) + '" aria-label="Export Markdown"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button>' +
            '<button type="button" id="vaultDeleteCardBtn" class="os-icon-btn is-danger" data-tip="' + this.escapeHtml(t('vaultDeleteBtn')) + '" data-tip-align="right" aria-label="' + this.escapeHtml(t('vaultDeleteBtn')) + '"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg></button>' +
            '</div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:8px;">' +
            '<div style="font-size:12px;font-weight:600;color:var(--text-mint);">' + this.escapeHtml(t('vaultCorePoints')) + '</div>' +
            '<ul style="padding-left:18px;display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--text-primary);line-height:1.55;">' + pointsHtml + '</ul>' +
            '</div>' +
            todosHtml +
            archivedTasksHtml +
            '<div style="display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--hairline);padding-top:12px;">' +
            '<div style="font-size:12px;font-weight:600;color:var(--text-secondary);">' + this.escapeHtml(t('vaultTranscript')) + '</div>' +
            '<div style="display:flex;flex-direction:column;gap:8px;">' + transcriptHtml + '</div>' +
            '</div>';

          detailEl.querySelectorAll('[data-vault-jump-archived]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const targetTaskId = btn.dataset.vaultJumpArchived;
              const targetCard = detailEl.querySelector('[data-vault-archived-task="' + CSS.escape(targetTaskId) + '"]');
              if (targetCard) {
                targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                targetCard.classList.add('is-highlighted');
                setTimeout(function () {
                  targetCard.classList.remove('is-highlighted');
                }, 3000);
              }
            });
          });

          detailEl.querySelectorAll('[data-todo-id]').forEach(function (cb) {
            cb.addEventListener('change', function () {
              const target = AppState.memories.find(function (m) { return m.id === card.id; });
              if (!target) return;
              const td = (target.todos || []).find(function (x) { return x.id === cb.dataset.todoId; });
              if (td) td.done = cb.checked;
              AppState.memories = Store.saveMemories(AppState.memories);
              self.renderVaultTab();
            });
          });

          if (self.bindBubbleMediaEvents) self.bindBubbleMediaEvents(detailEl);
          const expCardBtn = document.getElementById('vaultExportCardDocBtn');
          if (expCardBtn) {
            expCardBtn.addEventListener('click', function () {
              const cardTurns = (Array.isArray(card.transcript) && card.transcript.length)
                ? card.transcript
                : (Array.isArray(card.points) && card.points.length
                    ? card.points.map(function (pt) { return { role: 'user', text: String(pt || '') }; })
                    : [{ role: 'user', text: String(card.title || '') }]);
              if (window.WorkModePdfExporter && typeof window.WorkModePdfExporter.exportNow === 'function') {
                window.WorkModePdfExporter.exportNow(cardTurns, {
                  fallbackTitle: card.title || '',
                  createdAt: card.createdAt || Date.now(),
                  triggerBtn: expCardBtn
                });
              }
            });
          }
          const delBtn = document.getElementById('vaultDeleteCardBtn');
          if (delBtn) {
            delBtn.addEventListener('click', async function () {
              const ok = await self.confirm(t('deleteCardTitle'), t('deleteCardMsg', { title: card.title }));
              if (!ok) return;
              AppState.memories = Store.saveMemories(AppState.memories.filter(function (m) { return m.id !== card.id; }));
              AppState.selectedMemoryId = '';
              self.renderVaultTab();
              self.toast(t('toastDeletedCard'), 'info');
            });
          }
        },

        /* ---------- Tab 2: 声音与个性 ---------- */
        renderVoiceAndPersonaTab: function () {
          const persona = getPersonaMeta();
          const patienceSec = (persona.patienceMs / 1000).toFixed(2);
          document.getElementById('wsPersonaLockedBadge').textContent = persona.label;
          document.getElementById('wsPersonaLockedDesc').textContent = persona.desc;
          ['wsPersonaRhythmLabel', 'wsPersonaRhythmTag', 'wsPersonaRhythmDetail'].forEach(function (id) { const el = document.getElementById(id); if (el) el.style.display = 'none'; });

          const voiceLocked = !!(AppState.settings.voiceLocked || AppState.settings.onboarded);
          const rateSlider = document.getElementById('wsRateSlider');
          rateSlider.value = String(AppState.settings.rate);
          rateSlider.disabled = voiceLocked;
          const hpT = document.getElementById('wsHeadphoneToggle');
          if (hpT) {
            hpT.checked = !!AppState.settings.headphones;
            document.getElementById('wsHeadphoneText').textContent = ECHO_HP_TEXT[getLangCode()] || ECHO_HP_TEXT['en-US'];
          }
          const pfSel = document.getElementById('wsPersonaFreqSelect');
          if (pfSel) {
            const pt = PM_FREQ_TEXT[getLangCode()] || PM_FREQ_TEXT['en-US'];
            document.getElementById('wsPersonaFreqText').textContent = pt.label;
            pfSel.options[0].textContent = pt.low;
            pfSel.options[1].textContent = pt.normal;
            pfSel.options[2].textContent = pt.high;
            pfSel.value = AppState.settings.personaFreq || 'high';
          }
          document.getElementById('wsRateValue').textContent = Number(AppState.settings.rate).toFixed(2).replace(/\.00$/, '.0') + 'x';
          document.getElementById('wsLangSelect').value = getLangCode();

          const voiceLockTag = document.getElementById('wsVoiceLockedTag');
          const voiceLockNotice = document.getElementById('wsVoiceLockedNotice');
          if (voiceLockTag) voiceLockTag.classList.toggle('hidden', !voiceLocked);
          if (voiceLockNotice) {
            voiceLockNotice.textContent = t('obStep2LockNotice');
            voiceLockNotice.classList.toggle('hidden', !voiceLocked);
          }

          if (typeof this.renderStageDisplaySettings === 'function') this.renderStageDisplaySettings();
          this.renderStateUI();
        },

        /* ---------- Tab 3: 模型与密钥 ---------- */
        getProviderDisplayName: function (m) {
          if (!m) return '';
          if (m.id === 'ollama') return 'Ollama (Local)';
          if (m.id === 'qwen') return t('qwenName');
          return m.name || m.shortName || '';
        },

        getOrderedProviders: function () {
          if (typeof PROVIDERS_META !== 'undefined' && PROVIDERS_META && PROVIDERS_META.ollama) {
            PROVIDERS_META.ollama.name = 'Ollama (Local)';
          }
          const all = Object.values(PROVIDERS_META || {});
          const ollama = all.filter(function (m) { return m && m.id === 'ollama'; });
          const rest = all.filter(function (m) { return m && m.id !== 'ollama'; });
          return ollama.concat(rest);
        },

        renderModelTab: function () {
          const self = this;
          const runtimeActiveId = AppState.settings.activeProvider || 'gemini';
          const editId = (this._msEditingProviderId && PROVIDERS_META && PROVIDERS_META[this._msEditingProviderId])
            ? this._msEditingProviderId
            : runtimeActiveId;
          this._msEditingProviderId = editId;
          const isEditingActive = (editId === runtimeActiveId);

          const activeTagTxt = this.tr5({ 'zh-CN': '当前使用', 'zh-TW': '目前使用', 'en': 'Active', 'ja': '使用中', 'ko': '사용 중', 'fr': 'Actif', 'es': 'Activo' });
          const useNowLbl = this.tr5({ 'zh-CN': '设为当前默认', 'zh-TW': '設為目前預設', 'en': 'Set as Active', 'ja': 'デフォルトに設定', 'ko': '기본으로 설정', 'fr': 'Définir actif', 'es': 'Usar como activo' });
          const curActivePrefix = this.tr5({ 'zh-CN': '当前对话使用：', 'zh-TW': '目前對話使用：', 'en': 'Active for chat: ', 'ja': '現在使用中：', 'ko': '현재 대화 사용: ', 'fr': 'Actif : ', 'es': 'Activo: ' });

          const runtimeMeta = (PROVIDERS_META && PROVIDERS_META[runtimeActiveId]) || {};
          const runtimeCfg = (AppState.providers && AppState.providers[runtimeActiveId]) || {};
          const activeHintEl = document.getElementById('msActiveProviderHint');
          if (activeHintEl) {
            const rtName = runtimeMeta.id ? this.getProviderDisplayName(runtimeMeta) : runtimeActiveId;
            const rtModel = runtimeCfg.model || runtimeMeta.defaultModel || '';
            activeHintEl.textContent = curActivePrefix + rtName + (rtModel ? (' · ' + rtModel) : '');
          }

          const provSel = document.getElementById('msProviderSelect');
          if (provSel) {
            const ordered = this.getOrderedProviders();
            provSel.innerHTML = ordered.map(function (m) {
              const hasK = !!(m.noKeyRequired || ((AppState.providers[m.id] && AppState.providers[m.id].apiKey) || '').trim());
              const label = self.getProviderDisplayName(m);
              const mark = hasK ? ' ✓' : '';
              const actMark = (m.id === runtimeActiveId) ? (' · ' + activeTagTxt) : '';
              return '<option value="' + self.escapeHtml(m.id) + '"' + (m.id === editId ? ' selected' : '') + '>' + self.escapeHtml(label + mark + actMark) + '</option>';
            }).join('');
            provSel.value = editId;
            provSel.onchange = function () {
              // Strictly switch ONLY the editing view; NEVER overwrite runtime activeProvider just by browsing!
              self._msEditingProviderId = provSel.value;
              const msgEl = document.getElementById('msSaveMsg');
              if (msgEl) msgEl.textContent = '';
              self.renderModelTab();
            };
          }

          const pInfo = getLocalizedProviderInfo(editId);
          const meta = pInfo.meta;
          const cfg = AppState.providers[editId] || { apiKey: '', model: meta.defaultModel, taskModel: meta.defaultTaskModel || meta.defaultModel, baseUrl: '' };
          const hasKey = !!((meta && meta.noKeyRequired) || (cfg.apiKey && cfg.apiKey.trim()));

          const pTitleEl = document.getElementById('msProviderTitle');
          pTitleEl.style.display = 'inline-flex';
          pTitleEl.style.alignItems = 'center';
          pTitleEl.style.gap = '8px';
          pTitleEl.innerHTML = '<span class="provider-logo-icon">' + getProviderLogoSvg(editId, 18) + '</span><span>' + this.escapeHtml(this.getProviderDisplayName(meta)) + '</span>';

          const setActBtn = document.getElementById('msSetActiveProviderBtn');
          if (setActBtn) {
            const canActivate = hasKey && !isEditingActive;
            setActBtn.classList.toggle('hidden', !canActivate);
            setActBtn.textContent = useNowLbl;
            setActBtn.onclick = function () {
              if (!hasKey) return;
              AppState.settings = Store.saveSettings({ activeProvider: editId });
              AppState.providerStatus = 'unknown';
              AppState.providerError = '';
              Conversation.enforceApiKeyGate();
              self.renderModelTab();
              self.renderStatusPills();
              self.syncStageModelQuickBtn();
              self.toast(self.tr5({
                'zh-CN': '已切换默认服务商：' + self.getProviderDisplayName(meta),
                'zh-TW': '已切換預設服務商：' + self.getProviderDisplayName(meta),
                'en': 'Active provider set to ' + self.getProviderDisplayName(meta),
                'ja': 'デフォルト切替：' + self.getProviderDisplayName(meta),
                'ko': '기본 공급자 변경: ' + self.getProviderDisplayName(meta),
                'fr': 'Fournisseur actif : ' + self.getProviderDisplayName(meta),
                'es': 'Proveedor activo: ' + self.getProviderDisplayName(meta)
              }), 'success');
            };
          }

          const sumPill = document.getElementById('msActiveModelSummary');
          if (sumPill) {
            sumPill.textContent = ayuniTr('msDefaultModelBadge', { model: cfg.model || meta.defaultModel });
          }
          const advDet = document.getElementById('msAdvancedDetails');
          if (advDet) {
            advDet.open = (editId === 'ollama') || !!(cfg.baseUrl && String(cfg.baseUrl).trim());
          }
          const descEl = document.getElementById('msProviderDesc');
          if (descEl) {
            descEl.textContent = pInfo.desc;
            const oldFetchBtn = document.getElementById('msOllamaFetchModelsBtn');
            if (oldFetchBtn) oldFetchBtn.remove();
            if (editId === 'ollama' && typeof LLM !== 'undefined' && LLM.fetchOllamaModels) {
              const fBtn = document.createElement('button');
              fBtn.id = 'msOllamaFetchModelsBtn';
              fBtn.type = 'button';
              fBtn.className = 'btn-ghost';
              fBtn.style.cssText = 'margin-left:10px;min-height:24px;padding:2px 10px;font-size:11.5px;vertical-align:middle;';
              fBtn.textContent = t('ollamaFetchBtn');
              fBtn.addEventListener('click', async function () {
                const origTxt = fBtn.textContent;
                fBtn.disabled = true;
                fBtn.textContent = t('ollamaFetching');
                try {
                  const baseEl = document.getElementById('msBaseUrlInput');
                  const keyEl = document.getElementById('msApiKeyInput');
                  const models = await LLM.fetchOllamaModels(
                    (baseEl && baseEl.value.trim()) || meta.defaultBaseUrl,
                    (keyEl && keyEl.value.trim()) || ''
                  );
                  if (!models.length) {
                    self.toast(t('ollamaEmptyToast'), 'warn');
                  } else {
                    const merged = Array.from(new Set(models.concat(meta.presets || []))).slice(0, 16);
                    PROVIDERS_META.ollama.presets = merged;
                    PROVIDERS_META.ollama.fastPresets = merged.slice(0, 8);
                    PROVIDERS_META.ollama.slowPresets = merged.slice(0, 8);
                    self._quickOllamaDetected = models.slice(0, 16);
                    self.renderModelTab();
                    self.toast(t('ollamaLoadedToast', { n: models.length }), 'success');
                  }
                } catch (err) {
                  self.toast(t('ollamaErrorToast', { err: (err && err.message ? err.message : String(err)) }), 'error');
                } finally {
                  fBtn.disabled = false;
                  fBtn.textContent = origTxt;
                }
              });
              descEl.appendChild(fBtn);
            }
          }

          const chip = document.getElementById('msProviderStatusChip');
          if (!hasKey) {
            chip.innerHTML = '<span class="dot dot-amber"></span><span>' + this.escapeHtml(t('statusChipUnconfigured')) + '</span>';
          } else if (isEditingActive && AppState.providerStatus === 'ok') {
            chip.innerHTML = '<span class="dot dot-mint"></span><span>' + this.escapeHtml(t('statusChipOk')) + '</span>';
          } else if (isEditingActive && AppState.providerStatus === 'error') {
            chip.innerHTML = '<span class="dot dot-rose"></span><span>' + this.escapeHtml(t('statusChipError')) + '</span>';
          } else {
            chip.innerHTML = '<span class="dot dot-mint"></span><span>' + this.escapeHtml(t('statusChipSaved')) + '</span>';
          }

          const keyInput = document.getElementById('msApiKeyInput');
          keyInput.value = cfg.apiKey || '';
          keyInput.placeholder = this.getLocalizedKeyPlaceholder(editId, meta);

          const modelSel = document.getElementById('msModelCustomInput');
          const taskModelSel = document.getElementById('msTaskModelInput');
          const urlInput = document.getElementById('msBaseUrlInput');
          urlInput.value = cfg.baseUrl || '';
          urlInput.placeholder = meta.defaultBaseUrl;

          // Full unified model list for this provider (all models available to both Fast & Slow dropdowns)
          const allModels = this.getProviderAllModels(editId);
          const curChatModel = cfg.model || meta.defaultModel || allModels[0] || '';
          const curTaskModel = cfg.taskModel || meta.defaultTaskModel || curChatModel;
          const recFast = (meta.fastPresets && meta.fastPresets[0]) || meta.defaultModel || '';
          const recSlow = (meta.slowPresets && meta.slowPresets[0]) || meta.defaultTaskModel || '';

          const fastRecTag = t('fastRecommendTag');
          const slowRecTag = t('slowRecommendTag');

          if (modelSel) {
            modelSel.innerHTML = allModels.map(function (id) {
              const suffix = (id === recFast && fastRecTag) ? (' · ' + fastRecTag) : '';
              return '<option value="' + self.escapeHtml(id) + '"' + (id === curChatModel ? ' selected' : '') + '>' + self.escapeHtml(id + suffix) + '</option>';
            }).join('');
            modelSel.value = curChatModel;
            modelSel.onchange = function () {
              if (sumPill) {
                sumPill.textContent = ayuniTr('msDefaultModelBadge', { model: String(modelSel.value || '').trim() || meta.defaultModel });
              }
            };
          }

          if (taskModelSel) {
            taskModelSel.innerHTML = allModels.map(function (id) {
              const suffix = (id === recSlow && slowRecTag) ? (' · ' + slowRecTag) : '';
              return '<option value="' + self.escapeHtml(id) + '"' + (id === curTaskModel ? ' selected' : '') + '>' + self.escapeHtml(id + suffix) + '</option>';
            }).join('');
            taskModelSel.value = curTaskModel;
            taskModelSel.onchange = null;
          }
        },

        verifyActiveProvider: async function (overrideCfg, overrideProviderId) {
          const active = Store.getActiveProviderConfig();
          const targetPid = (overrideProviderId && PROVIDERS_META && PROVIDERS_META[overrideProviderId])
            ? overrideProviderId
            : active.providerId;
          const baseCfg = (AppState.providers && AppState.providers[targetPid]) || active.config;
          const testCfg = overrideCfg ? Object.assign({}, baseCfg, overrideCfg) : baseCfg;
          const isTestingRuntime = (targetPid === active.providerId);
          if (isTestingRuntime) {
            AppState.providerStatus = 'checking';
            this.renderStatusPills();
          }
          const res = await LLM.verify({ providerId: targetPid, config: testCfg });
          if (isTestingRuntime || res.ok) {
            AppState.providerStatus = res.ok ? 'ok' : 'error';
            AppState.providerError = res.error || '';
            this.renderStatusPills();
          }
          return res;
        },

        /* ---------- Tab 4: 调试日志 ---------- */
        renderLogs: function () {
          if (!DEBUG_MODE) return;
          const self = this;
          const minLevel = document.getElementById('logLevelSelect').value || 'DEBUG';
          const q = (document.getElementById('logSearchInput').value || '').trim().toLowerCase();
          const minW = LOG_WEIGHT[minLevel] != null ? LOG_WEIGHT[minLevel] : 0;

          const listEl = document.getElementById('logList');
          const rows = Logger.entries.filter(function (e) {
            const w = LOG_WEIGHT[e.level] != null ? LOG_WEIGHT[e.level] : 0;
            if (w < minW) return false;
            if (!q) return true;
            const line = (e.scope + ' ' + e.message + ' ' + (e.meta !== undefined ? JSON.stringify(e.meta) : '')).toLowerCase();
            return line.indexOf(q) !== -1;
          });

          if (!rows.length) {
            listEl.innerHTML = '<div style="color:var(--text-muted);padding:12px;">' + this.escapeHtml(t('logEmpty')) + '</div>';
            return;
          }

          listEl.innerHTML = rows.map(function (e) {
            const ts = String(e.at || '').slice(11, 23);
            const metaStr = e.meta !== undefined ? (' ' + JSON.stringify(e.meta)) : '';
            return '<div class="log-line log-' + e.level + '">[' + ts + '] [' + e.level + '] [' + self.escapeHtml(e.scope) + '] ' + self.escapeHtml(e.message) + self.escapeHtml(metaStr) + '</div>';
          }).join('');
          listEl.scrollTop = listEl.scrollHeight;
        },

        renderLogsIfOpen: function () {
          if (!DEBUG_MODE) return;
          const ws = document.getElementById('workspaceModal');
          if (ws && !ws.classList.contains('hidden') && AppState.activeWorkspaceTab === 'logs') {
            this.renderLogs();
          }
        },

        /* ---------- 品牌文案统一（将所有独立 ayn / Ayn / AYN 规范为 Ayuni） ---------- */
        normalizeBrandAyn: function (str) {
          if (typeof str !== 'string' || !/ayn/i.test(str)) return str;
          return str.replace(/(^|[^a-zA-Z0-9_.@/-])ayn(?=$|[^a-zA-Z0-9_/-])/gi, function (_m, pre) {
            return pre + 'Ayuni';
          });
        },

        normalizeAllI18nBrand: function () {
          if (this._i18nBrandNormalized) return;
          this._i18nBrandNormalized = true;
          const self = this;
          try {
            if (typeof I18N !== 'undefined' && I18N && typeof I18N === 'object') {
              Object.keys(I18N).forEach(function (langKey) {
                const dict = I18N[langKey];
                if (!dict || typeof dict !== 'object') return;
                Object.keys(dict).forEach(function (k) {
                  if (typeof dict[k] === 'string') {
                    dict[k] = self.normalizeBrandAyn(dict[k]);
                  } else if (dict[k] && typeof dict[k] === 'object' && !Array.isArray(dict[k])) {
                    Object.keys(dict[k]).forEach(function (sk) {
                      if (typeof dict[k][sk] === 'string') {
                        dict[k][sk] = self.normalizeBrandAyn(dict[k][sk]);
                      }
                    });
                  }
                });
              });
            }
          } catch (_) {}
        },

        /* ---------- 停止对话历史记录弹窗 ---------- */
        syncSummaryActionTips: function () {
          const chk = document.getElementById('summaryArchiveCheckbox');
          const saveMem = !!(chk && chk.checked);
          const endTip = saveMem
            ? this.tr5({ 'zh-CN': '存为记忆并结束', 'zh-TW': '存為記憶並結束', 'en': 'Save Memory & End', 'ja': 'メモリに保存して終了', 'ko': '메모리에 저장 후 종료', 'fr': 'Mémoriser et terminer', 'es': 'Guardar memoria y finalizar' })
            : this.tr5({ 'zh-CN': '结束对话', 'zh-TW': '結束對話', 'en': 'End Session', 'ja': '会話を終了', 'ko': '대화 종료', 'fr': 'Terminer la session', 'es': 'Finalizar sesión' });
          const docTip = saveMem
            ? this.tr5({ 'zh-CN': '生成文档、存为记忆并结束', 'zh-TW': '產生文件、存為記憶並結束', 'en': 'Generate Doc, Save Memory & End', 'ja': '文書生成・メモリ保存して終了', 'ko': '문서 생성·메모리 저장 후 종료', 'fr': 'Générer doc, mémoriser et terminer', 'es': 'Generar doc, guardar memoria y finalizar' })
            : this.tr5({ 'zh-CN': '生成文档并结束', 'zh-TW': '產生文件並結束', 'en': 'Generate Doc & End', 'ja': '文書を生成して終了', 'ko': '문서 생성 후 종료', 'fr': 'Générer le document et terminer', 'es': 'Generar documento y finalizar' });
          const confirmBtn = document.getElementById('summaryConfirmBtn');
          if (confirmBtn) {
            confirmBtn.setAttribute('data-tip', endTip);
            confirmBtn.setAttribute('aria-label', endTip);
          }
          const docBtn = document.getElementById('summaryGenDocEndBtn');
          if (docBtn) {
            docBtn.setAttribute('data-tip', docTip);
            docBtn.setAttribute('aria-label', docTip);
          }
        },

        openSessionSummaryModal: function (fromLock, opts) {
          const self = this;
          if (!fromLock) {
            LockScreen.pendingLockAfterSummary = false;
            LockScreen.pendingLockReason = '';
          }
          const langLocale = getLangConfig().locale;
          const turns = AppState.turns;
          this.normalizeAllI18nBrand();
          const listEl = document.getElementById('summaryMsgList');
          const sumTitleEl = document.getElementById('summaryModalTitle');
          if (sumTitleEl) sumTitleEl.textContent = this.normalizeBrandAyn(t('summaryModalTitle'));
          const sumArchEl = document.getElementById('summaryArchiveLabel');
          if (sumArchEl) sumArchEl.textContent = this.normalizeBrandAyn(t('summaryArchiveLabel'));
          document.getElementById('summaryMetaText').textContent = this.normalizeBrandAyn(t('summaryMetaText', { n: Math.floor(turns.length / 2) }));
          const archiveChk = document.getElementById('summaryArchiveCheckbox');
          if (archiveChk) archiveChk.checked = false;
          const hasAnyTurns = Array.isArray(turns) && turns.length > 0;
          const docEndBtn = document.getElementById('summaryGenDocEndBtn');
          if (docEndBtn) docEndBtn.disabled = !hasAnyTurns;
          this.syncSummaryActionTips();

          const miniAynSvg = '<svg width="14" height="14" viewBox="0 0 128 128" fill="none" aria-hidden="true"><path d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="currentColor" stroke-width="11" stroke-linecap="round"/><ellipse cx="43.44" cy="86.72" rx="6" ry="10.5" transform="rotate(-13.5 43.44 86.72)" fill="currentColor"/><ellipse cx="77.77" cy="86.72" rx="6" ry="10.5" transform="rotate(13.5 77.77 86.72)" fill="currentColor"/></svg>';
          const copyTip = this.tr5({ 'zh-CN': '复制', 'zh-TW': '複製', 'en': 'Copy', 'ja': 'コピー', 'ko': '복사', 'fr': 'Copier', 'es': 'Copiar' });
          const stageWinLimit = self.STAGE_DIALOGUE_WINDOW_LIMIT || 15;
          const stageWinStartIdx = turns.length > stageWinLimit ? (turns.length - stageWinLimit) : -1;
          const stageWinDivLabel = self.tr5({
            'zh-CN': '以下为首页当前展示的最近 ' + stageWinLimit + ' 条',
            'zh-TW': '以下為首頁目前顯示的最近 ' + stageWinLimit + ' 條',
            'en': 'Latest ' + stageWinLimit + ' messages shown on homepage below',
            'ja': '以下はホーム画面に表示中の最新 ' + stageWinLimit + ' 件',
            'ko': '아래는 홈 화면에 표시 중인 최근 ' + stageWinLimit + '개 대화',
            'fr': 'Ci-dessous les ' + stageWinLimit + ' derniers messages affichés sur l’accueil',
            'es': 'Debajo los últimos ' + stageWinLimit + ' mensajes mostrados en inicio'
          });
          listEl.innerHTML = turns.map(function (turn, idx) {
            const dividerPrefix = (idx === stageWinStartIdx)
              ? ('<div class="summary-window-divider"><span>' + self.escapeHtml(stageWinDivLabel) + '</span></div>')
              : '';
            const isUser = turn.role === 'user';
            const timeStr = new Date(turn.at).toLocaleTimeString(langLocale, { hour: '2-digit', minute: '2-digit' });
            if (turn.type === 'pdf_upload' && turn.pdfDocId) {
              if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.isPurged && ArchivedDocStore.isPurged(String(turn.pdfDocId))) {
                return '';
              }
              const labelName = turn.pdfFileName || turn.text || 'document';
              const extMatch = String(labelName).match(/\.([a-z0-9]+)$/i);
              const badgeExt = extMatch ? extMatch[1].toUpperCase().slice(0, 5) : 'DOC';
              const charsTag = turn.pdfChars ? (' · ' + ayuniTr('summaryCharsUnit', { n: turn.pdfChars })) : '';
              return dividerPrefix + (
                '<div class="summary-chat-row is-user">' +
                  '<div class="summary-bubble-col">' +
                    '<button type="button" class="summary-pdf-tag" data-summary-open-pdf="' + self.escapeHtml(turn.pdfDocId) + '">' +
                      '<span class="summary-pdf-pill">' + self.escapeHtml(badgeExt) + '</span>' +
                      '<span>' + self.escapeHtml(labelName + charsTag) + '</span>' +
                      '<span style="font-size:11px;color:var(--text-sky);">' + self.escapeHtml(ayuniTr('summaryReopenReader')) + '</span>' +
                    '</button>' +
                    '<span class="summary-msg-meta">' + self.escapeHtml(t('roleMe')) + ' · ' + timeStr + '</span>' +
                  '</div>' +
                '</div>'
              );
            }
            const refBadge = turn.taskId
              ? '<button type="button" class="chat-task-ref-btn" style="margin-left:0;margin-top:4px;" data-summary-jump-task="' + self.escapeHtml(turn.taskId) + '">' +
                '<span>↗ ' + self.escapeHtml(t('taskRefLabel', { title: turn.taskTitle || t('taskDefaultTitle') })) + '</span>' +
                '</button>'
              : '';
            const avatarSlot = isUser ? '' : ('<span class="summary-avatar-mini" aria-hidden="true">' + miniAynSvg + '</span>');
            return dividerPrefix + (
              '<div class="summary-chat-row ' + (isUser ? 'is-user' : 'is-assistant') + '">' +
                avatarSlot +
                '<div class="summary-bubble-col" data-summary-turn-idx="' + idx + '">' +
                  '<div class="msg-bubble md-content selectable">' + self.renderMarkdown(turn.text) + '</div>' +
                  refBadge +
                  '<span class="summary-msg-meta">' +
                    '<span>' + self.escapeHtml(isUser ? t('roleMe') : self.normalizeBrandAyn(t('roleAyn'))) + ' · ' + timeStr + '</span>' +
                    '<button type="button" class="summary-copy-btn" data-summary-copy-idx="' + idx + '" data-tip="' + self.escapeHtml(copyTip) + '" data-tip-pos="top" aria-label="' + self.escapeHtml(copyTip) + '">' +
                      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' +
                    '</button>' +
                  '</span>' +
                '</div>' +
              '</div>'
            );
          }).join('');
          listEl.querySelectorAll('[data-summary-copy-idx]').forEach(function (cpBtn) {
            cpBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const tItem = turns[Number(cpBtn.getAttribute('data-summary-copy-idx'))];
              if (!tItem || !navigator.clipboard || !navigator.clipboard.writeText) return;
              navigator.clipboard.writeText(String(tItem.text || '')).then(function () {
                self.toast(self.tr5({ 'zh-CN': '已复制消息', 'zh-TW': '已複製訊息', 'en': 'Copied', 'ja': 'コピーしました', 'ko': '복사되었습니다', 'fr': 'Copié', 'es': 'Copiado' }), 'success');
              }).catch(function () {});
            });
          });

          if (self.bindBubbleMediaEvents) self.bindBubbleMediaEvents(listEl);
          if (typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.renderTurnBlock) {
            turns.forEach(function (trn, tIdx) {
              if (!trn || !trn.block) return;
              const colEl = listEl.querySelector('[data-summary-turn-idx="' + tIdx + '"]');
              if (!colEl) return;
              const blkNode = AyuniBlocksBridge.renderTurnBlock(trn);
              if (blkNode) {
                const metaEl = colEl.querySelector('.summary-msg-meta');
                if (metaEl) colEl.insertBefore(blkNode, metaEl);
                else colEl.appendChild(blkNode);
              }
            });
          }
          listEl.querySelectorAll('[data-summary-open-pdf]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const targetDocId = btn.dataset.summaryOpenPdf;
              if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.isPurged && ArchivedDocStore.isPurged(String(targetDocId || ''))) {
                self.toast(self.tr5({ 'zh-CN': '该文档已被彻底删除', 'zh-TW': '該文件已被徹底刪除', 'en': 'This document was permanently deleted', 'ja': 'この文書は完全に削除されています', 'ko': '이 문서는 영구 삭제되었습니다', 'fr': 'Ce document a été supprimé définitivement', 'es': 'Este documento fue eliminado permanentemente' }), 'warn');
                return;
              }
              const inSession = (typeof SessionDocStore !== 'undefined' && SessionDocStore.getById && SessionDocStore.getById(targetDocId)) ||
                (typeof UnifiedStudio !== 'undefined' && Array.isArray(UnifiedStudio.docs) && UnifiedStudio.docs.some(function (d) { return d && d.id === targetDocId; }));
              if (!inSession) {
                const inArchive = (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.getById && ArchivedDocStore.getById(targetDocId));
                if (inArchive) {
                  self.closeSessionSummaryModal();
                  self.osMemSubTab = 'docs';
                  self.switchOsSpace('memory');
                  self.toast(self.tr5({ 'zh-CN': '该文档已归档，请先在「文档归档」中引用到当前会话后再阅读', 'zh-TW': '該文件已歸檔，請先在「文件歸檔」中引用到目前會話後再閱讀', 'en': 'Document is archived. Cite it back into the session before reading.', 'ja': 'この文書はアーカイブ済みです。先に「アーカイブ文書」から現在の会話へ引用してください。', 'ko': '이 문서는 보관 상태입니다. 먼저 「보관 문서」에서 현재 대화로 인용한 뒤 읽어주세요.', 'fr': 'Document archivé. Citez-le dans la session active avant de le lire.', 'es': 'Documento archivado. Cítalo en la sesión activa antes de leerlo.' }), 'info');
                  return;
                }
                self.toast(self.tr5({ 'zh-CN': '该文档已不存在', 'zh-TW': '該文件已不存在', 'en': 'Document no longer exists', 'ja': 'この文書は存在しません', 'ko': '문서가 존재하지 않습니다', 'fr': 'Ce document n’existe plus', 'es': 'Este documento ya no existe' }), 'warn');
                return;
              }
              self.closeSessionSummaryModal();
              if (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.openDocById === 'function') {
                self.switchOsSpace('reader');
                UnifiedStudio.openDocById(targetDocId);
              } else if (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.open === 'function') {
                self.switchOsSpace('reader');
                UnifiedStudio.open('read');
              } else if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.openById) {
                WorkModePdfReader.openById(targetDocId);
              }
            });
          });

          listEl.querySelectorAll('[data-summary-jump-task]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const targetTaskId = btn.dataset.summaryJumpTask;
              self.closeSessionSummaryModal();
              if (typeof TaskBrain !== 'undefined') {
                if (typeof TaskBrain.openTaskRef === 'function') {
                  TaskBrain.openTaskRef(targetTaskId);
                } else if (typeof TaskBrain.openResultWindow === 'function') {
                  TaskBrain.openResultWindow(targetTaskId);
                }
              }
            });
          });


          const _docHintEl = document.getElementById('summaryDocArchiveHint');
          if (_docHintEl) {
            const _activeDocsNow = (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.collectActiveDocs)
              ? ArchivedDocStore.collectActiveDocs()
              : [];
            if (_activeDocsNow.length > 0) {
              const _nD = _activeDocsNow.length;
              _docHintEl.textContent = this.tr5({
                'zh-CN': '当前会话关联 ' + _nD + ' 份阅读文档，结束会话后将自动移入「记忆 → 文档归档」并清空当前阅读列表。',
                'zh-TW': '目前會話關聯 ' + _nD + ' 份閱讀文件，結束會話後將自動移入「記憶 → 文件歸檔」並清空目前閱讀清單。',
                'en': _nD + ' active reading document(s) will be moved to Memory → Archived Docs and cleared from the reading list when this session ends.',
                'ja': '現在の会話に関連する ' + _nD + ' 件の文書は、会話終了時に「メモリ → アーカイブ文書」へ自動移動されます。',
                'ko': '현재 대화에 연결된 ' + _nD + '개의 문서는 세션 종료 시 「메모리 → 보관 문서」로 자동 이동됩니다.',
                'fr': _nD + ' document(s) actif(s) seront déplacés vers Mémoire → Documents archivés à la fin de la session.',
                'es': _nD + ' documento(s) activo(s) se moverán a Memoria → Documentos archivados al finalizar la sesión.'
              });
              _docHintEl.classList.remove('hidden');
            } else {
              _docHintEl.classList.add('hidden');
            }
          }
          document.getElementById('sessionSummaryModal').classList.remove('hidden');
          if (typeof this.syncSummaryModalTyping === 'function') this.syncSummaryModalTyping();
          listEl.scrollTop = listEl.scrollHeight;
        },

        syncSummaryModalTyping: function () {
          const modal = document.getElementById('sessionSummaryModal');
          const listEl = document.getElementById('summaryMsgList');
          if (!modal || !listEl || modal.classList.contains('hidden')) return;
          const existing = document.getElementById('summaryLiveTypingRow');
          const isThinking = AppState.convState === 'thinking';
          if (!isThinking) {
            if (existing) existing.remove();
            return;
          }
          if (!existing) {
            const row = document.createElement('div');
            row.id = 'summaryLiveTypingRow';
            row.className = 'summary-chat-row is-assistant';
            row.innerHTML =
              '<span class="summary-avatar-mini" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 128 128" fill="none"><path d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="currentColor" stroke-width="11" stroke-linecap="round"/><ellipse cx="43.44" cy="86.72" rx="6" ry="10.5" transform="rotate(-13.5 43.44 86.72)" fill="currentColor"/><ellipse cx="77.77" cy="86.72" rx="6" ry="10.5" transform="rotate(13.5 77.77 86.72)" fill="currentColor"/></svg></span>' +
              '<div class="summary-bubble-col">' +
                '<div class="msg-bubble" style="padding:10px 14px;"><span class="ios-typing-dots" aria-label="Thinking"><span></span><span></span><span></span></span></div>' +
              '</div>';
            listEl.appendChild(row);
            listEl.scrollTop = listEl.scrollHeight;
          }
        },

        closeSessionSummaryModal: function () {
          const tRow = document.getElementById('summaryLiveTypingRow');
          if (tRow) tRow.remove();
          document.getElementById('sessionSummaryModal').classList.add('hidden');
        },

        /* ---------- 重新引导（开发） ---------- */
        triggerDevReonboard: async function () {
          if (!DEBUG_MODE) return;
          const ok = await this.confirm(t('reonboardConfirmTitle'), t('reonboardConfirmMsg'));
          if (!ok) return;
          await Conversation.applyAlwaysListen(false, false);
          this.closeWorkspace();
          AppState.settings = Store.saveSettings({ onboarded: false, personaLocked: false, voiceLocked: false });
          AppState.onboardingStep = 0;
          this.openWelcome();
        },

        /* ---------- 全部界面事件绑定 ---------- */
        bindEvents: function () {
          const self = this;

          function onLanguageChange(e) {
            self.applyLanguage(e.target.value, true);
          }
          document.getElementById('topLangSelect').addEventListener('change', onLanguageChange);
          document.getElementById('welcomeLangSelect').addEventListener('change', onLanguageChange);
          document.getElementById('wsLangSelect').addEventListener('change', onLanguageChange);

          const skinSelectEl = document.getElementById('topSkinSelect');
 if (skinSelectEl) {
   this.ensureSkinSelectHasMonoOption(skinSelectEl);
   const _bootTheme = (AppState.settings && AppState.settings.theme) || document.documentElement.getAttribute('data-theme') || 'mono';
   skinSelectEl.value = (_bootTheme === 'dark' || _bootTheme === 'light' || _bootTheme === 'mono') ? _bootTheme : 'mono';
   skinSelectEl.addEventListener('change', function (e) {
     const v = e.target.value;
     const val = (v === 'dark' || v === 'light' || v === 'mono') ? v : 'mono';
     try { if (window.localStorage) window.localStorage.setItem('ayn_preferred_theme_v1', val); } catch (_) { }
     AppState.settings = Store.saveSettings({ theme: val });
     document.documentElement.setAttribute('data-theme', val);
     if (document.body) document.body.setAttribute('data-theme', val);
     if (typeof AynAppearanceStore !== 'undefined' && AynAppearanceStore.update) {
       AynAppearanceStore.update({ theme: val });
     }
     if (typeof syncAyuniFaviconAndSlots === 'function') {
       try { syncAyuniFaviconAndSlots(); } catch (_) { }
     }
   });
 }
          /* [theme-fix] 已移除 auto 系统主题监听（auto 模式已废弃） */

          document.getElementById('welcomeStartBtn').addEventListener('click', function () {
            if (self._welcomePreviewMode || (AppState && AppState.settings && AppState.settings.onboarded)) {
              self.closeWelcome();
            } else {
              self.openOnboarding(true);
            }
          });
          const welBackBtn = document.getElementById('welcomeBackBtn');
          if (welBackBtn) {
            welBackBtn.addEventListener('click', function () { self.closeWelcome(); });
          }

          document.querySelectorAll('#welcomeSkinSwitcher [data-wel-theme]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const th = btn.getAttribute('data-wel-theme');
              if (!th) return;
              try { window.localStorage.setItem('ayn_preferred_theme_v1', th); } catch (_) {}
              AppState.settings = Store.saveSettings({ theme: th });
              document.documentElement.setAttribute('data-theme', th);
              if (document.body) document.body.setAttribute('data-theme', th);
              if (typeof AynAppearanceStore !== 'undefined' && AynAppearanceStore.update) {
                AynAppearanceStore.update({ theme: th });
              }
              const skinSel = document.getElementById('topSkinSelect');
              if (skinSel) skinSel.value = th;
              if (typeof syncAyuniFaviconAndSlots === 'function') {
                try { syncAyuniFaviconAndSlots(); } catch (_) {}
              }
              self.syncWelcomeSkinButtons();
            });
          });
          const topBrandBtn = document.getElementById('topBrandHomeBtn');
          if (topBrandBtn) {
            topBrandBtn.addEventListener('click', function () { self.openWelcome(true); });
          }
          window.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape') {
              const qrEl = document.getElementById('welcomeQrPopover');
              if (qrEl && !qrEl.classList.contains('hidden')) {
                qrEl.classList.add('hidden');
                return;
              }
              if (self._welcomePreviewMode) {
                const wsEl = document.getElementById('welcomeScreen');
                if (wsEl && !wsEl.classList.contains('hidden')) {
                  self.closeWelcome();
                }
              }
            }
          });
          self.syncWelcomeSkinButtons();
          self.renderWelcomeDownloads();
          const unlockForm = document.getElementById('lockUnlockForm');
          if (unlockForm) {
            unlockForm.addEventListener('submit', async function (e) {
              e.preventDefault();
              const inp = document.getElementById('lockUnlockInput');
              await LockScreen.unlock(inp ? inp.value : '');
            });
          }
          document.getElementById('openWorkspaceBtn').addEventListener('click', function () {
            const pop = document.getElementById('topMorePopover');
            if (pop) pop.classList.add('hidden');
            self.openWorkspace('model');
          });
          const topAppBtn = document.getElementById('topOpenAppearanceBtn');
          if (topAppBtn) {
            topAppBtn.addEventListener('click', function () {
              const pop = document.getElementById('topMorePopover');
              if (pop) pop.classList.add('hidden');
              if (typeof AynCustomizer !== 'undefined') {
                if (typeof AynCustomizer.open === 'function') {
                  AynCustomizer.open();
                } else if (AynCustomizer._activeInstance && typeof AynCustomizer._activeInstance.open === 'function') {
                  AynCustomizer._activeInstance.open();
                } else if (typeof AynCustomizer.mount === 'function') {
                  const inst = AynCustomizer.mount({ orb: typeof orb !== 'undefined' ? orb : null });
                  if (inst && typeof inst.open === 'function') inst.open();
                }
              } else if (typeof window.openAynAppearanceCustomizer === 'function') {
                window.openAynAppearanceCustomizer();
              }
            });
          }
          document.querySelectorAll('[data-os-theme]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const _rawOs = btn.getAttribute('data-os-theme');
              const val = (_rawOs === 'dark' || _rawOs === 'light' || _rawOs === 'mono') ? _rawOs : 'mono';
              try { if (window.localStorage) window.localStorage.setItem('ayn_preferred_theme_v1', val); } catch (_) {}
              AppState.settings = Store.saveSettings({ theme: val });
              document.documentElement.setAttribute('data-theme', val);
              if (document.body) document.body.setAttribute('data-theme', val);
              if (typeof AynAppearanceStore !== 'undefined' && AynAppearanceStore.update) {
                AynAppearanceStore.update({ theme: val });
              }
              if (typeof syncAyuniFaviconAndSlots === 'function') {
                try { syncAyuniFaviconAndSlots(); } catch (_) {}
              }
              self.syncWelcomeSkinButtons();
            });
          });
          const navAsst = document.getElementById('osNavAssistant');
          const navRead = document.getElementById('osNavReader');
          const navMem = document.getElementById('osNavMemory');
          const navTask = document.getElementById('providerTaskPill');
          if (navAsst) navAsst.addEventListener('click', function () { self.switchOsSpace('assistant'); });
          if (navRead) navRead.addEventListener('click', function () { self.switchOsSpace('reader'); });
          if (navMem) navMem.addEventListener('click', function () { self.switchOsSpace('memory'); });
          const navMsg = document.getElementById('osNavMessages');
          const navPub = document.getElementById('osNavPublic');
          if (navMsg) navMsg.addEventListener('click', function () {
            self.switchOsSpace('messages');
          });
          if (navPub) navPub.addEventListener('click', function () {
            self.switchOsSpace('public');
          });
          window.addEventListener('ayn-social-save-memory', function (ev) {
            try {
              const post = ev && ev.detail;
              if (!post || !post.text || typeof Store === 'undefined') return;
              const mems = Store.getMemories() || [];
              const nowTs = Date.now();
              mems.unshift({
                id: 'mem_soc_' + nowTs,
                title: (post.author_name || post.author_handle || 'Social') + (post.topic ? (' · #' + post.topic) : ''),
                category: 'social',
                summary: String(post.text).slice(0, 180),
                points: [String(post.text)],
                createdAt: nowTs
              });
              Store.saveMemories(mems);
              if (self.activeOsSpace === 'memory') self.renderOsMemorySpace();
            } catch (_) {}
          });
          if (navTask) {
            navTask.addEventListener('click', function (ev) {
              ev.stopImmediatePropagation();
              self.switchOsSpace('tasks');
            }, true);
          }
          document.querySelectorAll('[data-os-mem-sub]').forEach(function (b) {
            b.addEventListener('click', function () {
              self.osMemSubTab = b.getAttribute('data-os-mem-sub') || 'timeline';
              self.renderOsMemorySpace();
            });
          });
          const osMemQ = document.getElementById('osMemSearchInput');
          if (osMemQ) osMemQ.addEventListener('input', function () { self.renderOsMemorySpace(); });
          const osBmQ = document.getElementById('osBmSearchInput');
          if (osBmQ) osBmQ.addEventListener('input', function () { self.renderOsBookmarksSpace(); });
          const osArchQ = document.getElementById('osArchDocSearchInput');
          if (osArchQ) osArchQ.addEventListener('input', function () { self.renderOsArchivedDocsSpace(); });
          document.querySelectorAll('[data-os-task-sub]').forEach(function (b) {
            b.addEventListener('click', function () {
              self.osTaskSubTab = b.getAttribute('data-os-task-sub') || 'tasks';
              self.renderOsTasksSpace();
            });
          });
          const osTaskForm = document.getElementById('osCustomTaskForm');
          if (osTaskForm) {
            let _osTaskBlockSubmitUntil = 0;
            const _osTaskInp = document.getElementById('osCustomTaskInput');
            if (_osTaskInp) {
              _osTaskInp.addEventListener('keydown', function (e) {
                if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(e) : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process'))) {
                  if (e.key === 'Enter' || e.keyCode === 229 || e.which === 229) {
                    _osTaskBlockSubmitUntil = Date.now() + 200;
                  }
                }
              });
            }
            osTaskForm.addEventListener('submit', function (ev) {
              ev.preventDefault();
              const inp = document.getElementById('osCustomTaskInput');
              if (Date.now() < _osTaskBlockSubmitUntil || (window.AynImeGuard && window.AynImeGuard.isRecentComposition && window.AynImeGuard.isRecentComposition(inp, 120))) {
                return;
              }
              const val = inp ? String(inp.value || '').trim() : '';
              if (!val) return;
              if (!Store.hasActiveApiKey()) {
                self.toast(t('toastNeedKeyListen'), 'warn');
                self.openWorkspace('model');
                return;
              }
              inp.value = '';
              if (typeof TaskBrain !== 'undefined' && TaskBrain.enqueueOrAppend) {
                TaskBrain.enqueueOrAppend({ action: 'new', title: val.slice(0, 32), query: val });
                self.renderOsTasksSpace();
              }
            });
          }
          const stageDlgBtn = document.getElementById('stageCurrentDialogBtn');
          if (stageDlgBtn) {
            stageDlgBtn.addEventListener('click', function () {
              self.openSessionSummaryModal();
            });
          }
          const providerTaskBtn = document.getElementById('providerTaskPill');
          const taskBackdrop = document.getElementById('taskDrawerBackdrop');
          const closeImgLightboxBtn = document.getElementById('closeImageLightboxBtn');
          const imgLightboxModal = document.getElementById('imageLightboxModal');
          if (closeImgLightboxBtn && imgLightboxModal) {
            closeImgLightboxBtn.addEventListener('click', function () {
              imgLightboxModal.classList.add('hidden');
            });
            imgLightboxModal.addEventListener('click', function (ev) {
              if (ev.target === imgLightboxModal) imgLightboxModal.classList.add('hidden');
            });
          }

          const closeTaskBtn = document.getElementById('closeTaskDrawerBtn');
          WorkModePdfReader.bindEvents();
          self.renderStageDocChip = function () {
            const oldBar = document.getElementById('stageDocChipBar');
            if (oldBar) oldBar.remove();
          };

          const handleStageDocFile = async function (file) {
              if (!file) return;
              if (!Store.hasActiveApiKey()) {
                UI.toast(t('toastNeedKeyListen'), 'warn');
                self.openWorkspace('model');
                return;
              }
              const fName = String(file.name || '');
              const fMime = String(file.type || '');
              const isMd = fMime === 'text/markdown' || fMime === 'text/x-markdown' || /\.(md|markdown)$/i.test(fName);
              const isTxt = isMd || fMime === 'text/plain' || /\.txt$/i.test(fName);
              const isPdf = fMime === 'application/pdf' || /\.pdf$/i.test(fName);
              const isDocx = fMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || /\.docx$/i.test(fName);
              const isCsv = fMime === 'text/csv' || /\.csv$/i.test(fName);
              const isSheet = isCsv || fMime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || fMime === 'application/vnd.ms-excel' || /\.(xlsx|xls)$/i.test(fName);
              if (!isMd && !isPdf && !isTxt && !isDocx && !isSheet) {
                UI.toast(t('workPdfInvalidTypeErr'), 'warn');
                return;
              }
              try {
                let extracted = '';
                let info = {};
                if (isTxt) {
                  const t0 = Date.now();
                  const rawTxt = typeof file.text === 'function'
                    ? await file.text()
                    : await new Promise(function (resolve, reject) {
                        const r = new FileReader();
                        r.onload = function () { resolve(String(r.result || '')); };
                        r.onerror = function () { reject(r.error || new Error('read-txt-failed')); };
                        r.readAsText(file, 'utf-8');
                      });
                  const cleanTxt = String(rawTxt || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
                  const truncated = cleanTxt.length > 200000;
                  extracted = truncated ? cleanTxt.slice(0, 200000) : cleanTxt;
                  let mdRenderedHtml = '';
                  if (isMd && extracted) {
                    if (typeof UI !== 'undefined' && typeof UI.renderMarkdown === 'function') {
                      mdRenderedHtml = UI.renderMarkdown(extracted);
                    } else if (typeof window !== 'undefined' && window.marked && typeof window.marked.parse === 'function') {
                      const rawMdHtml = window.marked.parse(extracted, { gfm: true, breaks: true });
                      mdRenderedHtml = (typeof window.DOMPurify !== 'undefined' && typeof window.DOMPurify.sanitize === 'function')
                        ? window.DOMPurify.sanitize(rawMdHtml)
                        : rawMdHtml;
                    }
                  }
                  info = { isTxt: true, isMd: isMd, mdHtml: mdRenderedHtml, truncated: truncated, elapsedMs: Date.now() - t0 };
                } else if (isDocx) {
                  if (!window.mammoth || typeof window.mammoth.convertToHtml !== 'function') {
                    throw new Error(ayuniTr('docWordParserNotReady'));
                  }
                  const t0 = Date.now();
                  const ab = await file.arrayBuffer();
                  const htmlRes = await window.mammoth.convertToHtml({ arrayBuffer: ab });
                  const rawRes = await window.mammoth.extractRawText({ arrayBuffer: ab });
                  const cleanTxt = String((rawRes && rawRes.value) || '').replace(/\r\n/g, '\n').trim();
                  const truncated = cleanTxt.length > 200000;
                  extracted = truncated ? cleanTxt.slice(0, 200000) : cleanTxt;
                  // 清洗潜在脚本标签确保安全渲染
                  let safeHtml = String((htmlRes && htmlRes.value) || '');
                  try {
                    const dp = new DOMParser();
                    const parsedDoc = dp.parseFromString(safeHtml, 'text/html');
                    parsedDoc.querySelectorAll('script, iframe, object, embed').forEach(function (el) { el.remove(); });
                    parsedDoc.querySelectorAll('*').forEach(function (el) {
                      Array.from(el.attributes || []).forEach(function (attr) {
                        if (/^on/i.test(attr.name) || (/^(href|src)$/i.test(attr.name) && /^\s*javascript:/i.test(attr.value))) {
                          el.removeAttribute(attr.name);
                        }
                      });
                    });
                    safeHtml = parsedDoc.body ? parsedDoc.body.innerHTML : safeHtml;
                  } catch (_) {}
                  info = { isDocx: true, html: safeHtml, truncated: truncated, elapsedMs: Date.now() - t0 };
                } else if (isSheet) {
                  if (!window.XLSX || typeof window.XLSX.read !== 'function') {
                    throw new Error(ayuniTr('docSheetParserNotReady'));
                  }
                  const t0 = Date.now();
                  let wb;
                  if (isCsv) {
                    const csvText = typeof file.text === 'function' ? await file.text() : await new Response(file).text();
                    wb = window.XLSX.read(csvText, { type: 'string' });
                  } else {
                    const ab = await file.arrayBuffer();
                    wb = window.XLSX.read(ab, { type: 'array' });
                  }
                  const esc = UI.escapeHtml.bind(UI);
                  const sheetNames = Array.isArray(wb.SheetNames) ? wb.SheetNames : [];
                  const htmlParts = [];
                  const textParts = [];
                  let totalTruncated = false;
                  const MAX_PREVIEW_ROWS = 500;
                  const MAX_LLM_ROWS_PER_SHEET = 200;
                  const MAX_LLM_CHARS = 35000;

                  for (let sIdx = 0; sIdx < sheetNames.length; sIdx++) {
                    const sName = sheetNames[sIdx];
                    const ws = wb.Sheets[sName];
                    if (!ws) continue;
                    const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) || [];
                    const nonEmptyRows = rows.filter(function (r) {
                      return Array.isArray(r) && r.some(function (cell) { return String(cell === null || cell === undefined ? '' : cell).trim() !== ''; });
                    });
                    if (!nonEmptyRows.length) continue;
                    const totalRows = nonEmptyRows.length;
                    const maxCols = nonEmptyRows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);

                    const previewRows = nonEmptyRows.slice(0, MAX_PREVIEW_ROWS);
                    const rowHtml = previewRows.map(function (r, rIdx) {
                      const tag = rIdx === 0 ? 'th' : 'td';
                      const cells = [];
                      for (let c = 0; c < maxCols; c++) {
                        const v = r[c] === null || r[c] === undefined ? '' : String(r[c]);
                        cells.push('<' + tag + '>' + esc(v) + '</' + tag + '>');
                      }
                      return '<tr>' + cells.join('') + '</tr>';
                    }).join('');
                    const previewClipNote = totalRows > MAX_PREVIEW_ROWS ? ayuniTr('sheetPreviewClip', { n: MAX_PREVIEW_ROWS }) : '';
                    htmlParts.push(
                      '<div class="sheet-section">' +
                      '<div class="sheet-section-header"><span>' + esc(sName) + '</span><span>' + esc(ayuniTr('sheetDimLabel', { rows: totalRows, cols: maxCols })) + esc(previewClipNote) + '</span></div>' +
                      '<div class="sheet-table-wrap"><table class="sheet-table"><tbody>' + rowHtml + '</tbody></table></div>' +
                      '</div>'
                    );

                    const llmRows = nonEmptyRows.slice(0, MAX_LLM_ROWS_PER_SHEET);
                    if (totalRows > MAX_LLM_ROWS_PER_SHEET) totalTruncated = true;
                    const sheetHeader = '### 工作表: ' + sName + ' (' + totalRows + ' 行 × ' + maxCols + ' 列' + (totalRows > MAX_LLM_ROWS_PER_SHEET ? '，已截取前 ' + MAX_LLM_ROWS_PER_SHEET + ' 行' : '') + ')';
                    const csvLines = llmRows.map(function (r) {
                      return r.map(function (cell) {
                        return String(cell === null || cell === undefined ? '' : cell).replace(/[\r\n]+/g, ' ').replace(/\t/g, ' ');
                      }).join(' | ');
                    });
                    textParts.push(sheetHeader + '\n' + csvLines.join('\n'));
                  }

                  let combinedText = textParts.join('\n\n').trim();
                  if (combinedText.length > MAX_LLM_CHARS) {
                    combinedText = combinedText.slice(0, MAX_LLM_CHARS) + '\n...（表格内容较长，已截断至前 ' + MAX_LLM_CHARS + ' 字）';
                    totalTruncated = true;
                  }
                  extracted = combinedText;
                  info = {
                    isSheet: true,
                    html: htmlParts.join(''),
                    sheetCount: sheetNames.length,
                    truncated: totalTruncated,
                    elapsedMs: Date.now() - t0
                  };
                } else {
                  extracted = await LocalPdfParser.extractText(file);
                  info = LocalPdfParser.lastDebugInfo || {};
                }
                if (!extracted || !extracted.trim()) {
                  Logger.warn('pdf', '文档未提取到可用文本', info);
                  UI.toast(t('workPdfNoTextErr'), 'warn');
                  return;
                }
                const _tdEl = document.getElementById('taskDrawerBackdrop'); if (_tdEl) _tdEl.classList.add('hidden');
                const docEntry = WorkModePdfReader.registerDoc(file, extracted.trim(), info);
                WorkModePdfReader.currentDoc = docEntry;
                if (typeof SessionDocStore !== 'undefined' && SessionDocStore.add) {
                  SessionDocStore.add(docEntry);
                } else {
                  AppState.stageActiveDoc = docEntry;
                }
                if (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.syncSessionDocs === 'function') {
                  UnifiedStudio.syncSessionDocs();
                }
                if (AppState.sessionInputMode !== 'text' && AppState.sessionInputMode !== 'voice' && typeof self.enterTextSessionMode === 'function') {
                  self.enterTextSessionMode();
                }
                const nowTs = Date.now();
                const kindLabel = isMd ? ayuniTr('docKindMd') : (isTxt ? ayuniTr('docKindTxt') : (isDocx ? ayuniTr('docKindWord') : (isSheet ? ayuniTr('docKindSheet') : ayuniTr('docKindPdf'))));
                AppState.turns = (AppState.turns || []).concat([{
                  role: 'user',
                  type: 'pdf_upload',
                  pdfDocId: docEntry.id,
                  pdfFileName: docEntry.fileName,
                  pdfChars: docEntry.text.length,
                  text: ayuniTr('docUploadedSummary', { kind: kindLabel, name: docEntry.fileName, n: docEntry.text.length }),
                  at: nowTs
                }]);
                Store.saveTurns(AppState.turns);
                AppState.lastTurnAt = nowTs;
                UI.updateIdleArchivePrompt();
                if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
                const _docCnt = (typeof SessionDocStore !== 'undefined' && SessionDocStore.getAll) ? SessionDocStore.getAll().length : 1;
                UI.toast(UI.tr5({
                  'zh-CN': '已载入「' + docEntry.fileName + '」（当前会话共 ' + _docCnt + ' 份文档），可直接提问或在对话记录中点击阅读',
                  'zh-TW': '已載入「' + docEntry.fileName + '」（目前會話共 ' + _docCnt + ' 份文件），可直接提問或在對話記錄中點擊閱讀',
                  'en': 'Loaded "' + docEntry.fileName + '" (' + _docCnt + ' doc(s) in session). Ask anytime or open from chat history.',
                  'ja': '「' + docEntry.fileName + '」を読み込みました（現在の会話 ' + _docCnt + ' 件）。このまま質問または履歴から閲覧できます。',
                  'ko': '「' + docEntry.fileName + '」 문서를 불러왔습니다(현재 대화 ' + _docCnt + '건). 바로 질문하거나 대화 기록에서 열 수 있습니다.',
                  'fr': '« ' + docEntry.fileName + ' » chargé (' + _docCnt + ' doc(s) dans la session). Posez vos questions ou ouvrez-le depuis l’historique.',
                  'es': '«' + docEntry.fileName + '» cargado (' + _docCnt + ' doc(s) en la sesión). Pregunta o ábrelo desde el historial.'
                }), 'success');
                const _inpFocus = document.getElementById('textSessionInput');
                if (_inpFocus) { try { _inpFocus.focus(); } catch (_) {} }
              } catch (err) {
                const msg = err && err.message ? err.message : String(err);
                Logger.error('pdf', 'PDF 解析异常', { file: file.name, error: msg });
                UI.toast(msg, 'error');
              }
          };

          const handleStageRemoteMd = async function (remoteDoc) {
              if (!remoteDoc || !remoteDoc.text) return;
              const virtualFile = { name: remoteDoc.fileName || 'remote.md', type: 'text/markdown' };
              const info = Object.assign({ isTxt: true, isMd: true, isRemote: true, sourceUrl: remoteDoc.sourceUrl || '', mdHtml: remoteDoc.mdHtml || '' }, remoteDoc.info || {});
              const docEntry = WorkModePdfReader.registerDoc(virtualFile, remoteDoc.text, info);
              docEntry.kind = 'md';
              docEntry.html = remoteDoc.mdHtml || '';
              docEntry.sourceUrl = remoteDoc.sourceUrl || '';
              docEntry.source = 'remote_md';
              docEntry.isUploaded = true;
              WorkModePdfReader.currentDoc = docEntry;
              if (typeof SessionDocStore !== 'undefined' && SessionDocStore.add) {
                SessionDocStore.add(docEntry);
              } else {
                AppState.stageActiveDoc = docEntry;
              }
              if (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.syncSessionDocs === 'function') {
                UnifiedStudio.syncSessionDocs();
              }
              if (AppState.sessionInputMode !== 'text' && AppState.sessionInputMode !== 'voice' && typeof self.enterTextSessionMode === 'function') {
                self.enterTextSessionMode();
              }
              const nowTs = Date.now();
              const kindLabel = ayuniTr('docKindMd');
              AppState.turns = (AppState.turns || []).concat([{
                role: 'user',
                type: 'pdf_upload',
                pdfDocId: docEntry.id,
                pdfFileName: docEntry.fileName,
                pdfChars: docEntry.text.length,
                sourceUrl: docEntry.sourceUrl,
                text: ayuniTr('docUploadedSummary', { kind: kindLabel, name: docEntry.fileName, n: docEntry.text.length }),
                at: nowTs
              }]);
              Store.saveTurns(AppState.turns);
              AppState.lastTurnAt = nowTs;
              UI.updateIdleArchivePrompt();
              if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
              const _docCnt = (typeof SessionDocStore !== 'undefined' && SessionDocStore.getAll) ? SessionDocStore.getAll().length : 1;
              UI.toast(UI.tr5({
                'zh-CN': '已载入远程 MD「' + docEntry.fileName + '」（当前会话共 ' + _docCnt + ' 份文档），可直接提问或在对话记录中点击阅读',
                'zh-TW': '已載入遠端 MD「' + docEntry.fileName + '」（目前會話共 ' + _docCnt + ' 份文件），可直接提問或在對話記錄中點擊閱讀',
                'en': 'Loaded remote MD "' + docEntry.fileName + '" (' + _docCnt + ' doc(s) in session). Ask anytime or open from chat history.',
                'ja': 'リモート MD「' + docEntry.fileName + '」を読み込みました（現在の会話 ' + _docCnt + ' 件）。このまま質問または履歴から閲覧できます。',
                'ko': '원격 MD「' + docEntry.fileName + '」 문서를 불러왔습니다(현재 대화 ' + _docCnt + '건). 바로 질문하거나 대화 기록에서 열 수 있습니다.',
                'fr': 'MD distant « ' + docEntry.fileName + ' » chargé (' + _docCnt + ' doc(s) dans la session).',
                'es': 'MD remoto «' + docEntry.fileName + '» cargado (' + _docCnt + ' doc(s) en la sesión).'
              }), 'success');
              const _inpFocus = document.getElementById('textSessionInput');
              if (_inpFocus) { try { _inpFocus.focus(); } catch (_) {} }
          };

          const pdfInput = document.getElementById('workPdfFileInput');
          if (pdfInput) {
            pdfInput.addEventListener('change', async function (ev) {
              const file = ev.target && ev.target.files && ev.target.files[0];
              ev.target.value = '';
              if (!file) return;
              await handleStageDocFile(file);
            });
          }

          if (providerTaskBtn && taskBackdrop) {
            providerTaskBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              if (typeof TaskBrain !== 'undefined' && TaskBrain.togglePopover) TaskBrain.togglePopover(providerTaskBtn);
              else TaskBrain.openDrawer();
            });
          }
          if (closeTaskBtn && taskBackdrop) {
            closeTaskBtn.addEventListener('click', function () {
              taskBackdrop.classList.add('hidden');
            });
          }
          if (taskBackdrop) {
            taskBackdrop.addEventListener('click', function (e) {
              if (e.target.id === 'taskDrawerBackdrop') taskBackdrop.classList.add('hidden');
            });
          }
          const orbBtnEl = document.getElementById('orbButton');
          if (orbBtnEl) {
            let lastPetAt = 0;
            orbBtnEl.addEventListener('pointerenter', function () {
              if (orb) orb.setHover(true);
            });
            orbBtnEl.addEventListener('pointerleave', function () {
              if (orb) orb.setHover(false);
            });
            orbBtnEl.addEventListener('pointermove', function () {
              const now = Date.now();
              if (orb && now - lastPetAt > 420) {
                lastPetAt = now;
                orb.pet(0.55);
              }
            });
            orbBtnEl.addEventListener('click', function () {
              if (orb) orb.pet(1.7);
              setTimeout(function () {
                self.openSessionSummaryModal();
              }, 95);
            });
            const stageEl = document.querySelector('.main-stage');
            if (stageEl) {
              stageEl.addEventListener('pointermove', function (ev) {
                if (!orb) return;
                const rect = orbBtnEl.getBoundingClientRect();
                if (!rect.width) return;
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                const nx = (ev.clientX - cx) / Math.max(140, rect.width * 1.4);
                const ny = (ev.clientY - cy) / Math.max(140, rect.height * 1.4);
                orb.setGaze(nx, ny);
              });
              stageEl.addEventListener('pointerleave', function () {
                if (orb) orb.setGaze(0, 0);
              });
            }
          }
const moreBtn = document.getElementById('topMoreBtn');
          const morePop = document.getElementById('topMorePopover');
          function closeMorePopover() {
            if (morePop && !morePop.classList.contains('hidden')) {
              morePop.classList.add('hidden');
              if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false');
            }
          }
          if (moreBtn && morePop) {
            moreBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              const nextHidden = !morePop.classList.contains('hidden');
              morePop.classList.toggle('hidden', nextHidden);
              moreBtn.setAttribute('aria-expanded', String(!nextHidden));
            });
            document.addEventListener('click', function (e) {
              if (!morePop.contains(e.target) && e.target !== moreBtn) {
                closeMorePopover();
              }
            });
          }

          /* providerPill 已合并至 providerTaskPill */

          const mTaskBtn = document.getElementById('mobileProviderTaskBtn');
          if (mTaskBtn) {
            mTaskBtn.addEventListener('click', function () {
              closeMorePopover();
              TaskBrain.openDrawer();
            });
          }
          const topLockBtn = document.getElementById('topLockNowBtn');
          if (topLockBtn) {
            topLockBtn.addEventListener('click', function () {
              closeMorePopover();
              LockScreen.requestLock('topbar_button');
            });
          }

          const openHelpBtn = document.getElementById('topOpenHelpBtn');
          if (openHelpBtn) {
            openHelpBtn.addEventListener('click', function () {
              closeMorePopover();
              if (typeof HelpReader !== 'undefined' && HelpReader.open) {
                HelpReader.open();
              }
            });
          }

          const checkConnBtn = document.getElementById('topCheckConnBtn');
          if (checkConnBtn) {
            checkConnBtn.addEventListener('click', function () {
              closeMorePopover();
              if (!Store.hasActiveApiKey()) {
                self.openWorkspace('model');
                self.toast(t('toastNeedKeyListen'), 'warn');
              } else {
                self.verifyActiveProvider().then(function (res) {
                  self.toast(res.ok ? t('toastConnOk') : t('toastConnErr', { err: res.error }), res.ok ? 'success' : 'error');
                });
              }
            });
          }
          const masterListenEl = document.getElementById('masterListenBtn');
          if (masterListenEl) {
            masterListenEl.addEventListener('click', function () {
              if (!self.isVoiceFeatureEnabled()) return;
              if (typeof UI !== 'undefined' && UI.enterVoiceSessionMode) {
                UI.enterVoiceSessionMode();
              } else {
                AppState.sessionInputMode = 'voice';
                AppState.textMode = false;
                Conversation.toggleMasterListen();
              }
            });
          }
                              const voiceMainBtnEl = document.getElementById('voiceSessionMainBtn');
          if (voiceMainBtnEl) {
            voiceMainBtnEl.addEventListener('click', function () {
              if (!self.isVoiceFeatureEnabled()) return;
              AppState.sessionInputMode = 'voice';
              AppState.textMode = false;
              if (AppState.settings.alwaysListen) {
                AppState.settings = Store.saveSettings({ alwaysListen: false });
                if (typeof stt !== 'undefined' && stt && stt.stop) stt.stop();
                if (typeof meter !== 'undefined' && meter && meter.stop) meter.stop();
                if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel();
                if (typeof orb !== 'undefined' && orb) { orb.setMuted(true); orb.setState('idle'); }
                if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) { pdfReaderOrb.setMuted(true); pdfReaderOrb.setState('idle'); }
                if (typeof Conversation !== 'undefined' && typeof Conversation.applyAlwaysListen === 'function') {
                  Conversation.applyAlwaysListen(false, false);
                } else if (typeof UI !== 'undefined' && UI.renderStateUI) {
                  UI.renderStateUI();
                }
              } else {
                Conversation.toggleMasterListen();
              }
            });
          }

          const silentTextChoiceBtn = document.getElementById('enterSilentTextBtn');
          if (silentTextChoiceBtn) {
            silentTextChoiceBtn.addEventListener('click', function () {
              if (typeof UI !== 'undefined' && UI.enterTextSessionMode) {
                UI.enterTextSessionMode();
              }
            });
          }

          const textSessCapsule = document.getElementById('textSessionCapsule');
          let textSessInput = document.getElementById('textSessionInput');
          if (textSessInput && textSessInput.tagName === 'INPUT') {
            const ta = document.createElement('textarea');
            ta.id = textSessInput.id;
            ta.className = (textSessInput.className || 'text-session-input') + ' text-session-textarea';
            ta.rows = 1;
            ta.placeholder = self.getShortComposerPlaceholder();
            ta.value = textSessInput.value || '';
            ta.disabled = !!textSessInput.disabled;
            if (textSessInput.getAttribute('aria-label')) ta.setAttribute('aria-label', textSessInput.getAttribute('aria-label'));
            textSessInput.parentNode.replaceChild(ta, textSessInput);
            textSessInput = ta;
          }
          const autoResizeTextSessionInput = function () {
            if (!textSessInput || textSessInput.tagName !== 'TEXTAREA') return;
            textSessInput.style.height = 'auto';
            textSessInput.style.height = Math.min(120, Math.max(34, textSessInput.scrollHeight)) + 'px';
          };
          const textSessMic = document.getElementById('textSessionMicBtn');
          const textSessSend = document.getElementById('textSessionSendBtn');
          const textWorkHoldBtn = document.getElementById('textCapsuleWorkHoldBtn');

          // Compact single-line composer bar: [upload/left] [textarea flex:1] [mic + send/right]
          if (textSessCapsule && textSessInput && !textSessCapsule.querySelector('.composer-actions-left')) {
            const workWrap = textWorkHoldBtn ? (textWorkHoldBtn.closest('.text-capsule-work-wrap') || textWorkHoldBtn) : null;
            const leftGrp = document.createElement('div');
            leftGrp.className = 'composer-actions-left';
            const rightGrp = document.createElement('div');
            rightGrp.className = 'composer-actions-right';

            if (workWrap) leftGrp.appendChild(workWrap);
            const quickModelBtn = document.createElement('button');
            quickModelBtn.id = 'stageModelQuickBtn';
            quickModelBtn.type = 'button';
            quickModelBtn.className = 'stage-model-quick-btn';
            quickModelBtn.setAttribute('data-tip-pos', 'top');
            quickModelBtn.setAttribute('aria-expanded', 'false');
            quickModelBtn.innerHTML = '<span class="smq-ico" aria-hidden="true"></span>';
            quickModelBtn.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              self.toggleStageModelQuickMenu(quickModelBtn);
            });
            leftGrp.appendChild(quickModelBtn);
            if (textSessMic) rightGrp.appendChild(textSessMic);
            if (textSessSend) rightGrp.appendChild(textSessSend);

            textSessCapsule.classList.add('is-single-line-composer');
            textSessCapsule.appendChild(leftGrp);
            textSessCapsule.appendChild(textSessInput);
            textSessCapsule.appendChild(rightGrp);
            self.syncStageModelQuickBtn();

            document.addEventListener('pointerdown', function (ev) {
              if (!self._quickModelMenuOpen) return;
              if (ev.target && ev.target.closest && (ev.target.closest('#stageModelQuickMenu') || ev.target.closest('#stageModelQuickBtn'))) return;
              self.closeStageModelQuickMenu();
            });
            document.addEventListener('keydown', function (ev) {
              if (ev.key === 'Escape' && self._quickModelMenuOpen) {
                self.closeStageModelQuickMenu();
              }
            });
            textSessCapsule.addEventListener('dragover', function (ev) {
              ev.preventDefault();
              textSessCapsule.classList.add('is-drag-over');
            });
            textSessCapsule.addEventListener('dragleave', function (ev) {
              if (!textSessCapsule.contains(ev.relatedTarget)) {
                textSessCapsule.classList.remove('is-drag-over');
              }
            });
            textSessCapsule.addEventListener('drop', function (ev) {
              ev.preventDefault();
              textSessCapsule.classList.remove('is-drag-over');
              const files = ev.dataTransfer && ev.dataTransfer.files;
              if (files && files.length && typeof handleStageDocFile === 'function') {
                handleStageDocFile(files[0]);
              }
            });
          }
          const textModeMenu = document.getElementById('textCapsuleModeMenu');
          const textModeIconEl = document.getElementById('textCapsuleModeIcon');
          const textWorkLabelEl = document.getElementById('textCapsuleWorkLabel');

          const ICON_CHAT_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
          const ICON_TASK_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>';

          let selectedCapsuleIntent = 'chat';
          const syncCapsuleIntentUI = function () {
            const isTask = (selectedCapsuleIntent === 'task');
            if (textModeIconEl) {
              textModeIconEl.innerHTML = isTask ? ICON_TASK_SVG : ICON_CHAT_SVG;
              textModeIconEl.style.color = isTask ? 'var(--sky)' : 'var(--accent)';
            }
            if (textWorkLabelEl) {
              textWorkLabelEl.textContent = isTask ? t('modeTaskShort') : t('modeChatShort');
            }
            if (textModeMenu) {
              textModeMenu.querySelectorAll('[data-capsule-intent]').forEach(function (item) {
                const active = (item.dataset.capsuleIntent === selectedCapsuleIntent);
                item.classList.toggle('is-selected', active);
                item.setAttribute('aria-checked', String(active));
              });
            }
          };

          const closeCapsuleModeMenu = function () {
            if (textModeMenu && !textModeMenu.classList.contains('hidden')) {
              textModeMenu.classList.add('hidden');
            }
          };

          const sendSilentText = function (forceTask) {
            if (!textSessInput) return;
            const readerBusy = (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.isFloatingBusy === 'function' && UnifiedStudio.isFloatingBusy());
            const busy = (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking') || readerBusy;
            if (busy || textSessInput.disabled) {
              if (readerBusy && typeof UI !== 'undefined' && UI.toast) {
                UI.toast(UI.tr5({
                  'zh-CN': '阅读模式的提问正在回复中，请稍候…',
                  'zh-TW': '閱讀模式的提問正在回覆中，請稍候…',
                  'en': 'Your question in Reading Studio is still replying, please wait…',
                  'ja': 'リーディング画面の質問に回答中です。少々お待ちください…',
                  'ko': '읽기 모드의 질문에 답변 중입니다. 잠시만 기다려 주세요…',
                  'fr': 'Votre question dans l’espace lecture est en cours de réponse…',
                  'es': 'Tu pregunta en el modo lectura aún se está respondiendo…'
                }), 'info');
              }
              return;
            }
            const q = String(textSessInput.value || '').trim();
            if (!q) return;
            if (!Store.hasActiveApiKey()) {
              UI.toast(t('toastNeedKeyListen'), 'warn');
              UI.openWorkspace('model');
              return;
            }
            const shouldForceTask = !!forceTask || (selectedCapsuleIntent === 'task');
            AppState.sessionInputMode = 'text';
            AppState.textMode = true;
            AppState.forcedNextInputIntent = shouldForceTask ? 'task' : '';
            textSessInput.value = '';
            self.clearStageDraft();
            autoResizeTextSessionInput();
            closeCapsuleModeMenu();
            if (/书签/.test(q) && /https?:\/\//i.test(q) && typeof UI !== 'undefined' && typeof UI.importBookmarksFromText === 'function') {
              UI.importBookmarksFromText(q).then(function (cnt) {
                if (cnt > 0) {
                  if (UI.renderBookmarksTab) UI.renderBookmarksTab();
                  UI.toast(ayuniTr('bmBatchImportedToast', { n: cnt }), 'success');
                }
              });
              return;
            }
            if (typeof Conversation !== 'undefined' && typeof Conversation.runTurn === 'function') {
              Conversation.runTurn(q);
            }
          };

          // ---------- Composer Speech-to-Text Dictation (Web Speech API) ----------
          const MIC_IDLE_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';
          const MIC_REC_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3"/></svg>';
          const dictation = {
            active: false,
            recognition: null,
            prefix: '',
            suffix: '',
            finalText: '',
            interimText: ''
          };

          self.syncComposerMicUI = function () {
            const micBtn = document.getElementById('textSessionMicBtn');
            if (!micBtn) return;
            const tip = dictation.active
              ? self.tr5({
                  'zh-CN': '停止语音输入',
                  'zh-TW': '停止語音輸入',
                  'en': 'Stop voice input',
                  'ja': '音声入力を停止',
                  'ko': '음성 입력 중지',
                  'fr': 'Arrêter la dictée',
                  'es': 'Detener dictado'
                })
              : self.tr5({
                  'zh-CN': '语音输入转文字',
                  'zh-TW': '語音輸入轉文字',
                  'en': 'Voice to text',
                  'ja': '音声入力',
                  'ko': '음성 입력',
                  'fr': 'Dictée vocale',
                  'es': 'Dictado por voz'
                });
            micBtn.classList.toggle('is-recording', dictation.active);
            micBtn.setAttribute('aria-pressed', String(dictation.active));
            micBtn.setAttribute('aria-label', tip);
            micBtn.setAttribute('data-tip', tip);
            micBtn.innerHTML = dictation.active ? MIC_REC_SVG : MIC_IDLE_SVG;
            if (textSessCapsule) {
              textSessCapsule.classList.toggle('is-dictating', dictation.active);
            }
          };

          const applyDictationToInput = function () {
            if (!textSessInput) return;
            const spoken = (dictation.finalText + dictation.interimText).trim();
            const needLeadSpace = dictation.prefix && /[A-Za-z0-9]$/.test(dictation.prefix) && /^[A-Za-z0-9]/.test(spoken);
            const needTrailSpace = spoken && /[A-Za-z0-9]$/.test(spoken) && dictation.suffix && /^[A-Za-z0-9]/.test(dictation.suffix);
            const inserted = (needLeadSpace ? ' ' : '') + spoken + (needTrailSpace ? ' ' : '');
            textSessInput.value = dictation.prefix + inserted + dictation.suffix;
            const caretPos = (dictation.prefix + inserted).length;
            try { textSessInput.setSelectionRange(caretPos, caretPos); } catch (_) {}
            autoResizeTextSessionInput();
            if (typeof touchTextTypingActivity === 'function') touchTextTypingActivity();
          };

          self.stopComposerDictation = function (silent) {
            const rec = dictation.recognition;
            dictation.active = false;
            dictation.recognition = null;
            if (rec) {
              try { rec.onresult = null; rec.onerror = null; rec.onend = null; rec.stop(); } catch (_) {}
            }
            if (dictation.interimText) {
              dictation.finalText += dictation.interimText;
              dictation.interimText = '';
              applyDictationToInput();
            }
            self.syncComposerMicUI();
            if (!silent && textSessInput && !textSessInput.disabled) {
              try { textSessInput.focus(); } catch (_) {}
            }
          };

          const startComposerDictation = function () {
            if (!textSessInput || textSessInput.disabled) return;
            const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!SR) {
              self.toast(self.tr5({
                'zh-CN': '当前浏览器不支持语音转文字（请使用 Chrome / Edge / Safari 并在 HTTPS 或 localhost 下访问）',
                'zh-TW': '目前瀏覽器不支援語音轉文字（請使用 Chrome / Edge / Safari 並於 HTTPS 或 localhost 下開啟）',
                'en': 'Speech-to-text is not supported in this browser (use Chrome, Edge, or Safari over HTTPS / localhost)',
                'ja': 'このブラウザは音声入力に対応していません（Chrome / Edge / Safari をご利用ください）',
                'ko': '현재 브라우저는 음성 인식을 지원하지 않습니다 (Chrome / Edge / Safari 권장)',
                'fr': 'La dictée vocale n’est pas prise en charge par ce navigateur (utilisez Chrome, Edge ou Safari)',
                'es': 'El dictado por voz no es compatible con este navegador (usa Chrome, Edge o Safari)'
              }), 'warn');
              return;
            }
            try { if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel(); } catch (_) {}

            const curVal = String(textSessInput.value || '');
            const selStart = typeof textSessInput.selectionStart === 'number' ? textSessInput.selectionStart : curVal.length;
            const selEnd = typeof textSessInput.selectionEnd === 'number' ? textSessInput.selectionEnd : curVal.length;
            dictation.prefix = curVal.slice(0, selStart);
            dictation.suffix = curVal.slice(selEnd);
            dictation.finalText = '';
            dictation.interimText = '';

            const rec = new SR();
            rec.lang = (typeof getLangCode === 'function' ? getLangCode() : 'zh-CN') || 'zh-CN';
            rec.continuous = true;
            rec.interimResults = true;
            rec.maxAlternatives = 1;

            rec.onresult = function (ev) {
              let fin = '';
              let intr = '';
              for (let i = 0; i < ev.results.length; i++) {
                const res = ev.results[i];
                const txt = (res && res[0] && res[0].transcript) ? String(res[0].transcript) : '';
                if (res.isFinal) fin += txt;
                else intr += txt;
              }
              dictation.finalText = fin;
              dictation.interimText = intr;
              applyDictationToInput();
            };

            rec.onerror = function (ev) {
              const err = ev && ev.error ? String(ev.error) : '';
              if (err === 'aborted') return;
              if (err === 'not-allowed' || err === 'service-not-allowed') {
                self.toast(self.tr5({
                  'zh-CN': '麦克风权限被拒绝，请在浏览器地址栏允许访问麦克风',
                  'zh-TW': '麥克風權限被拒絕，請在瀏覽器網址列允許存取麥克風',
                  'en': 'Microphone permission denied. Please allow mic access in your browser.',
                  'ja': 'マイク権限が拒否されました。ブラウザの設定で許可してください。',
                  'ko': '마이크 권한이 거부되었습니다. 브라우저에서 마이크 접근을 허용해 주세요.',
                  'fr': 'Autorisation du microphone refusée. Veuillez l’autoriser dans votre navigateur.',
                  'es': 'Permiso de micrófono denegado. Permítelo en tu navegador.'
                }), 'error');
              } else if (err === 'audio-capture') {
                self.toast(self.tr5({
                  'zh-CN': '未检测到可用麦克风设备',
                  'zh-TW': '未偵測到可用麥克風裝置',
                  'en': 'No microphone device detected.',
                  'ja': '利用可能なマイクが見つかりません。',
                  'ko': '사용 가능한 마이크가 감지되지 않았습니다.',
                  'fr': 'Aucun microphone détecté.',
                  'es': 'No se detectó ningún micrófono.'
                }), 'warn');
              } else if (err === 'network') {
                self.toast(self.tr5({
                  'zh-CN': '语音识别服务连接失败，请检查网络或浏览器语音服务设置',
                  'zh-TW': '語音辨識服務連線失敗，請檢查網路或瀏覽器設定',
                  'en': 'Speech recognition network error. Check your connection or browser settings.',
                  'ja': '音声認識のネットワークエラーが発生しました。',
                  'ko': '음성 인식 네트워크 오류가 발생했습니다.',
                  'fr': 'Erreur réseau de reconnaissance vocale.',
                  'es': 'Error de red en el reconocimiento de voz.'
                }), 'warn');
              } else if (err === 'no-speech') {
                self.toast(self.tr5({
                  'zh-CN': '未检测到语音输入，已自动停止',
                  'zh-TW': '未偵測到語音輸入，已自動停止',
                  'en': 'No speech detected. Dictation stopped.',
                  'ja': '音声が検出されなかったため停止しました。',
                  'ko': '음성이 감지되지 않아 중지되었습니다.',
                  'fr': 'Aucune voix détectée. Dictée arrêtée.',
                  'es': 'No se detectó voz. Dictado detenido.'
                }), 'info');
              }
              self.stopComposerDictation(true);
            };

            rec.onend = function () {
              if (dictation.recognition === rec) {
                dictation.active = false;
                dictation.recognition = null;
                if (dictation.interimText) {
                  dictation.finalText += dictation.interimText;
                  dictation.interimText = '';
                  applyDictationToInput();
                }
                self.syncComposerMicUI();
              }
            };

            dictation.recognition = rec;
            dictation.active = true;
            self.syncComposerMicUI();
            try {
              rec.start();
            } catch (err) {
              self.stopComposerDictation(true);
              self.toast(self.tr5({
                'zh-CN': '无法启动语音识别，请稍后重试',
                'zh-TW': '無法啟動語音辨識，請稍後重試',
                'en': 'Failed to start speech recognition.',
                'ja': '音声認識を開始できませんでした。',
                'ko': '음성 인식을 시작할 수 없습니다.',
                'fr': 'Impossible de démarrer la dictée vocale.',
                'es': 'No se pudo iniciar el dictado por voz.'
              }), 'error');
            }
          };

          if (textSessMic) {
            self.syncComposerMicUI();
            textSessMic.addEventListener('click', function () {
              if (dictation.active) self.stopComposerDictation(false);
              else startComposerDictation();
            });
          }

          document.addEventListener('visibilitychange', function () {
            if (document.hidden && dictation.active) {
              self.stopComposerDictation(true);
            }
          });

          if (textSessSend) {
            textSessSend.addEventListener('click', function () {
              if (textSessSend.classList.contains('is-stop-mode')) {
                if (typeof Conversation !== 'undefined' && typeof Conversation.abortCurrentTurn === 'function') {
                  Conversation.abortCurrentTurn();
                }
                return;
              }
              if (dictation.active) self.stopComposerDictation(true);
              sendSilentText(false);
            });
          }
          const touchTextTypingActivity = function () {
            const hasRealDialog = (typeof Conversation !== 'undefined' && Conversation.hasUserConversation)
              ? Conversation.hasUserConversation(AppState.turns)
              : (AppState.turns && AppState.turns.length >= 2);
            if (hasRealDialog && AppState.convState === 'idle') {
              AppState.lastTurnAt = Date.now();
              if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.idlePromptShown && WorkModePdfReader.hideIdlePrompt) {
                WorkModePdfReader.hideIdlePrompt();
              }
              if (typeof UI !== 'undefined' && UI.updateIdleArchivePrompt) {
                UI.updateIdleArchivePrompt();
              }
            }
          };

          if (textSessInput) {
            const restoredDraft = self.loadStageDraft();
            if (restoredDraft && !textSessInput.value) {
              textSessInput.value = restoredDraft;
            }
            textSessInput.addEventListener('input', function () {
              autoResizeTextSessionInput();
              touchTextTypingActivity();
              clearTimeout(self._stageDraftTimer);
              const curVal = textSessInput.value;
              self._stageDraftTimer = setTimeout(function () {
                self.saveStageDraft(curVal);
              }, 200);
            });
            textSessInput.addEventListener('keydown', function (e) {
              const imeActive = window.AynImeGuard && typeof window.AynImeGuard.isActiveComposing === 'function'
                ? window.AynImeGuard.isActiveComposing(e)
                : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process');
              if (imeActive) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                // Prevent stray newline even if Safari fires a same-tick post-composition Enter
                if (window.AynImeGuard && typeof window.AynImeGuard.isRecentComposition === 'function' && window.AynImeGuard.isRecentComposition(e.target)) {
                  return;
                }
                if (dictation.active) self.stopComposerDictation(true);
                sendSilentText(false);
              }
              // Shift + Enter inserts a natural line break in the multi-line textarea
            });
            autoResizeTextSessionInput();
          }

          if (textModeMenu) {
            if (textModeMenu.parentElement !== document.body) {
              document.body.appendChild(textModeMenu);
            }
            const selectCapsuleIntent = function (intentVal) {
              selectedCapsuleIntent = (intentVal === 'task') ? 'task' : 'chat';
              syncCapsuleIntentUI();
              closeCapsuleModeMenu();
              if (textSessInput) {
                try { textSessInput.focus(); } catch (_) {}
              }
            };
            textModeMenu.querySelectorAll('[data-capsule-intent]').forEach(function (item) {
              item.addEventListener('pointerdown', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                selectCapsuleIntent(item.dataset.capsuleIntent);
              });
              item.addEventListener('click', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                selectCapsuleIntent(item.dataset.capsuleIntent);
              });
            });
            document.addEventListener('pointerdown', function (ev) {
              if (!textModeMenu.classList.contains('hidden')) {
                if (ev.target && ev.target.closest && (ev.target.closest('#textCapsuleModeMenu') || ev.target.closest('#textCapsuleWorkHoldBtn'))) {
                  return;
                }
                closeCapsuleModeMenu();
              }
            });
          }

          if (textWorkHoldBtn) {
            let lastMenuToggleAt = 0;
            const toggleCapsuleModeMenu = function () {
              const now = Date.now();
              if (now - lastMenuToggleAt < 220) return;
              lastMenuToggleAt = now;
              if (!textModeMenu) return;
              const willOpen = textModeMenu.classList.contains('hidden');
              if (willOpen) {
                if (textModeMenu.parentElement !== document.body) {
                  document.body.appendChild(textModeMenu);
                }
                const rect = textWorkHoldBtn.getBoundingClientRect();
                const menuW = 156;
                const menuH = 84;
                const leftPos = Math.max(12, Math.min(window.innerWidth - menuW - 12, Math.round(rect.left)));
                const spaceBelow = window.innerHeight - rect.bottom;
                const topPos = spaceBelow >= menuH + 12
                  ? Math.round(rect.bottom + 6)
                  : Math.max(12, Math.round(rect.top - menuH - 6));
                textModeMenu.style.left = leftPos + 'px';
                textModeMenu.style.top = topPos + 'px';
                textModeMenu.classList.remove('hidden');
              } else {
                textModeMenu.classList.add('hidden');
              }
            };
            textWorkHoldBtn.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              toggleCapsuleModeMenu();
            });
          }

          const composerWorkTrigger = document.getElementById('composerEnterWorkHoldBtn');
          if (composerWorkTrigger) {
            composerWorkTrigger.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              if (typeof UnifiedStudio !== 'undefined' && UnifiedStudio.open) {
                UnifiedStudio.open('read');
              } else if (typeof UI !== 'undefined' && UI.setWorkMode) {
                UI.setWorkMode(true, { endConversationFlow: false });
              }
            });
          }

          const pdfAskInput = document.getElementById('pdfTextSelectionInput');
          const pdfAskSend = document.getElementById('pdfTextSelectionSendBtn');
          const submitPdfTextQuestion = function () {
            if (!pdfAskInput) return;
            const busy = (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking');
            if (busy || pdfAskInput.disabled) {
              return;
            }
            const q = String(pdfAskInput.value || '').trim();
            if (!q) return;
            pdfAskInput.value = '';
            if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.explainOrDiscussSelection) {
              WorkModePdfReader.explainOrDiscussSelection(q);
            }
          };
          if (pdfAskSend) pdfAskSend.addEventListener('click', submitPdfTextQuestion);
          if (pdfAskInput) {
            pdfAskInput.addEventListener('input', touchTextTypingActivity);
            pdfAskInput.addEventListener('keydown', function (e) {
              if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(e) : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process'))) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitPdfTextQuestion();
              }
            });
          }

          const stageUploadBtn = document.getElementById('stageUploadDocBtn');
          if (stageUploadBtn) {
            stageUploadBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              if (!Store.hasActiveApiKey()) {
                UI.toast(t('toastNeedKeyListen'), 'warn');
                self.openWorkspace('model');
                return;
              }
              if (typeof RemoteMdService !== 'undefined' && typeof RemoteMdService.openUploadChoicePopover === 'function') {
                RemoteMdService.openUploadChoicePopover(stageUploadBtn, {
                  onLocal: function () {
                    const inp = document.getElementById('workPdfFileInput');
                    if (inp) inp.click();
                  },
                  onRemote: function () {
                    RemoteMdService.openImportModal({
                      onLoaded: handleStageRemoteMd
                    });
                  }
                });
              } else {
                const inp = document.getElementById('workPdfFileInput');
                if (inp) inp.click();
              }
            });
          }
          document.getElementById('stopArchiveBtn').addEventListener('click', function () { Conversation.stopConversationAndReview(); });

          document.getElementById('closeWorkspaceBtn').addEventListener('click', function () { self.closeWorkspace(); });
          document.getElementById('workspaceModal').addEventListener('click', function (e) {
            if (e.target.id === 'workspaceModal') self.closeWorkspace();
          });
          document.querySelectorAll('#workspaceModal .ws-tab[data-tab]').forEach(function (btn) {
            btn.addEventListener('click', function () { self.switchWorkspaceTab(btn.dataset.tab); });
          });
          document.getElementById('wsDevReonboardBtn').addEventListener('click', function () { self.triggerDevReonboard(); });

          // 记忆资料库
          document.getElementById('vaultSearchInput').addEventListener('input', function () { self.renderVaultTab(); });
          document.getElementById('vaultTopicSelect').addEventListener('change', function () { self.renderVaultTab(); });
          document.getElementById('vaultExportBtn').addEventListener('click', async function () {
            const nowIso = new Date().toISOString();
            const storageDump = {};

            try {
              if (typeof STORAGE_KEYS !== 'undefined' && STORAGE_KEYS) {
                Object.keys(STORAGE_KEYS).forEach(function (k) {
                  const sk = STORAGE_KEYS[k];
                  if (typeof sk === 'string' && sk) {
                    const val = safeGetItem(sk);
                    if (val !== null && val !== undefined) storageDump[sk] = String(val);
                  }
                });
              }
            } catch (_) {}

            try {
              if (typeof window !== 'undefined' && window.localStorage) {
                for (let i = 0; i < window.localStorage.length; i++) {
                  const key = window.localStorage.key(i);
                  if (!key || /^(?:site_auth_|ayuni_social_)/i.test(key)) continue;
                  if (/^(ayn|ayuni)[_.-]/i.test(key) || Object.prototype.hasOwnProperty.call(storageDump, key)) {
                    const val = window.localStorage.getItem(key);
                    if (val !== null && val !== undefined) storageDump[key] = String(val);
                  }
                }
              }
            } catch (_) {}

            let idbDump = {
              memories: Store.getMemories(),
              drafts: (typeof WriterDraftStore !== 'undefined' && WriterDraftStore.getAll) ? WriterDraftStore.getAll() : [],
              tasks: Store.getTaskState()
            };
            try {
              if (typeof AynIDB !== 'undefined' && AynIDB.ready && typeof AynIDB.exportAll === 'function') {
                idbDump = await AynIDB.exportAll();
              }
            } catch (_) {}

            const keyCount = Object.keys(storageDump).length;
            const backupPayload = {
              format: 'ayuni-full-backup',
              version: 2,
              exportedAt: nowIso,
              summary: {
                keys: keyCount,
                memories: Array.isArray(idbDump.memories) ? idbDump.memories.length : 0,
                memos: (typeof MemoStore !== 'undefined' && MemoStore.getAll) ? MemoStore.getAll().length : 0,
                schedules: (typeof ScheduleStore !== 'undefined' && ScheduleStore.getAll) ? ScheduleStore.getAll().length : 0,
                bookmarks: (typeof BookmarkStore !== 'undefined' && BookmarkStore.getAll) ? BookmarkStore.getAll().length : 0,
                drafts: Array.isArray(idbDump.drafts) ? idbDump.drafts.length : 0
              },
              storage: storageDump,
              idb: idbDump
            };

            const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const stamp = nowIso.slice(0, 10).replace(/-/g, '');
            a.href = url;
            a.download = 'Ayuni-backup-' + stamp + '.json';
            a.click();
            setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_) {} }, 1500);
            self.toast(t('backupExportedToast', { n: keyCount }), 'success');
          });
          document.getElementById('vaultImportBtn').addEventListener('click', function () {
            document.getElementById('vaultImportInput').click();
          });

          const bmSearchInput = document.getElementById('bmSearchInput');
          if (bmSearchInput) {
            bmSearchInput.addEventListener('input', function () { self.renderBookmarksTab(); });
          }

          const bmTagFilterSelect = document.getElementById('bmTagFilterSelect');
          if (bmTagFilterSelect) {
            bmTagFilterSelect.addEventListener('change', function () { self.renderBookmarksTab(); });
          }

          document.getElementById('vaultImportInput').addEventListener('change', async function (e) {
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (!file) return;
            try {
              const rawText = typeof file.text === 'function' ? await file.text() : await new Response(file).text();
              const normText = String(rawText || '').replace(/\r\n/g, '\n').trim();
              if (!normText) throw new Error(t('importFormatError'));

              // 1) Full JSON Backup Restore (ayuni-full-backup v2 & legacy v1)
              if (normText.charAt(0) === '{') {
                let parsedBackup = null;
                try { parsedBackup = JSON.parse(normText); } catch (_) { parsedBackup = null; }
                const dumpObj = parsedBackup && typeof parsedBackup === 'object'
                  ? (parsedBackup.storage || parsedBackup.localStorage || null)
                  : null;
                const idbObj = parsedBackup && typeof parsedBackup === 'object' && parsedBackup.idb && typeof parsedBackup.idb === 'object'
                  ? parsedBackup.idb
                  : null;
                if ((dumpObj && typeof dumpObj === 'object' && !Array.isArray(dumpObj)) || idbObj) {
                  let restoredCount = 0;
                  const idbPayload = {
                    memories: idbObj && Array.isArray(idbObj.memories) ? idbObj.memories : null,
                    drafts: idbObj && Array.isArray(idbObj.drafts) ? idbObj.drafts : null,
                    tasks: idbObj && idbObj.tasks && typeof idbObj.tasks === 'object' ? idbObj.tasks : null
                  };

                  if (dumpObj && typeof dumpObj === 'object' && !Array.isArray(dumpObj)) {
                    Object.keys(dumpObj).forEach(function (k) {
                      if (!k || /^(?:site_auth_|ayuni_social_)/i.test(k)) return;
                      const v = dumpObj[k];
                      if (v === null || v === undefined) return;
                      const strVal = typeof v === 'string' ? v : JSON.stringify(v);
                      // Backward compat for v1 backups: route legacy big keys directly into IndexedDB
                      if (k === STORAGE_KEYS.MEMORIES) {
                        if (!idbPayload.memories) {
                          try { const arr = JSON.parse(strVal); if (Array.isArray(arr)) idbPayload.memories = arr; } catch (_) {}
                        }
                        restoredCount++;
                        return;
                      }
                      if (k === STORAGE_KEYS.TASKS) {
                        if (!idbPayload.tasks) {
                          try { const obj = JSON.parse(strVal); if (obj && typeof obj === 'object') idbPayload.tasks = obj; } catch (_) {}
                        }
                        restoredCount++;
                        return;
                      }
                      if (k === 'ayn_minimal_md_drafts_v2' || k === 'ayn_writer_drafts_v1') {
                        if (!idbPayload.drafts) {
                          try { const arr = JSON.parse(strVal); if (Array.isArray(arr)) idbPayload.drafts = arr; } catch (_) {}
                        }
                        restoredCount++;
                        return;
                      }
                      safeSetItem(k, strVal);
                      restoredCount++;
                    });
                  }

                  if (typeof AynIDB !== 'undefined' && AynIDB.ready && typeof AynIDB.importAll === 'function') {
                    await AynIDB.importAll(idbPayload);
                    if (idbPayload.memories) restoredCount++;
                    if (idbPayload.drafts) restoredCount++;
                    if (idbPayload.tasks) restoredCount++;
                    safeSetItem('ayn_idb_migrated_v1', '1');
                  }

                  if (!restoredCount) throw new Error(t('importFormatError'));
                  try { if (typeof MemoStore !== 'undefined') MemoStore.cache = null; } catch (_) {}
                  try { if (typeof ScheduleStore !== 'undefined') ScheduleStore.cache = null; } catch (_) {}
                  try { if (typeof BookmarkStore !== 'undefined' && 'cache' in BookmarkStore) BookmarkStore.cache = null; } catch (_) {}
                  self.toast(t('backupImportedToast', { n: restoredCount }), 'success');
                  setTimeout(function () {
                    try { window.location.reload(); } catch (_) {}
                  }, 900);
                  return;
                }
              }

              // 2) Legacy Markdown Memory Import Fallback
              const normMd = normText;

              const parseCardsFromMarkdown = function (mdStr) {
                const sectionSplit = mdStr.split(/\n\s*---\s*\n(?=##\s+)/g);
                const rawCards = [];
                sectionSplit.forEach(function (sec, sIdx) {
                  const cleanSec = sec.trim();
                  if (!cleanSec) return;
                  if (sIdx === 0 && !/^##\s+/m.test(cleanSec)) return;
                  const lines = cleanSec.split('\n');
                  let title = '';
                  let topic = t('defaultTopic');
                  let createdAt = Date.now() - sIdx * 1000;
                  const points = [];
                  const todos = [];
                  const transcript = [];
                  let mode = '';

                  for (let li = 0; li < lines.length; li++) {
                    const ln = lines[li].trim();
                    if (!ln) continue;
                    const h2m = ln.match(/^##\s+(?:\d+\.\s*)?(.+)$/);
                    if (h2m) {
                      title = h2m[1].trim();
                      continue;
                    }
                    const metaMatch = ln.match(/^-\s*主题[：:]\s*([^|\n]+?)(?:\s*\|\s*时间[：:]\s*(.+))?$/);
                    if (metaMatch) {
                      topic = metaMatch[1].trim() || t('defaultTopic');
                      if (metaMatch[2]) {
                        const parsedTs = Date.parse(metaMatch[2].trim());
                        if (isFinite(parsedTs)) createdAt = parsedTs;
                      }
                      continue;
                    }
                    if (/^###\s+/.test(ln)) {
                      const secHeading = ln.replace(/^###\s+/, '').trim();
                      if (secHeading === t('vaultCorePoints') || /核心要点|Key Highlights|主な要点|핵심 요점|Points essentiels|Puntos clave/i.test(secHeading)) {
                        mode = 'points';
                      } else if (secHeading === t('vaultTodos') || /待办事项|Action Items|タスク一覧|할 일 목록|Actions à faire|Tareas pendientes/i.test(secHeading)) {
                        mode = 'todos';
                      } else if (secHeading === t('vaultTranscript') || /对话原文|Full Transcript|会話ログ|대화 원문|Transcription/i.test(secHeading)) {
                        mode = 'transcript';
                      } else {
                        mode = '';
                      }
                      continue;
                    }
                    if (mode === 'points') {
                      const pm = ln.match(/^[-*+]\s+(.+)$/);
                      if (pm) points.push(pm[1].trim());
                    } else if (mode === 'todos') {
                      const tm = ln.match(/^[-*+]\s*\[(x|X| )\]\s+(.+)$/);
                      if (tm) {
                        todos.push({ text: tm[2].trim(), done: /x/i.test(tm[1]) });
                      } else {
                        const plainTodo = ln.match(/^[-*+]\s+(.+)$/);
                        if (plainTodo) todos.push({ text: plainTodo[1].trim(), done: false });
                      }
                    } else if (mode === 'transcript') {
                      const trMatch = ln.match(/^\*\*(.+?)\*\*[：:]\s*(.+)$/);
                      if (trMatch) {
                        const speaker = trMatch[1].trim();
                        const isMe = speaker === t('roleMe') || /^(me|moi|yo|我|自分|나)$/i.test(speaker);
                        transcript.push({ role: isMe ? 'user' : 'assistant', text: trMatch[2].trim(), at: createdAt });
                      }
                    }
                  }

                  if (!title) {
                    const h1m = cleanSec.match(/^#\s+(.+)$/m);
                    title = h1m ? h1m[1].trim() : String(file.name || t('defaultMemoryTitle')).replace(/\.(md|markdown|txt)$/i, '');
                  }
                  if (!points.length && cleanSec) {
                    points.push(cleanSec.replace(/^#+.*$/gm, '').replace(/\s+/g, ' ').trim().slice(0, 160));
                  }
                  rawCards.push({
                    id: 'mem_md_' + Date.now() + '_' + sIdx + '_' + Math.random().toString(36).slice(2, 6),
                    title: title,
                    topic: topic,
                    createdAt: createdAt,
                    points: points,
                    todos: todos,
                    transcript: transcript
                  });
                });

                if (!rawCards.length) {
                  const fallbackTitle = String(file.name || t('defaultMemoryTitle')).replace(/\.(md|markdown|txt)$/i, '');
                  const firstH1 = normMd.match(/^#\s+(.+)$/m);
                  const bodyOnly = normMd.replace(/^#.*$/gm, '').trim();
                  if (!bodyOnly) return [];
                  rawCards.push({
                    id: 'mem_md_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    title: firstH1 ? firstH1[1].trim() : fallbackTitle,
                    topic: t('defaultTopic'),
                    createdAt: Date.now(),
                    points: [bodyOnly.replace(/\s+/g, ' ').slice(0, 200)],
                    todos: [],
                    transcript: []
                  });
                }
                return rawCards;
              };

              const incoming = parseCardsFromMarkdown(normMd);
              if (!incoming || !incoming.length) throw new Error(t('importFormatError'));
              const existingKeys = new Set(AppState.memories.map(function (m) {
                return String(m.id || '') + '||' + String(m.title || '') + '||' + String(m.createdAt || '');
              }));
              const merged = AppState.memories.slice();
              let added = 0;
              for (let i = 0; i < incoming.length; i++) {
                const item = incoming[i];
                const dedupKey = String(item.id) + '||' + String(item.title) + '||' + String(item.createdAt);
                if (!existingKeys.has(dedupKey)) {
                  existingKeys.add(dedupKey);
                  merged.push(item);
                  added++;
                }
              }
              AppState.memories = Store.saveMemories(merged);
              self.renderVaultTab();
              self.toast(t('toastImported', { n: added }), 'success');
            } catch (err) {
              self.toast(t('toastImportFail', { err: err && err.message ? err.message : String(err) }), 'error');
            }
          });

          // 声音与个性
          document.getElementById('wsRateSlider').addEventListener('input', function (e) {
            const r = parseFloat(e.target.value) || 1;
            document.getElementById('wsRateValue').textContent = r.toFixed(2).replace(/\.00$/, '.0') + 'x';
            AppState.settings = Store.saveSettings({ rate: r });
          });
          document.getElementById('wsPersonaFreqSelect').addEventListener('change', function (e) {
            AppState.settings = Store.saveSettings({ personaFreq: e.target.value });
            PersonaManager.applyFreq();
            Logger.info('persona', '互动频率切换', { level: e.target.value });
          });
          document.getElementById('wsHeadphoneToggle').addEventListener('change', function (e) {
            AppState.settings = Store.saveSettings({ headphones: !!e.target.checked });
            EchoGuard.reset();
            Logger.info('conv', '耳机模式切换', { headphones: !!e.target.checked });
          });
          document.getElementById('wsPreviewVoiceBtn').addEventListener('click', function () {
            tts.cancel();
            tts.speakSentence(t('previewText'), {
              voiceName: AppState.settings.voiceName,
              rate: AppState.settings.rate,
              lang: AppState.settings.language
            });
          });

          // 模型与密钥
          document.getElementById('msSaveOnlyBtn').addEventListener('click', function () {
            const pId = self._msEditingProviderId || AppState.settings.activeProvider || 'gemini';
            const meta = PROVIDERS_META[pId] || {};
            const keyVal = document.getElementById('msApiKeyInput').value.trim();
            const modelVal = document.getElementById('msModelCustomInput').value.trim() || meta.defaultModel;
            const taskModelVal = document.getElementById('msTaskModelInput').value.trim() || meta.defaultTaskModel || modelVal;
            const urlVal = document.getElementById('msBaseUrlInput').value.trim();
            const hasValidCred = !!(keyVal || meta.noKeyRequired);
            AppState.providers = Store.saveProviderConfig(pId, { apiKey: keyVal, model: modelVal, taskModel: taskModelVal, baseUrl: urlVal });

            if (hasValidCred) {
              AppState.settings = Store.saveSettings({ activeProvider: pId });
              AppState.providerStatus = 'unknown';
            } else if (AppState.settings.activeProvider === pId) {
              const fb = self.findConfiguredFallbackProvider(pId);
              if (fb) {
                AppState.settings = Store.saveSettings({ activeProvider: fb });
                AppState.providerStatus = 'unknown';
              } else {
                AppState.providerStatus = 'unconfigured';
              }
            }
            Conversation.enforceApiKeyGate();
            self.renderModelTab();
            self.renderStatusPills();
            self.syncStageModelQuickBtn();
            const msgEl = document.getElementById('msSaveMsg');
            msgEl.style.color = hasValidCred ? 'var(--text-mint)' : 'var(--text-amber)';
            msgEl.textContent = hasValidCred ? t('msgSavedLocal') : t('msgClearedKey');
          });

          document.getElementById('msSaveVerifyBtn').addEventListener('click', async function () {
            const pId = self._msEditingProviderId || AppState.settings.activeProvider || 'gemini';
            const meta = PROVIDERS_META[pId] || {};
            const keyVal = document.getElementById('msApiKeyInput').value.trim();
            const modelVal = document.getElementById('msModelCustomInput').value.trim() || meta.defaultModel;
            const taskModelVal = document.getElementById('msTaskModelInput').value.trim() || meta.defaultTaskModel || modelVal;
            const urlVal = document.getElementById('msBaseUrlInput').value.trim();
            const msgEl = document.getElementById('msSaveMsg');

            if (!keyVal && !meta.noKeyRequired) {
              AppState.providers = Store.saveProviderConfig(pId, { apiKey: '', model: modelVal, taskModel: taskModelVal, baseUrl: urlVal });
              if (AppState.settings.activeProvider === pId) {
                const fb = self.findConfiguredFallbackProvider(pId);
                if (fb) {
                  AppState.settings = Store.saveSettings({ activeProvider: fb });
                } else {
                  AppState.providerStatus = 'unconfigured';
                }
              }
              Conversation.enforceApiKeyGate();
              self.renderModelTab();
              self.syncStageModelQuickBtn();
              msgEl.style.color = 'var(--text-amber)';
              msgEl.textContent = t('msgEnterApiKey');
              return;
            }

            msgEl.style.color = 'var(--text-sky)';
            msgEl.textContent = t('msgVerifying');
            const res = await self.verifyActiveProvider({ apiKey: keyVal, model: modelVal, taskModel: taskModelVal, baseUrl: urlVal }, pId);
            if (res.ok) {
              AppState.providers = Store.saveProviderConfig(pId, { apiKey: keyVal, model: modelVal, taskModel: taskModelVal, baseUrl: urlVal });
              AppState.settings = Store.saveSettings({ activeProvider: pId });
              Conversation.enforceApiKeyGate();
              self.renderModelTab();
              self.renderStatusPills();
              self.syncStageModelQuickBtn();
              msgEl.style.color = 'var(--text-mint)';
              const timingInfo = (res.fastMs && res.slowMs)
                ? t('verifyDualTiming', { fast: res.fastMs, slow: res.slowMs })
                : '';
              msgEl.textContent = t('msgVerifiedSaved') + timingInfo;
              self.toast(t('toastModelConnected', { name: meta.shortName || pId }), 'success');
            } else {
              msgEl.style.color = 'var(--text-rose)';
              msgEl.textContent = res.error || t('msgVerifyFailed');
            }
          });

          document.getElementById('msClearKeyBtn').addEventListener('click', function () {
            const pId = self._msEditingProviderId || AppState.settings.activeProvider || 'gemini';
            AppState.providers = Store.saveProviderConfig(pId, { apiKey: '' });
            document.getElementById('msApiKeyInput').value = '';
            if (AppState.settings.activeProvider === pId) {
              const fb = self.findConfiguredFallbackProvider(pId);
              if (fb) {
                AppState.settings = Store.saveSettings({ activeProvider: fb });
                AppState.providerStatus = 'unknown';
              } else {
                AppState.providerStatus = 'unconfigured';
              }
            }
            Conversation.enforceApiKeyGate();
            self.renderModelTab();
            self.renderStatusPills();
            self.syncStageModelQuickBtn();
            const msgEl = document.getElementById('msSaveMsg');
            msgEl.style.color = 'var(--text-amber)';
            msgEl.textContent = t('msgClearedAndStopped');
            self.toast(t('toastKeyCleared'), 'warn');
          });

          // 调试日志
          document.getElementById('logLevelSelect').addEventListener('change', function () { self.renderLogs(); });
          document.getElementById('logSearchInput').addEventListener('input', function () { self.renderLogs(); });
          document.getElementById('logClearBtn').addEventListener('click', function () {
            Logger.clear();
            self.renderLogs();
            self.toast(t('toastLogCleared'), 'info');
          });
          document.getElementById('logCopyBtn').addEventListener('click', function () {
            const text = Logger.entries
              .map(function (e) {
                return '[' + e.at + '] [' + e.level + '] [' + e.scope + '] ' + e.message + (e.meta !== undefined ? (' ' + JSON.stringify(e.meta)) : '');
              })
              .join('\n');
            const ta = document.createElement('textarea');
            ta.value = text || t('noLogFallback');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try {
              document.execCommand('copy');
              self.toast(t('toastLogCopied'), 'success');
            } catch (e) {
              self.toast(t('toastLogCopyFail'), 'warn');
            }
            ta.remove();
          });

          // 停止对话弹窗（仅工作模式提供导出 PDF）
          // 停止对话弹窗：导出结构化总结文档 PDF（结论 / 核心要点与待办 / 完整对话记录）
          // 停止对话弹窗：先由模型提炼对话生成可读文章 Markdown，再渲染为分页 PDF 导出（不附带完整原始对话附录）
          window.WorkModePdfExporter = {
            wrapCanvasLines: function (ctx, text, maxWidth) {
              const rawLines = String(text || '').split(/\r?\n/);
              const wrapped = [];
              for (let i = 0; i < rawLines.length; i++) {
                const raw = rawLines[i];
                if (!raw.trim()) {
                  wrapped.push({ kind: 'blank', text: '', style: 'body' });
                  continue;
                }
                const h1Match = raw.match(/^#\s+(.+)$/);
                const h2Match = raw.match(/^##\s+(.+)$/);
                const h3Match = raw.match(/^###\s+(.+)$/);
                const bqMatch = raw.match(/^>\s*(.+)$/);
                const liMatch = raw.match(/^(?:[-*+]|\d+[.)])\s+(.+)$/);

                let style = 'body';
                let content = raw.replace(/\*\*|__|`/g, '').trim();
                let prefix = '';

                if (h1Match) {
                  style = 'h1';
                  content = h1Match[1].replace(/\*\*|__|`/g, '').trim();
                } else if (h2Match) {
                  style = 'h2';
                  content = h2Match[1].replace(/\*\*|__|`/g, '').trim();
                } else if (h3Match) {
                  style = 'h3';
                  content = h3Match[1].replace(/\*\*|__|`/g, '').trim();
                } else if (bqMatch) {
                  style = 'quote';
                  content = bqMatch[1].replace(/\*\*|__|`/g, '').trim();
                  prefix = '│ ';
                } else if (liMatch) {
                  style = 'bullet';
                  content = liMatch[1].replace(/\*\*|__|`/g, '').trim();
                  prefix = '• ';
                }

                const fontSpec = style === 'h1'
                  ? ('bold 30px ' + '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif')
                  : style === 'h2'
                    ? ('bold 25px ' + '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif')
                    : style === 'h3'
                      ? ('bold 22px ' + '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif')
                      : ('22px ' + '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif');
                ctx.font = fontSpec;

                let cur = prefix;
                for (let idx = 0; idx < content.length; idx++) {
                  const ch = content[idx];
                  const candidate = cur + ch;
                  if (cur.trim() && ctx.measureText(candidate).width > maxWidth) {
                    wrapped.push({ kind: 'line', text: cur, style: style });
                    cur = (style === 'bullet' ? '  ' : (style === 'quote' ? '│ ' : '')) + (ch === ' ' ? '' : ch);
                  } else {
                    cur = candidate;
                  }
                }
                if (cur.trim()) wrapped.push({ kind: 'line', text: cur, style: style });
              }
              return wrapped;
            },

            distillArticleMarkdown: async function (turns) {
              const cleanTurns = (Array.isArray(turns) ? turns : []).filter(function (tr) {
                return tr && tr.type !== 'pdf_upload' && String(tr.text || '').trim();
              });
              const userTurns = cleanTurns.filter(function (tr) { return tr.role === 'user'; });
              const materialDigest = cleanTurns.map(function (tr, idx) {
                const tag = tr.role === 'user' ? '核心观点/问题' : '补充论据/分析';
                return '[' + (idx + 1) + ' · ' + tag + '] ' + String(tr.text || '').trim().slice(0, 3000);
              }).join('\n\n').slice(0, 60000);

              const fallbackMd = function () {
                const firstTopic = userTurns.length ? String(userTurns[0].text || '').trim().slice(0, 36) : '专题梳理';
                const parts = [
                  '# ' + firstTopic,
                  '',
                  '## 核心要点'
                ];
                if (userTurns.length) {
                  for (let i = 0; i < userTurns.length && i < 8; i++) {
                    parts.push('- ' + String(userTurns[i].text || '').trim().slice(0, 280));
                  }
                } else {
                  parts.push('- 围绕核心议题整理的关键信息。');
                }
                return parts.join('\n').trim();
              };

              if (!cleanTurns.length) {
                return '# ' + t('pdfReportTitle') + '\n\n' + t('noLogFallback');
              }

              if (typeof Store === 'undefined' || !Store.hasActiveApiKey || !Store.hasActiveApiKey() || typeof LLM === 'undefined' || typeof LLM.call !== 'function') {
                return fallbackMd();
              }

              const active = Store.getActiveProviderConfig();
              const systemPrompt = [
                'You are a seasoned human editor transforming raw notes into a crisp, publication-grade Markdown article.',
                'Write in ' + t('llmReplyLang') + '.',
                'Required structure:',
                '1. Exactly ONE `# Title` at the very top (never repeat the same title again as a subtitle or section heading).',
                '2. A concise 2-3 sentence opening abstract in a blockquote (`> ...`) directly stating the core thesis and conclusion.',
                '3. Clear `##` sections with distinct, specific headings presenting substantive arguments backed by concrete reasoning, facts, or examples from the source material.',
                '4. A brief, natural closing paragraph or `## 结语` / `## Conclusion`.',
                'Anti-AI-voice & editorial discipline (CRITICAL):',
                '- Write DIRECTLY about the subject matter as an independent human-authored article.',
                '- STRICTLY FORBIDDEN to mention or refer to "用户", "提问者", "助手", "AI", "本次对话", "在对话中", "上述讨论", "聊到", "交流中", "user", "assistant", or "in this conversation". Never write "用户认为…", "用户提出…", "本文总结了对话…".',
                '- Avoid hollow AI clichés ("值得注意的是", "综上所述", "总而言之", "不可否认"). Let concrete logic and evidence speak.',
                '- Do NOT include any todo list, task checklist, action items, or raw Q&A transcript.',
                '- Do not invent facts or data not grounded in the source material.'
              ].join('\n');

              const userPromptText = [
                '请基于以下素材，直接撰写一篇自然、克制、像人类作者亲笔写出的正式 Markdown 文章。要求：仅有文首一个 `# 标题`（正文不得重复标题）、开头用引用块给简短摘要、正文分节展开论点与论据、结尾自然收束；严禁出现“用户认为/用户提出/本次对话/助手”等元描述，不要待办清单：',
                '',
                materialDigest
              ].join('\n');

              try {
                const rawMd = await LLM.call({
                  providerId: active.providerId,
                  config: active.config,
                  tier: 'slow',
                  system: systemPrompt,
                  messages: [{ role: 'user', content: userPromptText }],
                  json: false,
                  timeoutMs: 45000
                });
                const cleanedMd = String(rawMd || '')
                  .replace(/^```(?:markdown|md)?\s*\n?/i, '')
                  .replace(/\n?```\s*$/i, '')
                  .trim();
                return cleanedMd || fallbackMd();
              } catch (e) {
                Logger.warn('pdf', '模型提炼 Markdown 文章失败，使用本地摘要文章兜底', { error: e && e.message ? e.message : String(e) });
                return fallbackMd();
              }
            },
            renderMarkdownArticleCanvases: function (markdownText, turnsCount) {
              const exporter = window.WorkModePdfExporter || this;
              const pageW = 1224;
              const pageH = 1584;
              const marginX = 84;
              const topY = 86;
              const bottomLimit = pageH - 86;
              const contentW = pageW - marginX * 2;
              const fontFamily = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
              const monoFamily = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
              const langLocale = getLangConfig().locale;
              const timeLabel = new Date().toLocaleString(langLocale);

              const mdInput = String(markdownText || '').replace(/\r\n/g, '\n').trim();
              let htmlBody = '';
              if (mdInput && typeof window !== 'undefined' && window.marked && typeof window.marked.parse === 'function') {
                const rawHtml = window.marked.parse(mdInput, { gfm: true, breaks: true });
                htmlBody = (typeof window.DOMPurify !== 'undefined' && typeof window.DOMPurify.sanitize === 'function')
                  ? window.DOMPurify.sanitize(rawHtml)
                  : rawHtml;
              } else {
                const esc = function (s) {
                  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                };
                htmlBody = mdInput.split(/\n{2,}/).map(function (p) {
                  return '<p>' + esc(p).replace(/\n/g, '<br/>') + '</p>';
                }).join('');
              }

              // 创建离屏排版容器，将 Markdown 渲染为真实排版的块级元素（标题、段落、列表、引用、代码块、表格）
              const host = document.createElement('div');
              host.style.cssText = [
                'position:fixed',
                'left:-10000px',
                'top:0',
                'width:' + contentW + 'px',
                'background:#ffffff',
                'color:#1e293b',
                'font-family:' + fontFamily,
                'font-size:23px',
                'line-height:1.72',
                'box-sizing:border-box',
                'pointer-events:none',
                'z-index:-1'
              ].join(';');

              const styleEl = document.createElement('style');
              styleEl.textContent = [
                '.ayn-pdf-doc{width:100%;color:#1e293b;font-family:' + fontFamily + ';font-size:23px;line-height:1.72;word-break:break-word;}',
                '.ayn-pdf-doc h1{font-size:34px;line-height:1.32;font-weight:700;color:#0f172a;margin:20px 0 12px;padding-bottom:8px;border-bottom:2px solid #e2e8f0;}',
                '.ayn-pdf-doc h2{font-size:28px;line-height:1.36;font-weight:700;color:#0f172a;margin:22px 0 10px;}',
                '.ayn-pdf-doc h3{font-size:24px;line-height:1.4;font-weight:700;color:#1e293b;margin:16px 0 8px;}',
                '.ayn-pdf-doc p{margin:0 0 14px;color:#1e293b;}',
                '.ayn-pdf-doc ul,.ayn-pdf-doc ol{margin:6px 0 16px;padding-left:34px;color:#1e293b;}',
                '.ayn-pdf-doc li{margin:0 0 7px;line-height:1.68;}',
                '.ayn-pdf-doc strong,.ayn-pdf-doc b{font-weight:700;color:#0f172a;}',
                '.ayn-pdf-doc em,.ayn-pdf-doc i{font-style:italic;}',
                '.ayn-pdf-doc code{font-family:' + monoFamily + ';font-size:20px;background:#f1f5f9;color:#0f766e;padding:2px 6px;border-radius:5px;}',
                '.ayn-pdf-doc pre{margin:12px 0 16px;padding:14px 18px;background:#f8fafc;border:1px solid #cbd5e1;border-left:4px solid #10b981;border-radius:8px;white-space:pre-wrap;font-family:' + monoFamily + ';font-size:19px;line-height:1.55;color:#0f172a;}',
                '.ayn-pdf-doc pre code{background:transparent;padding:0;color:inherit;font-size:inherit;}',
                '.ayn-pdf-doc blockquote{margin:12px 0 16px;padding:10px 16px;background:#f0fdf4;border-left:4px solid #10b981;color:#334155;border-radius:0 8px 8px 0;}',
                '.ayn-pdf-doc table{width:100%;border-collapse:collapse;margin:12px 0 18px;font-size:20px;line-height:1.5;}',
                '.ayn-pdf-doc th,.ayn-pdf-doc td{border:1px solid #cbd5e1;padding:9px 12px;text-align:left;vertical-align:top;}',
                '.ayn-pdf-doc th{background:#ecfdf5;color:#064e3b;font-weight:700;}',
                '.ayn-pdf-doc tr:nth-child(even) td{background:#f8fafc;}',
                '.ayn-pdf-doc hr{border:none;border-top:1.5px solid #cbd5e1;margin:18px 0;}',
                '.ayn-pdf-doc a{color:#047857;text-decoration:underline;}'
              ].join('\n');

              const articleDiv = document.createElement('div');
              articleDiv.className = 'ayn-pdf-doc';
              articleDiv.innerHTML = htmlBody || '<p></p>';
              host.appendChild(styleEl);
              host.appendChild(articleDiv);
              document.body.appendChild(host);

              // 提取每个顶层排版块的位置与高度，做分页切分
              const blockNodes = Array.prototype.slice.call(articleDiv.children).filter(function (el) {
                return el && el.offsetHeight > 0;
              });

              const hostRect = host.getBoundingClientRect();
              const blocks = blockNodes.map(function (el) {
                const r = el.getBoundingClientRect();
                const cs = window.getComputedStyle(el);
                const mt = parseFloat(cs.marginTop) || 0;
                const mb = parseFloat(cs.marginBottom) || 0;
                return {
                  el: el,
                  top: r.top - hostRect.top,
                  height: r.height,
                  marginTop: mt,
                  marginBottom: mb,
                  totalHeight: r.height + mt + mb
                };
              });

              const pages = [];
              let curPage = [];
              let y = topY;
              for (let i = 0; i < blocks.length; i++) {
                const b = blocks[i];
                if (y + b.totalHeight > bottomLimit && curPage.length > 0) {
                  pages.push(curPage);
                  curPage = [];
                  y = topY;
                }
                curPage.push(b);
                y += b.totalHeight;
              }
              if (curPage.length > 0 || pages.length === 0) {
                pages.push(curPage);
              }

              const canvases = [];
              for (let p = 0; p < pages.length; p++) {
                const cv = document.createElement('canvas');
                cv.width = pageW;
                cv.height = pageH;
                const ctx = cv.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, pageW, pageH);

                // 顶部页眉元信息
                ctx.fillStyle = '#64748b';
                ctx.font = '16px ' + fontFamily;
                const headerLeft = t('pdfReportTitle');
                const headerRight = t('pdfDialogueExportMeta', { time: timeLabel, n: turnsCount });
                ctx.fillText(headerLeft, marginX, 46);
                const hrW = ctx.measureText(headerRight).width;
                ctx.fillText(headerRight, pageW - marginX - hrW, 46);
                ctx.strokeStyle = '#e2e8f0';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(marginX, 62);
                ctx.lineTo(pageW - marginX, 62);
                ctx.stroke();

                // 将该页块级元素以富样式绘制到画布（标题、段落、列表、引用、代码块、表格均按各自样式渲染）
                const pageBlocks = pages[p];
                let drawY = topY;
                for (let bi = 0; bi < pageBlocks.length; bi++) {
                  const blk = pageBlocks[bi];
                  drawY += blk.marginTop;
                  exporter._drawFormattedBlockToCanvas(ctx, blk.el, marginX, drawY, contentW, fontFamily, monoFamily);
                  drawY += blk.height + blk.marginBottom;
                }

                // 底部页码
                ctx.fillStyle = '#94a3b8';
                ctx.font = '16px ' + fontFamily;
                const pgTxt = 'Page ' + (p + 1) + ' / ' + pages.length;
                const pgW = ctx.measureText(pgTxt).width;
                ctx.fillText(pgTxt, pageW - marginX - pgW, pageH - 36);

                canvases.push(cv);
              }

              try { host.remove(); } catch (_) {}
              return canvases;
            },

            _drawFormattedBlockToCanvas: function (ctx, el, x, y, maxW, fontFamily, monoFamily) {
              const tag = (el.tagName || '').toUpperCase();
              const exporter = window.WorkModePdfExporter || this;

              if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4') {
                const fSize = tag === 'H1' ? 34 : (tag === 'H2' ? 28 : 24);
                ctx.fillStyle = '#0f172a';
                ctx.font = 'bold ' + fSize + 'px ' + fontFamily;
                const lines = exporter._wrapRunsToLines(ctx, exporter._collectInlineRuns(el, { bold: true, color: '#0f172a' }), maxW);
                let cy = y + fSize * 0.85;
                for (let i = 0; i < lines.length; i++) {
                  exporter._paintLineRuns(ctx, lines[i], x, cy, fSize + 'px ' + fontFamily, monoFamily, '#0f172a');
                  cy += fSize * 1.35;
                }
                if (tag === 'H1') {
                  ctx.strokeStyle = '#e2e8f0';
                  ctx.lineWidth = 2;
                  ctx.beginPath();
                  ctx.moveTo(x, cy - 4);
                  ctx.lineTo(x + maxW, cy - 4);
                  ctx.stroke();
                }
                return;
              }

              if (tag === 'BLOCKQUOTE') {
                const lines = exporter._wrapRunsToLines(ctx, exporter._collectInlineRuns(el, { italic: false, color: '#334155' }), maxW - 34);
                const boxH = Math.max(44, lines.length * 36 + 16);
                ctx.fillStyle = '#f0fdf4';
                ctx.fillRect(x, y, maxW, boxH);
                ctx.fillStyle = '#10b981';
                ctx.fillRect(x, y, 5, boxH);
                let cy = y + 26;
                for (let i = 0; i < lines.length; i++) {
                  exporter._paintLineRuns(ctx, lines[i], x + 20, cy, '22px ' + fontFamily, monoFamily, '#334155');
                  cy += 36;
                }
                return;
              }

              if (tag === 'PRE') {
                const rawCode = String(el.textContent || '').replace(/\r\n/g, '\n');
                const codeLines = rawCode.split('\n');
                const wrappedCode = [];
                ctx.font = '19px ' + monoFamily;
                for (let ci = 0; ci < codeLines.length; ci++) {
                  let seg = '';
                  const s = codeLines[ci];
                  for (let k = 0; k < s.length; k++) {
                    const ch = s[k];
                    if (seg && ctx.measureText(seg + ch).width > maxW - 36) {
                      wrappedCode.push(seg);
                      seg = ch;
                    } else {
                      seg += ch;
                    }
                  }
                  wrappedCode.push(seg);
                }
                const boxH = Math.max(42, wrappedCode.length * 29 + 24);
                ctx.fillStyle = '#f8fafc';
                ctx.fillRect(x, y, maxW, boxH);
                ctx.strokeStyle = '#cbd5e1';
                ctx.lineWidth = 1.2;
                ctx.strokeRect(x, y, maxW, boxH);
                ctx.fillStyle = '#10b981';
                ctx.fillRect(x, y, 4, boxH);
                ctx.fillStyle = '#0f172a';
                ctx.font = '19px ' + monoFamily;
                let cy = y + 27;
                for (let wi = 0; wi < wrappedCode.length; wi++) {
                  ctx.fillText(wrappedCode[wi], x + 18, cy);
                  cy += 29;
                }
                return;
              }

              if (tag === 'UL' || tag === 'OL') {
                const ordered = (tag === 'OL');
                const startNum = parseInt(el.getAttribute('start') || '1', 10) || 1;
                const lis = Array.prototype.slice.call(el.children).filter(function (c) {
                  return (c.tagName || '').toUpperCase() === 'LI';
                });
                let cy = y + 24;
                for (let li = 0; li < lis.length; li++) {
                  const bullet = ordered ? ((startNum + li) + '. ') : '• ';
                  const runs = exporter._collectInlineRuns(lis[li], { color: '#1e293b' });
                  const lines = exporter._wrapRunsToLines(ctx, runs, maxW - 42);
                  ctx.fillStyle = '#059669';
                  ctx.font = 'bold 22px ' + fontFamily;
                  ctx.fillText(bullet, x + 8, cy);
                  for (let lIdx = 0; lIdx < lines.length; lIdx++) {
                    exporter._paintLineRuns(ctx, lines[lIdx], x + 40, cy, '22px ' + fontFamily, monoFamily, '#1e293b');
                    cy += 36;
                  }
                }
                return;
              }

              if (tag === 'TABLE') {
                const rows = Array.prototype.slice.call(el.querySelectorAll('tr'));
                if (!rows.length) return;
                const colCount = rows.reduce(function (m, r) {
                  return Math.max(m, r.children.length);
                }, 1);
                const colW = maxW / colCount;
                let cy = y;
                for (let ri = 0; ri < rows.length; ri++) {
                  const rEl = rows[ri];
                  const cells = Array.prototype.slice.call(rEl.children);
                  const isHeader = (ri === 0 && rEl.parentElement && (rEl.parentElement.tagName || '').toUpperCase() === 'THEAD') ||
                    (cells.length > 0 && (cells[0].tagName || '').toUpperCase() === 'TH');
                  const cellLineLists = cells.map(function (cEl) {
                    const txt = String(cEl.textContent || '').trim();
                    const wrapped = [];
                    ctx.font = (isHeader ? 'bold ' : '') + '19px ' + fontFamily;
                    let cur = '';
                    for (let k = 0; k < txt.length; k++) {
                      const ch = txt[k];
                      if (cur && ctx.measureText(cur + ch).width > colW - 20) {
                        wrapped.push(cur);
                        cur = ch;
                      } else {
                        cur += ch;
                      }
                    }
                    wrapped.push(cur);
                    return wrapped;
                  });
                  const maxLines = cellLineLists.reduce(function (m, arr) { return Math.max(m, arr.length); }, 1);
                  const rowH = Math.max(40, maxLines * 28 + 14);
                  ctx.fillStyle = isHeader ? '#ecfdf5' : (ri % 2 === 1 ? '#ffffff' : '#f8fafc');
                  ctx.fillRect(x, cy, maxW, rowH);
                  ctx.strokeStyle = '#cbd5e1';
                  ctx.lineWidth = 1;
                  ctx.strokeRect(x, cy, maxW, rowH);
                  for (let ci = 0; ci < colCount; ci++) {
                    const cx = x + ci * colW;
                    ctx.beginPath();
                    ctx.moveTo(cx, cy);
                    ctx.lineTo(cx, cy + rowH);
                    ctx.stroke();
                    ctx.fillStyle = isHeader ? '#064e3b' : '#1e293b';
                    ctx.font = (isHeader ? 'bold ' : '') + '19px ' + fontFamily;
                    const cLines = cellLineLists[ci] || [''];
                    for (let lIdx = 0; lIdx < cLines.length; lIdx++) {
                      ctx.fillText(cLines[lIdx], cx + 10, cy + 25 + lIdx * 28);
                    }
                  }
                  cy += rowH;
                }
                return;
              }

              if (tag === 'HR') {
                ctx.strokeStyle = '#cbd5e1';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(x, y + 8);
                ctx.lineTo(x + maxW, y + 8);
                ctx.stroke();
                return;
              }

              // 默认段落 / 块级文本（支持粗体 / 行内代码 / 普通文本分段换行）
              const runs = exporter._collectInlineRuns(el, { color: '#1e293b' });
              const lines = exporter._wrapRunsToLines(ctx, runs, maxW);
              let cy = y + 25;
              for (let i = 0; i < lines.length; i++) {
                exporter._paintLineRuns(ctx, lines[i], x, cy, '22px ' + fontFamily, monoFamily, '#1e293b');
                cy += 37;
              }
            },

            _collectInlineRuns: function (node, state) {
              const out = [];
              const st = Object.assign({ bold: false, italic: false, code: false, color: '#1e293b' }, state || {});
              const walk = function (n, curSt) {
                if (!n) return;
                if (n.nodeType === 3) {
                  const txt = String(n.nodeValue || '').replace(/\s+/g, ' ');
                  if (txt) {
                    out.push({
                      text: txt,
                      bold: curSt.bold,
                      italic: curSt.italic,
                      code: curSt.code,
                      color: curSt.color
                    });
                  }
                  return;
                }
                if (n.nodeType !== 1) return;
                const tName = (n.tagName || '').toUpperCase();
                if (tName === 'BR') {
                  out.push({ text: '\n', bold: false, italic: false, code: false, color: curSt.color });
                  return;
                }
                const nextSt = Object.assign({}, curSt);
                if (tName === 'STRONG' || tName === 'B') {
                  nextSt.bold = true;
                  nextSt.color = '#0f172a';
                }
                if (tName === 'EM' || tName === 'I') nextSt.italic = true;
                if (tName === 'CODE') {
                  nextSt.code = true;
                  nextSt.color = '#0f766e';
                }
                if (tName === 'A') nextSt.color = '#047857';
                for (let i = 0; i < n.childNodes.length; i++) {
                  walk(n.childNodes[i], nextSt);
                }
              };
              walk(node, st);
              return out;
            },

            _wrapRunsToLines: function (ctx, runs, maxW) {
              const lines = [];
              let curLine = [];
              let curWidth = 0;
              const flushLine = function () {
                lines.push(curLine);
                curLine = [];
                curWidth = 0;
              };
              for (let r = 0; r < runs.length; r++) {
                const run = runs[r];
                if (run.text === '\n') {
                  flushLine();
                  continue;
                }
                ctx.font = (run.bold ? 'bold ' : '') + (run.italic ? 'italic ' : '') + (run.code ? '19px ui-monospace, SFMono-Regular, Menlo, monospace' : '22px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif');
                let seg = '';
                for (let i = 0; i < run.text.length; i++) {
                  const ch = run.text[i];
                  const w = ctx.measureText(seg + ch).width;
                  if (seg && curWidth + w > maxW) {
                    curLine.push({ text: seg, bold: run.bold, italic: run.italic, code: run.code, color: run.color });
                    flushLine();
                    seg = (ch === ' ') ? '' : ch;
                    curWidth = seg ? ctx.measureText(seg).width : 0;
                  } else {
                    seg += ch;
                  }
                }
                if (seg) {
                  const segW = ctx.measureText(seg).width;
                  curLine.push({ text: seg, bold: run.bold, italic: run.italic, code: run.code, color: run.color });
                  curWidth += segW;
                }
              }
              if (curLine.length > 0 || lines.length === 0) {
                lines.push(curLine);
              }
              return lines;
            },

            _paintLineRuns: function (ctx, lineRuns, x, y, defaultFont, monoFamily, defaultColor) {
              if (!Array.isArray(lineRuns) || !lineRuns.length) return;
              let cx = x;
              for (let i = 0; i < lineRuns.length; i++) {
                const seg = lineRuns[i];
                const fontStr = seg.code
                  ? ('19px ' + monoFamily)
                  : ((seg.bold ? 'bold ' : '') + (seg.italic ? 'italic ' : '') + defaultFont);
                ctx.font = fontStr;
                const w = ctx.measureText(seg.text).width;
                if (seg.code) {
                  ctx.fillStyle = '#f1f5f9';
                  ctx.fillRect(cx - 2, y - 20, w + 4, 26);
                }
                ctx.fillStyle = seg.color || defaultColor || '#1e293b';
                ctx.fillText(seg.text, cx, y);
                cx += w;
              }
            },

            dataUrlToBytes: function (dataUrl) {
              const base64 = String(dataUrl || '').split(',')[1] || '';
              const bin = atob(base64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) {
                bytes[i] = bin.charCodeAt(i);
              }
              return bytes;
            },

            buildPdfBlobFromMarkdown: async function (turns) {
              const cleanTurns = (Array.isArray(turns) ? turns : []).filter(function (tr) {
                return tr && tr.type !== 'pdf_upload' && String(tr.text || '').trim();
              });
              const articleMd = await this.distillArticleMarkdown(cleanTurns);
              const pageCanvases = this.renderMarkdownArticleCanvases(articleMd, cleanTurns.length);
              const ptW = 612;
              const ptH = 792;
              const chunks = [];
              const offsets = [0];
              let totalLen = 0;

              const pushChunk = function (part) {
                if (typeof part === 'string') {
                  const enc = new TextEncoder().encode(part);
                  chunks.push(enc);
                  totalLen += enc.length;
                } else {
                  chunks.push(part);
                  totalLen += part.length;
                }
              };

              const objects = [];
              const addObj = function (partsFn) {
                const objNum = objects.length + 1;
                objects.push(partsFn);
                return objNum;
              };

              const catalogId = addObj(function (pagesId) {
                return ['<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>'];
              });
              const pagesId = addObj(function (_, pageIds) {
                return ['<< /Type /Pages /Kids [' + pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + pageIds.length + ' >>'];
              });

              const pageEntries = [];
              for (let i = 0; i < pageCanvases.length; i++) {
                const cv = pageCanvases[i];
                const jpegBytes = this.dataUrlToBytes(cv.toDataURL('image/jpeg', 0.92));
                const imgId = addObj(function () {
                  return [
                    '<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height +
                    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpegBytes.length + ' >>\nstream\n',
                    jpegBytes,
                    '\nendstream'
                  ];
                });
                const contentStr = 'q ' + ptW + ' 0 0 ' + ptH + ' 0 0 cm /Im' + (i + 1) + ' Do Q\n';
                const contentId = addObj(function () {
                  return ['<< /Length ' + contentStr.length + ' >>\nstream\n' + contentStr + 'endstream'];
                });
                const pageId = addObj(function (_, __, pId, cId, imId) {
                  return [
                    '<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + ptW + ' ' + ptH + '] ' +
                    '/Resources << /XObject << /Im' + (i + 1) + ' ' + imId + ' 0 R >> >> ' +
                    '/Contents ' + cId + ' 0 R >>'
                  ];
                });
                pageEntries.push({ pageId: pageId, contentId: contentId, imgId: imgId });
              }

              const pageIds = pageEntries.map(function (pe) { return pe.pageId; });
              pushChunk('%PDF-1.4\n');

              for (let idx = 0; idx < objects.length; idx++) {
                offsets.push(totalLen);
                const pe = pageEntries[Math.floor((idx - 2) / 3)] || {};
                const parts = objects[idx](pagesId, pageIds, pe.pageId, pe.contentId, pe.imgId);
                pushChunk((idx + 1) + ' 0 obj\n');
                for (let k = 0; k < parts.length; k++) {
                  pushChunk(parts[k]);
                }
                pushChunk('\nendobj\n');
              }

              const xrefStart = totalLen;
              pushChunk('xref\n0 ' + (objects.length + 1) + '\n');
              pushChunk('0000000000 65535 f \n');
              for (let x = 1; x <= objects.length; x++) {
                pushChunk(String(offsets[x]).padStart(10, '0') + ' 00000 n \n');
              }
              pushChunk('trailer\n<< /Size ' + (objects.length + 1) + ' /Root ' + catalogId + ' 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF');
              return new Blob(chunks, { type: 'application/pdf' });
            },

            formatMarkdownForExport: function (rawText, docTitle, extraBullets) {
              const title = String(docTitle || t('taskDefaultTitle')).trim();
              let md = String(rawText || '')
                .replace(/\r\n/g, '\n')
                .replace(/^```(?:markdown|md)?\s*\n?/i, '')
                .replace(/\n?```\s*$/i, '')
                .trim();

              // 如果内容缺少 Markdown 标题/分段结构，先将其规范化为清晰的 Markdown 段落与列表
              const hasMarkdownStructure = /(^|\n)\s*(?:#{1,4}\s|[-*+]\s|\d+[.)]\s|>\s|\|)/.test(md);
              if (md && !hasMarkdownStructure) {
                const paras = md.split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean);
                const formattedParas = [];
                for (let i = 0; i < paras.length; i++) {
                  const p = paras[i];
                  if (p.length <= 28 && !/[。！？!?；;，,：:]$/.test(p) && i > 0) {
                    formattedParas.push('## ' + p);
                  } else {
                    const sentences = p.split(/(?<=[。！？!?])\s+/).filter(Boolean);
                    if (sentences.length >= 4 && p.length > 220) {
                      formattedParas.push(sentences.slice(0, 2).join(''));
                      formattedParas.push(sentences.slice(2).map(function (s) { return '- ' + s.trim(); }).join('\n'));
                    } else {
                      formattedParas.push(p);
                    }
                  }
                }
                md = formattedParas.join('\n\n');
              }

              // 通过 marked 的 lexer / parser 校验并规范化 Markdown 节点结构，避免原始松散文本直接进画布
              if (md && typeof window !== 'undefined' && window.marked && typeof window.marked.lexer === 'function') {
                try {
                  const tokens = window.marked.lexer(md);
                  const rebuilt = [];
                  for (let ti = 0; ti < tokens.length; ti++) {
                    const tok = tokens[ti];
                    if (tok.type === 'heading') {
                      const hashes = '#'.repeat(Math.min(4, Math.max(1, tok.depth || 2)));
                      rebuilt.push(hashes + ' ' + String(tok.text || '').trim());
                      rebuilt.push('');
                    } else if (tok.type === 'paragraph') {
                      rebuilt.push(String(tok.text || '').trim());
                      rebuilt.push('');
                    } else if (tok.type === 'blockquote') {
                      const bqLines = String(tok.text || '').split('\n').map(function (l) { return '> ' + l.trim(); });
                      rebuilt.push(bqLines.join('\n'));
                      rebuilt.push('');
                    } else if (tok.type === 'list' && Array.isArray(tok.items)) {
                      for (let li = 0; li < tok.items.length; li++) {
                        const it = tok.items[li];
                        const prefix = tok.ordered ? ((tok.start || 1) + li + '. ') : '- ';
                        const itemTxt = String(it && it.text !== undefined ? it.text : '').replace(/\n+/g, ' ').trim();
                        if (itemTxt) rebuilt.push(prefix + itemTxt);
                      }
                      rebuilt.push('');
                    } else if (tok.type === 'code') {
                      const codeLines = String(tok.text || '').split('\n').map(function (cl) { return '  ' + cl; });
                      rebuilt.push(codeLines.join('\n'));
                      rebuilt.push('');
                    } else if (tok.type === 'table' && Array.isArray(tok.header) && Array.isArray(tok.rows)) {
                      const headers = tok.header.map(function (h) {
                        return String(h && h.text !== undefined ? h.text : '').replace(/\|/g, '\\|').trim();
                      });
                      const aligns = Array.isArray(tok.align) ? tok.align : headers.map(function () { return null; });
                      if (headers.length) {
                        rebuilt.push('| ' + headers.join(' | ') + ' |');
                        const sepCells = headers.map(function (_, ai) {
                          const al = aligns[ai];
                          if (al === 'center') return ':---:';
                          if (al === 'right') return '---:';
                          if (al === 'left') return ':---';
                          return '---';
                        });
                        rebuilt.push('| ' + sepCells.join(' | ') + ' |');
                      }
                      for (let ri = 0; ri < tok.rows.length; ri++) {
                        const rowCells = tok.rows[ri].map(function (c) {
                          return String(c && c.text !== undefined ? c.text : '').replace(/\|/g, '\\|').trim();
                        });
                        if (rowCells.some(Boolean)) {
                          while (rowCells.length < headers.length) rowCells.push('');
                          rebuilt.push('| ' + rowCells.slice(0, Math.max(1, headers.length)).join(' | ') + ' |');
                        }
                      }
                      rebuilt.push('');
                    } else if (tok.type === 'space') {
                      // 统一由段落间距控制
                    } else if (tok.raw) {
                      rebuilt.push(String(tok.raw).trim());
                      rebuilt.push('');
                    }
                  }
                  const joined = rebuilt.join('\n').replace(/\n{3,}/g, '\n\n').trim();
                  if (joined) md = joined;
                } catch (_) {
                  /* 保留已规范化的 md */
                }
              }

              // Deduplicate consecutive identical headings at the very top of md
              const mdLines = md ? md.split('\n') : [];
              const normHeading = function (s) { return String(s || '').replace(/^#+\s*/, '').replace(/[*_`~\s]+/g, '').toLowerCase(); };
              if (mdLines.length >= 2) {
                let firstIdx = -1;
                let secondIdx = -1;
                for (let li = 0; li < mdLines.length; li++) {
                  const tln = mdLines[li].trim();
                  if (!tln) continue;
                  if (firstIdx === -1) { firstIdx = li; continue; }
                  secondIdx = li;
                  break;
                }
                if (firstIdx !== -1 && secondIdx !== -1 && /^#{1,3}\s+/.test(mdLines[firstIdx].trim()) && /^#{1,3}\s+/.test(mdLines[secondIdx].trim())) {
                  if (normHeading(mdLines[firstIdx]) === normHeading(mdLines[secondIdx])) {
                    mdLines.splice(secondIdx, 1);
                    md = mdLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
                  }
                }
              }

              const hasLeadingH1 = /^#\s+/.test(md);
              const parts = [];
              if (title && !hasLeadingH1) parts.push('# ' + title);
              if (md) parts.push(md);
              if (Array.isArray(extraBullets) && extraBullets.length) {
                parts.push('## ' + t('taskSourcesTitle') + '\n' + extraBullets.join('\n'));
              }
              return parts.join('\n\n').trim();
            },

            buildPdfBlobFromMarkdownContent: async function (markdownText, docTitle, itemsCount) {
              const exporter = window.WorkModePdfExporter || this;
              const mdStr = exporter.formatMarkdownForExport(markdownText, docTitle);
              const pageCanvases = exporter.renderMarkdownArticleCanvases(mdStr, Number(itemsCount) || 1);

              const ptW = 612;
              const ptH = 792;
              const chunks = [];
              const offsets = [0];
              let totalLen = 0;

              const pushChunk = function (part) {
                if (typeof part === 'string') {
                  const enc = new TextEncoder().encode(part);
                  chunks.push(enc);
                  totalLen += enc.length;
                } else {
                  chunks.push(part);
                  totalLen += part.length;
                }
              };

              const objects = [];
              const addObj = function (partsFn) {
                const objNum = objects.length + 1;
                objects.push(partsFn);
                return objNum;
              };

              const catalogId = addObj(function (pagesId) {
                return ['<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>'];
              });
              const pagesId = addObj(function (_, pageIds) {
                return ['<< /Type /Pages /Kids [' + pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + pageIds.length + ' >>'];
              });

              const pageEntries = [];
              for (let i = 0; i < pageCanvases.length; i++) {
                const cv = pageCanvases[i];
                const jpegBytes = this.dataUrlToBytes(cv.toDataURL('image/jpeg', 0.92));
                const imgId = addObj(function () {
                  return [
                    '<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height +
                    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpegBytes.length + ' >>\nstream\n',
                    jpegBytes,
                    '\nendstream'
                  ];
                });
                const contentStr = 'q ' + ptW + ' 0 0 ' + ptH + ' 0 0 cm /Im' + (i + 1) + ' Do Q\n';
                const contentId = addObj(function () {
                  return ['<< /Length ' + contentStr.length + ' >>\nstream\n' + contentStr + 'endstream'];
                });
                const pageId = addObj(function (_, __, pId, cId, imId) {
                  return [
                    '<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + ptW + ' ' + ptH + '] ' +
                    '/Resources << /XObject << /Im' + (i + 1) + ' ' + imId + ' 0 R >> >> ' +
                    '/Contents ' + cId + ' 0 R >>'
                  ];
                });
                pageEntries.push({ pageId: pageId, contentId: contentId, imgId: imgId });
              }

              const pageIds = pageEntries.map(function (pe) { return pe.pageId; });
              pushChunk('%PDF-1.4\n');

              for (let idx = 0; idx < objects.length; idx++) {
                offsets.push(totalLen);
                const pe = pageEntries[Math.floor((idx - 2) / 3)] || {};
                const parts = objects[idx](pagesId, pageIds, pe.pageId, pe.contentId, pe.imgId);
                pushChunk((idx + 1) + ' 0 obj\n');
                for (let k = 0; k < parts.length; k++) {
                  pushChunk(parts[k]);
                }
                pushChunk('\nendobj\n');
              }

              const xrefStart = totalLen;
              pushChunk('xref\n0 ' + (objects.length + 1) + '\n');
              pushChunk('0000000000 65535 f \n');
              for (let x = 1; x <= objects.length; x++) {
                pushChunk(String(offsets[x]).padStart(10, '0') + ' 00000 n \n');
              }
              pushChunk('trailer\n<< /Size ' + (objects.length + 1) + ' /Root ' + catalogId + ' 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF');
              return new Blob(chunks, { type: 'application/pdf' });
            },

            exportTaskResult: async function (taskItem, triggerBtn) {
              const exporter = window.WorkModePdfExporter || this;
              if (!taskItem) return;
              if (exporter._isExportingTaskPdf) return;
              exporter._isExportingTaskPdf = true;
              if (triggerBtn) triggerBtn.disabled = true;
              const prevArchiving = !!AppState.archiving;
              AppState.archiving = true;
              if (typeof UI !== 'undefined' && UI.showLoading) {
                UI.showLoading(t('summaryExportingPdf'), t('loadingArchiveSub'));
              }
              try {
                const titleStr = String(taskItem.title || t('taskDefaultTitle')).trim();
                const rawResult = String(taskItem.result || '').trim();
                const srcs = Array.isArray(taskItem.sources) ? taskItem.sources : [];
                const srcLines = srcs.map(function (s, idx) {
                  const u = typeof s === 'string' ? s : (s && s.url ? s.url : '');
                  if (!/^https?:\/\//i.test(u)) return '';
                  const lbl = (typeof s === 'object' && s.title) ? String(s.title).trim() : u;
                  return '- [' + (idx + 1) + '] ' + lbl + ': ' + u;
                }).filter(Boolean);
                const fullMd = exporter.formatMarkdownForExport(rawResult, titleStr, srcLines);

                const blob = new Blob([fullMd.trim() + '\n'], { type: 'text/markdown;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
                const safeSlug = titleStr.replace(/[\/:*?"<>|]+/g, '_').slice(0, 32) || 'task';
                a.href = url;
                a.download = 'Ayuni-task-' + safeSlug + '-' + stamp + '.md';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
                Logger.info('pdf', '已导出任务阅读结果 PDF', { taskId: taskItem.id, title: titleStr });
                UI.toast(t('summaryExportPdfDone'), 'success');
              } catch (err) {
                const msg = err && err.message ? err.message : String(err);
                Logger.error('pdf', '导出任务 PDF 失败', { error: msg });
                UI.toast(t('summaryExportPdfFail', { err: msg }), 'error');
              } finally {
                exporter._isExportingTaskPdf = false;
                AppState.archiving = prevArchiving;
                if (typeof UI !== 'undefined' && UI.hideLoading) {
                  UI.hideLoading();
                }
                if (triggerBtn) triggerBtn.disabled = false;
              }
            },

            exportNow: async function (customTurns, customOpts) {
              const opts = customOpts || {};
              const _b5Exp = (typeof UI !== 'undefined' && UI.getLangBucket5) ? UI.getLangBucket5() : 'en';
              const _expMsg = {
                'zh-CN': { noKey: '未连接大模型：请先在「设置 → 模型与密钥」中配置 API Key 或本地 Ollama 模型', offline: '当前处于离线状态，无法连接云端模型生成文档' },
                'zh-TW': { noKey: '未連線大模型：請先在「設定 → 模型與金鑰」中設定 API Key 或本機 Ollama 模型', offline: '目前處於離線狀態，無法連線雲端模型產生文件' },
                'en': { noKey: 'No AI model connected. Please configure an API Key or local Ollama in Settings first.', offline: 'You are offline. Cannot reach the cloud model to generate the document.' },
                'ja': { noKey: 'AI モデル未接続：先に「設定 → モデルとキー」で API Key またはローカル Ollama を設定してください。', offline: 'オフラインのためクラウドモデルへ接続して文書を生成できません。' },
                'ko': { noKey: 'AI 모델 미연결: 먼저 「설정 → 모델 및 키」에서 API Key 또는 로컬 Ollama를 설정하세요.', offline: '오프라인 상태여서 클라우드 모델에 연결해 문서를 생성할 수 없습니다.' },
                'fr': { noKey: 'Aucun modèle IA connecté. Configurez une clé API ou Ollama local dans Paramètres.', offline: 'Vous êtes hors ligne. Impossible de joindre le modèle cloud pour générer le document.' },
                'es': { noKey: 'Ningún modelo de IA conectado. Configura una clave API u Ollama local en Configuración.', offline: 'Estás sin conexión. No se puede conectar al modelo en la nube para generar el documento.' }
              }[_b5Exp] || { noKey: 'No AI model connected. Please configure an API Key or local Ollama in Settings first.', offline: 'You are offline. Cannot reach the cloud model to generate the document.' };
              if (typeof Store === 'undefined' || !Store.hasActiveApiKey || !Store.hasActiveApiKey()) {
                if (typeof UI !== 'undefined' && UI.toast) {
                  UI.toast(_expMsg.noKey, 'warn');
                }
                if (typeof UI !== 'undefined' && UI.openWorkspace) UI.openWorkspace('model');
                return false;
              }
              const activeProv = Store.getActiveProviderConfig ? Store.getActiveProviderConfig() : null;
              const isLocalProv = !!(activeProv && activeProv.meta && activeProv.meta.noKeyRequired);
              if (!isLocalProv && typeof navigator !== 'undefined' && navigator.onLine === false) {
                if (typeof UI !== 'undefined' && UI.toast) {
                  UI.toast(_expMsg.offline, 'warn');
                }
                return false;
              }
              const btn = opts.triggerBtn || document.getElementById('summaryExportPdfBtn');
              if (btn) btn.disabled = true;
              const sourceTurns = Array.isArray(customTurns) ? customTurns : (AppState.turns || []);
              const prevArchiving = !!AppState.archiving;
              AppState.archiving = true;
              if (typeof UI !== 'undefined' && UI.showLoading) {
                UI.showLoading(t('summaryExportingPdf'), t('loadingArchiveSub'));
              }
              try {
                const exporter = window.WorkModePdfExporter || this;
                const distilledMd = await exporter.distillArticleMarkdown(sourceTurns);
                const h1Match = String(distilledMd || '').match(/^#\s+(.+)$/m);
                const docTitle = (h1Match && h1Match[1] ? h1Match[1].trim() : '') || String(opts.fallbackTitle || t('pdfReportTitle') || 'Ayuni Document').trim();
                const finalMd = exporter.formatMarkdownForExport(distilledMd, docTitle);
                if (typeof UI !== 'undefined' && UI.closeSessionSummaryModal) {
                  UI.closeSessionSummaryModal();
                }
                if (typeof TaskBrain !== 'undefined' && typeof TaskBrain.openDocumentWindow === 'function') {
                  TaskBrain.openDocumentWindow({
                    title: docTitle,
                    markdown: finalMd,
                    badge: (typeof UI !== 'undefined' && UI.tr5) ? UI.tr5({ 'zh-CN': '对话成稿', 'zh-TW': '對話成稿', 'en': 'Document', 'ja': 'ドキュメント', 'ko': '문서', 'fr': 'Document', 'es': 'Documento' }) : 'Document',
                    createdAt: opts.createdAt || Date.now(),
                    filePrefix: 'Ayuni-doc',
                    allowSaveMemory: true
                  });
                } else {
                  const blob = new Blob([finalMd.trim() + '\n'], { type: 'text/markdown;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
                  a.href = url;
                  a.download = 'Ayuni-doc-' + stamp + '.md';
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
                }
                Logger.info('pdf', '已由对话提炼生成独立阅读文档', { turnsCount: sourceTurns.length, title: docTitle });
                return true;
              } catch (err) {
                const msg = err && err.message ? err.message : String(err);
                Logger.error('pdf', '导出文档失败', { error: msg });
                UI.toast(t('summaryExportPdfFail', { err: msg }), 'error');
                return false;
              } finally {
                AppState.archiving = prevArchiving;
                if (typeof UI !== 'undefined' && UI.hideLoading) {
                  UI.hideLoading();
                }
                if (btn) btn.disabled = false;
              }
            }
          };

          const exportPdfBtn = document.getElementById('summaryExportPdfBtn');
          if (exportPdfBtn) {
            exportPdfBtn.addEventListener('click', function () {
              if (window.WorkModePdfExporter && typeof window.WorkModePdfExporter.exportNow === 'function') {
                window.WorkModePdfExporter.exportNow();
              }
            });
          }

          document.addEventListener('click', function (ev) {
            const shareBtn = ev.target && ev.target.closest ? ev.target.closest('#taskResultWinShareBtn') : null;
            if (shareBtn) {
              ev.preventDefault();
              ev.stopPropagation();
              const curId = (typeof TaskBrain !== 'undefined' && TaskBrain.activeResultWindowTaskId) ? TaskBrain.activeResultWindowTaskId : '';
              const customDoc = (curId === '__custom_doc__' && typeof TaskBrain !== 'undefined' && TaskBrain.activeCustomDoc) ? TaskBrain.activeCustomDoc : null;
              const cList = (typeof TaskBrain !== 'undefined' && TaskBrain.state && Array.isArray(TaskBrain.state.completed)) ? TaskBrain.state.completed : [];
              const tObj = customDoc || cList.find(function (x) { return x.id === curId; }) || cList[0] || {
                title: (document.getElementById('taskResultWinTitle') && document.getElementById('taskResultWinTitle').textContent) || ayuniTr('shareTaskDefaultTitle'),
                result: (document.getElementById('taskResultWinBody') && document.getElementById('taskResultWinBody').innerText) || ''
              };
              if (typeof AyuniSocialShare !== 'undefined' && AyuniSocialShare.open) {
                AyuniSocialShare.open({ title: tObj.title || ayuniTr('shareTaskDefaultTitle'), markdown: tObj.result || '' });
              }
              return;
            }
            const btn = ev.target && ev.target.closest ? ev.target.closest('#taskResultWinExportPdfBtn') : null;
            if (!btn) return;
            ev.preventDefault();
            ev.stopPropagation();
            const currentTaskId = (typeof TaskBrain !== 'undefined' && TaskBrain.activeResultWindowTaskId)
              ? TaskBrain.activeResultWindowTaskId
              : '';
            const customDoc = (currentTaskId === '__custom_doc__' && typeof TaskBrain !== 'undefined' && TaskBrain.activeCustomDoc) ? TaskBrain.activeCustomDoc : null;
            const list = (typeof TaskBrain !== 'undefined' && TaskBrain.state && Array.isArray(TaskBrain.state.completed))
              ? TaskBrain.state.completed
              : [];
            const taskObj = customDoc || list.find(function (x) { return x.id === currentTaskId; }) || list[0] || {
              id: currentTaskId || 'task-reader',
              title: (document.getElementById('taskResultWinTitle') && document.getElementById('taskResultWinTitle').textContent) || t('taskDefaultTitle'),
              result: (document.getElementById('taskResultWinBody') && document.getElementById('taskResultWinBody').innerText) || ''
            };
            if (window.WorkModePdfExporter && typeof window.WorkModePdfExporter.exportTaskResult === 'function') {
              window.WorkModePdfExporter.exportTaskResult(taskObj, btn);
            }
          });

          // 停止对话弹窗
          document.getElementById('summaryCloseBtn').addEventListener('click', function () {
            LockScreen.pendingLockAfterSummary = false;
            LockScreen.pendingLockReason = '';
            self.closeSessionSummaryModal();
          });
          document.getElementById('summaryDiscardBtn').addEventListener('click', function () {
            const shouldLock = LockScreen.pendingLockAfterSummary;
            const lockReason = LockScreen.pendingLockReason || 'after_summary_discard';
            LockScreen.pendingLockAfterSummary = false;
            LockScreen.pendingLockReason = '';
            self.closeSessionSummaryModal();
            if (typeof self.enterStageStandby === 'function') {
              self.enterStageStandby();
            }
            if (shouldLock) LockScreen.lock(lockReason);
          });
          const _sumArchChkEl = document.getElementById('summaryArchiveCheckbox');
          if (_sumArchChkEl) {
            _sumArchChkEl.addEventListener('change', function () {
              self.syncSummaryActionTips();
            });
          }
          const runSessionEndFlow = async function (triggerBtn, generateDocFirst) {
            const confirmBtn = document.getElementById('summaryConfirmBtn');
            const docEndBtn = document.getElementById('summaryGenDocEndBtn');
            if ((triggerBtn && triggerBtn.disabled) || (confirmBtn && confirmBtn.disabled)) return;
            if (confirmBtn) confirmBtn.disabled = true;
            if (docEndBtn) docEndBtn.disabled = true;
            const shouldArchive = !!(_sumArchChkEl && _sumArchChkEl.checked);
            const shouldLock = LockScreen.pendingLockAfterSummary;
            const lockReason = LockScreen.pendingLockReason || 'after_summary_confirm';
            LockScreen.pendingLockAfterSummary = false;
            LockScreen.pendingLockReason = '';
            try {
              if (generateDocFirst) {
                const snapshotTurns = Array.isArray(AppState.turns) ? AppState.turns.slice() : [];
                const okDoc = (window.WorkModePdfExporter && typeof window.WorkModePdfExporter.exportNow === 'function')
                  ? await window.WorkModePdfExporter.exportNow(snapshotTurns, { triggerBtn: triggerBtn })
                  : false;
                if (!okDoc) {
                  return;
                }
                if (shouldArchive) {
                  await Conversation.archiveCurrentTurns(false);
                } else {
                  AppState.turns = [];
                  AppState.lastTurnAt = 0;
                  Store.saveTurns([]);
                  if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.archiveAndClearCurrentSession) ArchivedDocStore.archiveAndClearCurrentSession();
                  else if (typeof SessionDocStore !== 'undefined' && SessionDocStore.clear) SessionDocStore.clear();
                }
              } else if (shouldArchive) {
                self.closeSessionSummaryModal();
                await Conversation.archiveCurrentTurns(false);
              } else {
                self.closeSessionSummaryModal();
                AppState.turns = [];
                AppState.lastTurnAt = 0;
                Store.saveTurns([]);
                if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.archiveAndClearCurrentSession) ArchivedDocStore.archiveAndClearCurrentSession();
                else if (typeof SessionDocStore !== 'undefined' && SessionDocStore.clear) SessionDocStore.clear();
              }
              // 统一完全结束所有会话状态（含工作/阅读模式、PDF阅读器、麦克风/语音与模式锁定），回到首页
              if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen && WorkModePdfReader.isOpen()) {
                WorkModePdfReader.exitPromptForWorkReview = false;
                if (WorkModePdfReader.isFullscreen && WorkModePdfReader.toggleFullscreen) {
                  try { await WorkModePdfReader.toggleFullscreen(false); } catch (_) {}
                }
                WorkModePdfReader.close();
              }
              AppState.workMode = false;
              AppState.sessionInputMode = '';
              AppState.textMode = false;
              const tInpReset = document.getElementById('textSessionInput');
              if (tInpReset) tInpReset.value = '';
              try { if (typeof stt !== 'undefined' && stt && stt.stop) stt.stop(); } catch (_) {}
              try { if (typeof meter !== 'undefined' && meter && meter.stop) meter.stop(); } catch (_) {}
              try { if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel(); } catch (_) {}
              AppState.settings = Store.saveSettings({ alwaysListen: false });
              AppState.reqId++;
              AppState.speakId++;
              AppState.pendingUserText = '';
              AppState.deferredUserText = '';
              AppState.currentSentence = '';
              AppState.lastSpokenReply = '';
              AppState.convState = 'idle';
              const _keepOrbLit = !!(typeof Store !== 'undefined' && Store.hasActiveApiKey && Store.hasActiveApiKey());
              if (typeof orb !== 'undefined' && orb) {
                orb.setMuted(!_keepOrbLit);
                orb.setState('idle');
              }
              if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) {
                pdfReaderOrb.setMuted(!_keepOrbLit);
                pdfReaderOrb.setState('idle');
              }
              if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption('');
              self.renderWorkModeUI();
              self.renderStateUI();
              self.updateChatHistoryBadge();
              self.updateIdleArchivePrompt();
              if (generateDocFirst) {
                self.toast(
                  shouldArchive
                    ? self.tr5({ 'zh-CN': '已生成独立文档、存入记忆并结束本次会话', 'zh-TW': '已產生獨立文件、存入記憶並結束本次會話', 'en': 'Document generated, memory saved & session ended', 'ja': 'ドキュメントを生成し、メモリに保存して会話を終了しました', 'ko': '독립 문서를 생성하고 메모리에 저장한 뒤 세션을 종료했습니다', 'fr': 'Document généré, mémorisé et session terminée', 'es': 'Documento generado, memoria guardada y sesión finalizada' })
                    : self.tr5({ 'zh-CN': '已生成独立文档并结束本次会话', 'zh-TW': '已產生獨立文件並結束本次會話', 'en': 'Document generated & session ended', 'ja': 'ドキュメントを生成し、会話を終了しました', 'ko': '독립 문서를 생성하고 세션을 종료했습니다', 'fr': 'Document généré et session terminée', 'es': 'Documento generado y sesión finalizada' }),
                  'success'
                );
              } else if (!shouldArchive) {
                self.toast(t('toastSessionEnded'), 'info');
              }
              if (shouldLock) LockScreen.lock(lockReason);
            } finally {
              if (confirmBtn) confirmBtn.disabled = false;
              if (docEndBtn) docEndBtn.disabled = !(Array.isArray(AppState.turns) && AppState.turns.length > 0);
            }
          };
          const _sumConfBtnEl = document.getElementById('summaryConfirmBtn');
          if (_sumConfBtnEl) _sumConfBtnEl.addEventListener('click', function (e) { runSessionEndFlow(e.currentTarget, false); });
          const _sumDocBtnEl = document.getElementById('summaryGenDocEndBtn');
          if (_sumDocBtnEl) _sumDocBtnEl.addEventListener('click', function (e) { runSessionEndFlow(e.currentTarget, true); });


          // 4 步引导导航（0: 声音, 1: 麦克风, 2: API Key, 3: 锁屏密码）
          document.getElementById('obPrevBtn').addEventListener('click', function () {
            if (AppState.onboardingStep === 1) {
              const pId = AppState.onboardingProviderId || 'gemini';
              const keyEl = document.getElementById('obKeyInput');
              const modelEl = document.getElementById('obModelInput');
              const urlEl = document.getElementById('obBaseUrlInput');
              if (keyEl) {
                const k = keyEl.value.trim();
                const m = (modelEl && modelEl.value.trim()) || PROVIDERS_META[pId].defaultModel;
                const u = urlEl ? urlEl.value.trim() : '';
                AppState.settings = Store.saveSettings({ activeProvider: pId });
                AppState.providers = Store.saveProviderConfig(pId, { apiKey: k, model: m, baseUrl: u });
              }
            }
            if (AppState.onboardingStep > 0) {
              AppState.onboardingStep--;
              self.renderOnboardingStep();
            }
          });
          document.getElementById('obSkipBtn').addEventListener('click', function () {
            self.finishOnboarding();
          });
          document.getElementById('obNextBtn').addEventListener('click', function () {
            if (AppState.onboardingStep === 0) {
              AppState.onboardingStep = 1;
              self.renderOnboardingStep();
              return;
            }
            const pId = AppState.onboardingProviderId || 'gemini';
            const keyEl = document.getElementById('obKeyInput');
            const modelEl = document.getElementById('obModelInput');
            const urlEl = document.getElementById('obBaseUrlInput');
            if (keyEl) {
              const k = keyEl.value.trim();
              const m = (modelEl && modelEl.value.trim()) || PROVIDERS_META[pId].defaultModel;
              const u = urlEl ? urlEl.value.trim() : '';
              AppState.settings = Store.saveSettings({ activeProvider: pId });
              AppState.providers = Store.saveProviderConfig(pId, { apiKey: k, model: m, baseUrl: u });
              Conversation.enforceApiKeyGate();
              self.renderStatusPills();
              self.renderModelTab();
            }
            self.finishOnboarding();
          });

          // 自定义确认弹窗
          document.getElementById('confirmCancelBtn').addEventListener('click', function () { self.closeConfirm(false); });
          document.getElementById('confirmOkBtn').addEventListener('click', function () { self.closeConfirm(true); });

          // 网络状态与窗口尺寸变化
          window.addEventListener('online', function () { self.renderStatusPills(); });
          window.addEventListener('offline', function () { self.renderStatusPills(); });
          window.addEventListener('resize', function () {
          if (typeof UI !== 'undefined' && UI.syncComplianceFooterHeight) UI.syncComplianceFooterHeight();
            if (orb) orb.resize();
            if (welcomeOrb) welcomeOrb.resize();
          });
        }
      };



      /* ============================================================================
       * Ayn 2.0: 工作台「日程与定时任务」面板动态注入（无需修改 index.html 即可生效）
       * ============================================================================ */
      UI.ensureScheduleWorkbenchTab = function () {
        const wsModal = document.querySelector('#workspaceModal .ws-modal');
        const tabsBar = document.querySelector('#workspaceModal .ws-tabs');
        const wsBody = document.querySelector('#workspaceModal .ws-body');
        if (!tabsBar || !wsBody) return;

        // Move workbench menu out of top header into a dedicated left sidebar
        if (wsModal && !wsModal.querySelector('.ws-shell')) {
          const shell = document.createElement('div');
          shell.className = 'ws-shell';
          const sidebar = document.createElement('aside');
          sidebar.className = 'ws-sidebar';
          const lbl = document.createElement('div');
          lbl.className = 'ws-sidebar-section-label';
          lbl.textContent = ayuniTr('wsSidebarTitle');
          sidebar.appendChild(lbl);
          sidebar.appendChild(tabsBar);
          wsBody.parentNode.insertBefore(shell, wsBody);
          shell.appendChild(sidebar);
          shell.appendChild(wsBody);
        }

        const oldSchedTab = document.getElementById('wsTabSchedule');
        if (oldSchedTab) oldSchedTab.remove();
        const oldSchedPanel = document.getElementById('tab-schedule');
        if (oldSchedPanel) oldSchedPanel.remove();
      };

      UI.renderScheduleTab = function () {
        this.ensureScheduleWorkbenchTab();
        const panel = document.getElementById('tab-schedule');
        if (!panel || typeof ScheduleStore === 'undefined') return;
        const esc = this.escapeHtml.bind(this);
        const all = ScheduleStore.getAll();
        const todos = all.filter(function (x) { return x.kind === 'todo'; });
        const crons = all.filter(function (x) { return x.kind === 'cron'; });

        const todoCards = todos.length
          ? todos.map(function (td) {
              const dtStr = td.dueAt ? new Date(td.dueAt).toLocaleString(getLangConfig().locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : ayuniTr('schedNoTime');
              return (
                '<div class="sched-card">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
                    '<label style="display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;min-width:0;">' +
                      '<input type="checkbox" data-sched-done="' + esc(td.id) + '" ' + (td.done ? 'checked' : '') + ' style="width:18px;height:18px;accent-color:var(--accent);" />' +
                      '<span class="sched-card-title" style="' + (td.done ? 'text-decoration:line-through;opacity:0.55;' : '') + '">' + esc(td.title) + '</span>' +
                    '</label>' +
                    '<button type="button" class="btn-ghost btn-danger-outline" data-sched-del="' + esc(td.id) + '">' + esc(ayuniTr('schedDeleteBtn')) + '</button>' +
                  '</div>' +
                  '<div class="sched-card-meta">' + esc(ayuniTr('schedTimePrefix')) + esc(dtStr) + '</div>' +
                '</div>'
              );
            }).join('')
          : '<div class="glass-soft" style="border-radius:14px;padding:18px;color:var(--text-secondary);">' + esc(ayuniTr('schedEmptyTodos')) + '</div>';

        const cronCards = crons.length
          ? crons.map(function (cr) {
              const ruleStr = cr.recurrence === 'weekdays'
                ? ayuniTr('schedRuleWeekdays', { t: cr.timeOfDay })
                : (cr.recurrence === 'interval' ? ayuniTr('schedRuleInterval', { m: cr.intervalMin }) : ayuniTr('schedRuleDaily', { t: cr.timeOfDay }));
              return (
                '<div class="sched-card">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
                    '<span class="sched-card-title">' + esc(cr.title) + '</span>' +
                    '<div style="display:flex;align-items:center;gap:8px;">' +
                      '<button type="button" class="btn-ghost" data-sched-run="' + esc(cr.id) + '">' + esc(ayuniTr('schedRunNowBtn')) + '</button>' +
                      '<label class="toggle-switch"><input type="checkbox" data-sched-toggle="' + esc(cr.id) + '" ' + (cr.enabled ? 'checked' : '') + ' /><span class="toggle-track"></span></label>' +
                      '<button type="button" class="btn-ghost btn-danger-outline" data-sched-del="' + esc(cr.id) + '">' + esc(ayuniTr('schedDeleteBtn')) + '</button>' +
                    '</div>' +
                  '</div>' +
                  '<div class="sched-card-meta">' + esc(ayuniTr('schedRulePrefix')) + esc(ruleStr) + esc(ayuniTr('schedServicePrefix')) + esc(cr.service || 'reminder') + '</div>' +
                  (cr.lastResult ? ('<div class="sched-card-result">' + esc(cr.lastResult) + '</div>') : '') +
                '</div>'
              );
            }).join('')
          : '<div class="glass-soft" style="border-radius:14px;padding:18px;color:var(--text-secondary);">' + esc(ayuniTr('schedEmptyCrons')) + '</div>';

        panel.innerHTML =
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">' +
            '<div>' +
              '<h3 style="font-size:18px;font-weight:700;color:var(--text-primary);">' + esc(ayuniTr('schedTitle')) + '</h3>' +
              '<div style="font-size:13.5px;color:var(--text-secondary);margin-top:4px;">' + esc(ayuniTr('schedSub')) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sched-grid">' +
            '<div class="sched-col"><div style="font-size:14.5px;font-weight:700;color:var(--text-primary);">' + esc(ayuniTr('schedTodosHeading', { n: todos.length })) + '</div>' + todoCards + '</div>' +
            '<div class="sched-col"><div style="font-size:14.5px;font-weight:700;color:var(--text-primary);">' + esc(ayuniTr('schedCronsHeading', { n: crons.length })) + '</div>' + cronCards + '</div>' +
          '</div>';

        const addQuick = function () {
          const inp = document.getElementById('schedQuickInput');
          const txt = String(inp ? inp.value : '').trim();
          if (!txt) return;
          const parsed = ScheduleStore.parseNaturalCommand(txt) || { kind: 'todo', title: txt, dueAt: Date.now() + 3600000, service: 'reminder', payload: {} };
          const saved = ScheduleStore.add(parsed);
          if (inp) inp.value = '';
          UI.renderScheduleTab();
          if (typeof StageTaskSlot !== 'undefined' && StageTaskSlot.notifySchedule) {
            StageTaskSlot.notifySchedule(saved, 'created');
          }
          UI.toast(ayuniTr('schedAddedToast', { title: saved.title }), 'success');
        };
        const addBtn = document.getElementById('schedQuickAddBtn');
        const quickInp = document.getElementById('schedQuickInput');
        if (addBtn) addBtn.addEventListener('click', addQuick);
        if (quickInp) quickInp.addEventListener('keydown', function (e) { if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(e) : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process'))) return; if (e.key === 'Enter') addQuick(); });

        panel.querySelectorAll('[data-sched-done]').forEach(function (cb) {
          cb.addEventListener('change', function () {
            ScheduleStore.update(cb.dataset.schedDone, { done: cb.checked });
            UI.renderScheduleTab();
          });
        });
        panel.querySelectorAll('[data-sched-toggle]').forEach(function (cb) {
          cb.addEventListener('change', function () {
            ScheduleStore.update(cb.dataset.schedToggle, { enabled: cb.checked });
            UI.toast(cb.checked ? ayuniTr('schedEnabledToast') : ayuniTr('schedPausedToast'), 'info');
          });
        });
        panel.querySelectorAll('[data-sched-run]').forEach(function (btn) {
          btn.addEventListener('click', async function () {
            btn.disabled = true;
            btn.textContent = ayuniTr('schedRunningBtn');
            await ScheduleDaemon.runNow(btn.dataset.schedRun);
            UI.renderScheduleTab();
          });
        });
        panel.querySelectorAll('[data-sched-del]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            ScheduleStore.remove(btn.dataset.schedDel);
            UI.renderScheduleTab();
            UI.toast(ayuniTr('schedDeletedToast'), 'info');
          });
        });
      };

      /* ============================================================================
       * Ayn 2.0: 统一「阅读与写作」全屏工作室 (v9)
       * 1. 阅读划词不再触发整页重绘导致跳回开头，保留当前滚动位置与选区高亮
       * 2. 写作模式输入/换行时自动平滑滚动到底部，避免最后一行被底栏遮挡
       * 3. 阅读模式不主动上传作者全文；仅当用户有划词选中时，将选中片段一起发送给模型
       * 4. 移除阅读与写作模式中的陪伴机器人，专注读写
       * 5. 读写模式下的所有问答统一写入 AppState.turns（聊天记录）并持久化
       * ============================================================================ */
            /* ReadingWritingStudio decoupled into js/ui/unified-studio.js */

function getAyuniPureLogoSvg(sizePx) {
  const sz = sizePx || 32;
  if (typeof window !== 'undefined' && typeof window.createBrandLogoSvg === 'function') {
    return window.createBrandLogoSvg(sz);
  }
  return '';
}

function syncAyuniFaviconAndSlots() {
  if (typeof document === 'undefined') return;
  const markCol = (typeof window !== 'undefined' && typeof window.getBrandThemeColor === 'function')
    ? window.getBrandThemeColor()
    : ((document.documentElement.getAttribute('data-theme') || 'dark') === 'light'
      ? '#0b7f58'
      : ((document.documentElement.getAttribute('data-theme') || 'dark') === 'mono' ? '#1c1917' : ((document.documentElement.getAttribute('data-theme') || 'dark') === 'light' ? '#0b7f58' : '#a7f3d0')));
  // Keep static /favicon.svg and /apple-touch-icon.png intact to prevent repeated browser network re-fetches.
  // Only fall back to dynamic data URI if no static favicon href exists in <head>.
  const existingFav = document.querySelector('link[rel="icon"]');
  const existingFavHref = existingFav ? String(existingFav.getAttribute('href') || '').trim() : '';
  if (!existingFavHref) {
    const favHref = (typeof window !== 'undefined' && typeof window.createBrandFaviconDataUrl === 'function')
      ? window.createBrandFaviconDataUrl(markCol)
      : '';
    if (favHref && document.head) {
      const linkEl = existingFav || document.createElement('link');
      linkEl.id = 'aynFavicon';
      linkEl.rel = 'icon';
      linkEl.type = 'image/svg+xml';
      linkEl.href = favHref;
      if (!linkEl.parentNode) document.head.appendChild(linkEl);
    }
  }

  document.querySelectorAll('.brand-logo-slot').forEach(function (slot) {
    slot.classList.add('ayn-pure-mark');
    slot.style.color = markCol;
    const isTop = slot.id === 'mainHeaderLogo' || !!slot.closest('.top-bar');
    const sz = isTop ? 32 : 28;
    slot.style.width = sz + 'px';
    slot.style.height = sz + 'px';
    const expected = getAyuniPureLogoSvg(sz);
    if (expected && slot.innerHTML !== expected) slot.innerHTML = expected;
  });

  const welcomeSlot = document.querySelector('#welcomeScreen .brand-logo-slot, #ayuniWelcomeLogoSlot');
  if (welcomeSlot) {
    welcomeSlot.classList.add('ayn-pure-mark');
    welcomeSlot.style.color = markCol;
    welcomeSlot.style.width = '92px';
    welcomeSlot.style.height = '92px';
    const expectedW = getAyuniPureLogoSvg(92);
    if (expectedW && welcomeSlot.innerHTML !== expectedW) welcomeSlot.innerHTML = expectedW;
  }
  const lockSlot = document.querySelector('#lockScreenModal .brand-logo-slot, #ayuniLockLogoSlot');
  if (lockSlot) {
    lockSlot.classList.add('ayn-pure-mark');
    lockSlot.style.color = markCol;
    lockSlot.style.width = '88px';
    lockSlot.style.height = '88px';
    const expectedL = getAyuniPureLogoSvg(88);
    if (expectedL && lockSlot.innerHTML !== expectedL) lockSlot.innerHTML = expectedL;
  }

  const welcomeTitleEl = document.querySelector('#welcomeScreen .welcome-title');
  if (welcomeTitleEl) {
    welcomeTitleEl.setAttribute('data-ayn-headline', 'ayuni_v3');
    const expectedWelTitle = '<span class="welcome-ayuni-wordmark">Ayuni</span>';
    if (welcomeTitleEl.innerHTML !== expectedWelTitle) {
      welcomeTitleEl.innerHTML = expectedWelTitle;
    }
  }

  document.querySelectorAll('.brand-name').forEach(function (bn) {
    const expectedBrandHtml = 'Ayuni';
    if (bn.innerHTML !== expectedBrandHtml) {
      bn.innerHTML = expectedBrandHtml;
    }
  });
}
if (typeof window !== 'undefined') {
  window.syncAyuniFaviconAndSlots = syncAyuniFaviconAndSlots;
}


/* ===== [theme-fix] runtime: mono-safe theme applier & boot re-assert ===== */
(function () {
  if (typeof window === 'undefined') return;
  var VALID = ['light', 'dark', 'mono'];
  function norm(v) { return VALID.indexOf(v) >= 0 ? v : 'mono'; }
  function readStored() {
    try {
      var p = window.localStorage.getItem('ayn_preferred_theme_v1');
      if (VALID.indexOf(p) >= 0) return p;
      var raw = window.localStorage.getItem('ayn_appearance_config_v4');
      if (raw) { var o = JSON.parse(raw); if (o && VALID.indexOf(o.theme) >= 0) return o.theme; }
      var sr = window.localStorage.getItem('ayn_web_settings_v5');
      if (sr) { var so = JSON.parse(sr); var st = so && (so.theme || so.themeSkin); if (VALID.indexOf(st) >= 0) return st; }
    } catch (e) {}
    return 'mono';
  }
  function applyThemeSkin(theme) {
    var next = norm(theme);
    if (typeof AynAppearanceStore !== 'undefined' && AynAppearanceStore.update) {
      AynAppearanceStore.update({ theme: next });
    } else {
      document.documentElement.setAttribute('data-theme', next);
      if (document.body) document.body.setAttribute('data-theme', next);
    }
    if (typeof window.syncAyuniFaviconAndSlots === 'function') {
      try { window.syncAyuniFaviconAndSlots(); } catch (e) {}
    }
    return next;
  }
  function reassert() {
    window.applyThemeSkin = applyThemeSkin;
    var stored = readStored();
    if (document.documentElement.getAttribute('data-theme') !== stored) applyThemeSkin(stored);
    var sel = document.getElementById('topSkinSelect');
    if (sel && sel.value !== stored) sel.value = stored;
  }
  window.applyThemeSkin = applyThemeSkin;
  window.AynThemeFix = { readStored: readStored, apply: applyThemeSkin, normalize: norm, reassert: reassert };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reassert, { once: true });
  else reassert();
  function syncReadyOrbLit() {
    try {
      if (typeof Store !== 'undefined' && Store.hasActiveApiKey && Store.hasActiveApiKey()) {
        if (typeof AppState !== 'undefined' && AppState.sessionInputMode !== 'voice') {
          if (typeof orb !== 'undefined' && orb && typeof orb.setMuted === 'function') orb.setMuted(false);
          if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb && typeof pdfReaderOrb.setMuted === 'function') pdfReaderOrb.setMuted(false);
        }
      }
    } catch (_) {}
  }
  window.addEventListener('load', function () { reassert(); syncReadyOrbLit(); setTimeout(function () { reassert(); syncReadyOrbLit(); }, 80); setTimeout(function () { reassert(); syncReadyOrbLit(); }, 500); }, { once: true });
})();
