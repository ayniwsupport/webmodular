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
        completedPopupTaskId: '',
        activeScheduleCard: null,
        scheduleAutoHideTimer: 0,
        dismissedIds: new Set(),
        lastRenderedSig: '',

        notifySchedule: function (item, reason) {
          if (!item || !item.id) return;
          clearTimeout(this.scheduleAutoHideTimer);
          this.activeScheduleCard = { item: item, reason: reason || 'created', shownAt: Date.now() };
          this.lastRenderedSig = '';
          this.sync(Date.now());
          const self = this;
          this.scheduleAutoHideTimer = setTimeout(function () {
            if (self.activeScheduleCard && self.activeScheduleCard.item && self.activeScheduleCard.item.id === item.id) {
              self.dismissSchedule();
            }
          }, 22000);
        },

        dismissSchedule: function () {
          clearTimeout(this.scheduleAutoHideTimer);
          this.activeScheduleCard = null;
          this.lastRenderedSig = '';
          this.sync(Date.now());
        },

        notifyCompleted: function (task) {
          if (!task || !task.id) return;
          if (this.dismissedIds.has(task.id)) return;
          this.completedPopupTaskId = task.id;
          this.lastRenderedSig = '';
          this.sync(Date.now());
        },

        dismissCompleted: function (taskId) {
          if (taskId) this.dismissedIds.add(taskId);
          if (!taskId || this.completedPopupTaskId === taskId) {
            this.completedPopupTaskId = '';
          }
          this.lastRenderedSig = '';
          this.sync(Date.now());
        },

        buildCompletedTaskVM: function (doneTask) {
          if (!doneTask) return null;
          const isErr = doneTask.status === 'error';
          const summarySnippet = String(doneTask.spokenSummary || doneTask.result || '')
            .replace(/\[\[[^\]]+\]\]/g, '')
            .replace(/!\[[^\]]*\]\([^)]+\)/g, '[图片]')
            .replace(/[#*`>\[\]]+/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 150);
          const start = Number(doneTask.runStartedAt || doneTask.createdAt || 0);
          const end = Number(doneTask.finishedAt || 0);
          const sec = (start && end >= start) ? Math.max(1, Math.round((end - start) / 1000)) : 0;
          const durText = sec ? (sec >= 60 ? (Math.floor(sec / 60) + 'm ' + (sec % 60) + 's') : (sec + 's')) : '';
          const srcCount = Array.isArray(doneTask.sources) ? doneTask.sources.length : 0;
          const metaText = [durText, srcCount ? (srcCount + ' 信源') : ''].filter(Boolean).join(' · ');

          return {
            id: doneTask.id,
            kind: doneTask.status || 'completed',
            accent: isErr ? 'amber' : 'mint',
            badgeText: isErr ? t('taskStageError') : t('taskStageDone'),
            metaText: metaText,
            title: doneTask.title || t('taskDefaultTitle'),
            summaryText: summarySnippet || (isErr ? t('taskStageError') : t('taskStageDone')),
            cancellable: true,
            cancelLabel: t('summaryCloseBtn'),
            onOpen: function () {
              StageTaskSlot.dismissCompleted(doneTask.id);
              if (typeof TaskBrain !== 'undefined') {
                if (typeof TaskBrain.openResultWindow === 'function') {
                  TaskBrain.openResultWindow(doneTask.id);
                } else {
                  TaskBrain.highlightedTaskId = doneTask.id;
                  TaskBrain.openDrawer();
                }
              }
            },
            onCancel: function () {
              StageTaskSlot.dismissCompleted(doneTask.id);
            }
          };
        },

        sync: function (now) {
          const slot = document.getElementById('stageTaskCardSlot');
          if (!slot) return;
          // 执行过程中不在前台展示任务卡片；仅在任务执行完成后弹出卡片
          const locked = !!(typeof LockScreen !== 'undefined' && LockScreen.locked);
          const obEl = document.getElementById('onboardingModal');
          const obOpen = !!(obEl && !obEl.classList.contains('hidden'));
          const archiving = !!(typeof AppState !== 'undefined' && AppState.archiving);
          const completedList = (typeof TaskBrain !== 'undefined' && TaskBrain.state && Array.isArray(TaskBrain.state.completed))
            ? TaskBrain.state.completed
            : [];

          const hideCard = function (self) {
            self.lastRenderedSig = '';
            slot.classList.add('hidden');
            if (typeof slot._aynUnmount === 'function') {
              try { slot._aynUnmount(); } catch (_) {}
              slot._aynUnmount = null;
            }
            slot.innerHTML = '';
          };

          if (locked || obOpen || archiving) {
            hideCard(this);
            return;
          }

          if (this.activeScheduleCard && this.activeScheduleCard.item) {
            const sc = this.activeScheduleCard.item;
            const rsn = this.activeScheduleCard.reason;
            const badgeLabel = rsn === 'triggered' ? '定时任务已执行' : (rsn === 'due' ? '日程到点' : (rsn === 'upcoming' ? '即将到来' : (sc.kind === 'cron' ? '定时任务已建立' : '日程已记录')));
            const timeMeta = sc.kind === 'cron'
              ? ((sc.recurrence === 'weekdays' ? '交易日 ' : (sc.recurrence === 'interval' ? ('每 ' + sc.intervalMin + 'm') : '每日 ')) + (sc.recurrence === 'interval' ? '' : (sc.timeOfDay || '')))
              : (sc.dueAt ? new Date(sc.dueAt).toLocaleString(getLangConfig().locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
            const vm = {
              id: sc.id,
              kind: 'schedule',
              accent: (rsn === 'due' || rsn === 'upcoming') ? 'amber' : 'mint',
              badgeText: badgeLabel,
              metaText: timeMeta,
              title: sc.title || '日程提醒',
              summaryText: sc.lastResult || (sc.kind === 'cron' ? '将在设定时间自动执行并在右侧推送结果。' : '点击可打开工作台查看或管理全部日程。'),
              cancellable: true,
              cancelLabel: '关闭',
              onOpen: function () {
                StageTaskSlot.dismissSchedule();
                if (typeof UI !== 'undefined' && UI.openWorkspace) UI.openWorkspace('schedule');
              },
              onCancel: function () {
                StageTaskSlot.dismissSchedule();
              }
            };
            const sSig = 'sched||' + vm.id + '||' + vm.badgeText + '||' + vm.summaryText;
            slot.classList.remove('hidden');
            if (sSig !== this.lastRenderedSig || !slot.querySelector('.stage-task-card')) {
              this.lastRenderedSig = sSig;
              AynComponentSystem.renderInto(slot, 'StageTaskCard', vm);
            }
            return;
          }

          if (!this.completedPopupTaskId) {
            hideCard(this);
            return;
          }

          const popupId = this.completedPopupTaskId;
          if (this.dismissedIds.has(popupId)) {
            this.completedPopupTaskId = '';
            hideCard(this);
            return;
          }

          const hit = completedList.find(function (x) { return x && x.id === popupId; });
          if (!hit) {
            this.completedPopupTaskId = '';
            hideCard(this);
            return;
          }

          const vm = this.buildCompletedTaskVM(hit, now || Date.now());
          if (!vm) {
            hideCard(this);
            return;
          }

          const sig = [
            vm.id || '',
            vm.kind || '',
            vm.accent || '',
            vm.badgeText || '',
            vm.metaText || '',
            vm.title || '',
            vm.summaryText || '',
            vm.cancelLabel || ''
          ].join('||');

          slot.classList.remove('hidden');
          if (sig === this.lastRenderedSig && slot.querySelector('.stage-task-card')) {
            return;
          }

          const isFirstMount = !slot.querySelector('.stage-task-card');
          this.lastRenderedSig = sig;
          AynComponentSystem.renderInto(slot, 'StageTaskCard', vm);
          const cardEl = slot.querySelector('.stage-task-card');
          if (cardEl && isFirstMount) {
            cardEl.classList.add('is-entering');
            setTimeout(function () {
              if (cardEl) cardEl.classList.remove('is-entering');
            }, 240);
          }
        }
      };

      const UI = {
        ensureSkinSelectHasMonoOption: function (sel) {
          if (!sel) return;
          if (!Array.from(sel.options || []).some(function (o) { return o.value === 'mono'; })) {
            const monoOpt = document.createElement('option');
            monoOpt.value = 'mono';
            monoOpt.textContent = '纯黑白排版 (Mono)';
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

        init: function () {
          this.applySavedThemeOnBoot();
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
          setText('topMoreBtn', t('topMoreBtn'));
          setText('topMenuLangLabel', t('topMenuLangLabel'));
          setText('topMenuSkinLabel', t('topMenuSkinLabel'));
          const _skinSel = document.getElementById('topSkinSelect');
          if (_skinSel) {
      const _cur = (AppState.settings && AppState.settings.theme) || document.documentElement.getAttribute('data-theme') || 'mono';
      const _monoRaw = (typeof t === 'function') ? t('topSkinMono') : '';
      const _monoLabel = (_monoRaw && _monoRaw !== 'topSkinMono') ? _monoRaw : '纯黑白排版 (Mono)';
      _skinSel.innerHTML =
        '<option value="dark">' + this.escapeHtml(t('topSkinDark')) + '</option>' +
        '<option value="light">' + this.escapeHtml(t('topSkinLight')) + '</option>' +
        '<option value="mono">' + this.escapeHtml(_monoLabel) + '</option>';
      _skinSel.value = (_cur === 'light' || _cur === 'dark' || _cur === 'mono') ? _cur : 'mono';
    }
          setText('topMenuNetLabel', t('topMenuNetLabel'));
          if (typeof UI !== 'undefined' && UI.renderWorkModeUI) UI.renderWorkModeUI();
          setText('topCheckConnBtn', t('topCheckConnBtn'));
          setAttr('providerTaskPill', 'title', t('taskPillTitle'));
          const setTabText = function (id, val) {
            const el = document.getElementById(id);
            if (!el) return;
            const lbl = el.querySelector('.ws-tab-label');
            if (lbl) lbl.textContent = val;
            else el.textContent = val;
          };
          setText('openWorkspaceBtnLabel', t('workspaceBtn'));
          setAttr('orbButton', 'aria-label', t('orbAria'));
          setAttr('orbButton', 'title', t('orbTitle'));
          setText('stopArchiveBtnText', t('stopArchiveBtn'));
          setText('enterSilentTextLabel', t('modeSilentText'));
          setText('textSessionSendBtn', t('textSendBtn'));
          setText('stageUploadDocLabel', t('stageUploadDocLabel'));
          setText('pdfTextSelectionSendBtn', t('textSendBtn'));
          setText('pdfFsTextSendBtn', t('textSendBtn'));
          if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.syncFullscreenBubble) {
            WorkModePdfReader.syncFullscreenBubble();
          }

          setText('topMoreBtn', t('topMoreBtn'));
          setText('topMenuLangLabel', t('topMenuLangLabel'));
          setText('topMenuNetLabel', t('topMenuNetLabel'));
          setText('topOpenHelpBtn', t('topOpenHelpBtn'));
          setText('topCheckConnBtn', t('topCheckConnBtn'));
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
          setText('bmHintText', t('bmHint'));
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
          setAttr('taskResultWinExportPdfBtn', 'title', t('summaryExportPdfBtn'));
          setAttr('taskResultWinExportPdfBtn', 'aria-label', t('summaryExportPdfBtn'));
          setAttr('taskResultWinVaultBtn', 'title', t('taskBtnVault'));
          setAttr('taskResultWinVaultBtn', 'aria-label', t('taskBtnVault'));
          setAttr('taskResultWinRerunBtn', 'title', t('taskBtnRerun'));
          setAttr('taskResultWinRerunBtn', 'aria-label', t('taskBtnRerun'));
          setAttr('taskResultWinDelBtn', 'title', t('taskBtnDelete'));
          setAttr('taskResultWinDelBtn', 'aria-label', t('taskBtnDelete'));
          setAttr('closeTaskResultWinBtn', 'title', t('summaryCloseBtn'));
          setAttr('closeTaskResultWinBtn', 'aria-label', t('summaryCloseBtn'));
          const _winModalEl = document.getElementById('taskResultWindowModal');
          const _isWinFs = !!(_winModalEl && _winModalEl.classList.contains('is-fullscreen'));
          const _fsTipNow = _isWinFs ? t('pdfFullscreenExit') : t('pdfFullscreenEnter');
          setAttr('taskResultWinFullscreenBtn', 'title', _fsTipNow);
          setAttr('taskResultWinFullscreenBtn', 'aria-label', _fsTipNow);
          setText('imageLightboxCaption', t('imgLightboxCaption'));
          setText('imageLightboxDownloadBtn', t('imgLightboxDownload'));
          setText('closeImageLightboxBtn', t('summaryCloseBtn'));
          if (typeof this.renderBookmarksTab === 'function') this.renderBookmarksTab();
          if (typeof this.renderSkillsTab === 'function') this.renderSkillsTab();
          if (typeof this.renderServicesTab === 'function') this.renderServicesTab();
          setText('skillNewBtn', t('skillNewBtn'));
          setText('skillImportBtn', t('skillImportBtn'));
          setText('skillExportAllBtn', t('skillExportAllBtn'));
          setAttr('skillSearchInput', 'placeholder', t('skillSearchPlaceholder'));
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
          setTabText('wsTabSkills', t('tabSkills'));
          setTabText('wsTabBookmarks', t('tabBookmarks'));
          setTabText('wsTabServices', t('tabServices'));
          setTabText('wsTabVoice', t('tabVoice'));
          setTabText('wsTabModel', t('tabModel'));
          setTabText('wsTabLogs', t('tabLogs'));
          setText('wsDevReonboardBtn', t('devReonboardBtn'));
          setText('closeWorkspaceBtn', t('closeWsBtn'));

          setAttr('vaultSearchInput', 'placeholder', t('vaultSearchPlaceholder'));
          setText('vaultExportBtn', t('vaultExportBtn'));
          setText('vaultImportBtn', t('vaultImportBtn'));

          setText('wsPersonaCardTitle', t('personaCardTitle'));
          setText('wsPersonaLockedTag', t('personaLockedTag'));
          setText('wsPersonaRhythmLabel', t('personaRhythmLabel'));
          setText('wsVoiceLabel', t('voiceSelectLabel'));
          setText('wsRateLabel', t('rateSelectLabel'));
          setText('wsLangLabel', t('langSelectLabel'));
          setText('wsPreviewVoiceBtn', t('previewVoiceBtn'));

          setText('msSelectProviderTitle', t('selectProviderTitle'));
          setText('msFastBrainTitleText', t('fastBrainTitle'));
          setText('msFastBrainDesc', t('fastBrainDesc'));
          setText('msSlowBrainTitleText', t('slowBrainTitle'));
          setText('msSlowBrainDesc', t('slowBrainDesc'));
          setText('msApiKeyLabel', t('apiKeyLabel'));
          setAttr('msModelCustomInput', 'placeholder', t('fastModelPlaceholder'));
          setAttr('msTaskModelInput', 'placeholder', t('slowModelPlaceholder'));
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

          setText('summaryModalTitle', t('summaryModalTitle'));
          setText('summaryCloseBtn', t('summaryCloseBtn'));
          setText('summaryArchiveLabel', t('summaryArchiveLabel'));
          setText('summaryDiscardBtn', t('summaryDiscardBtn'));
          const _sumChk = document.getElementById('summaryArchiveCheckbox');
          setText('summaryConfirmBtn', (_sumChk && _sumChk.checked) ? t('summaryConfirmBtn') : t('summaryConfirmEndOnly'));

          setText('welcomeSubText', t('welcomeSub'));
          setText('welcomeStartBtn', t('welcomeStartBtn'));
          setText('obPrevBtn', t('obPrevBtn'));
          setText('obSkipBtn', t('obSkipBtn'));
          setText('confirmCancelBtn', t('confirmCancelBtn'));
          setText('confirmOkBtn', t('confirmOkBtn'));
          setText('taskDrawerTitle', t('taskDrawerTitle'));
          setText('closeTaskDrawerBtn', t('closeWsBtn'));
          setAttr('taskDrawerBackdrop', 'aria-label', t('taskDrawerTitle'));

          setText('topLockNowBtn', t('lockBtn'));
          setAttr('topLockNowBtn', 'title', t('lockBtnTitle'));
          const lockTitleEl = document.getElementById('lockScreenTitle');
          if (lockTitleEl) {
            lockTitleEl.innerHTML = '<span class="brand-name" style="font-size:inherit;letter-spacing:0.14em;">AYN</span> ' + this.escapeHtml(t('lockScreenLockedSuffix'));
          }
          setText('lockScreenSub', t('lockScreenSub'));
          setAttr('lockUnlockInput', 'placeholder', t('lockUnlockPlaceholder'));
          setText('lockUnlockBtn', t('lockUnlockBtn'));
          setText('wsVoiceLockedTag', t('voiceLockedTag'));
          setText('wsVoiceLockedNotice', t('voiceLockedNotice'));

          // 重绘动态区域
          syncAyuniFaviconAndSlots();
          this.renderStatusPills();
          this.renderStateUI();
          this.renderVaultTab();
          this.renderVoiceAndPersonaTab();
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
          const safeAlt = this.escapeHtml(alt || (kind === 'video' ? '视频' : (kind === 'audio' ? '音频' : '图片')));
          const isExternal = /^https?:\/\//i.test(url);
          const openLinkHtml = isExternal
            ? ('<a class="chat-media-open" href="' + safeUrl + '" target="_blank" rel="noopener noreferrer">原链接 ↗</a>')
            : '';

          if (kind === 'embed') {
            const embedUrl = String(item.embedUrl || '').trim();
            const platform = String(item.platform || 'Video').trim();
            if (!/^https?:\/\//i.test(embedUrl)) return '';
            const safeEmbedUrl = self.escapeHtml(embedUrl);
            const safePlatform = self.escapeHtml(platform);
            return (
              '<div class="chat-media-card" data-media-kind="embed" data-media-url="' + safeUrl + '" data-embed-src="' + safeEmbedUrl + '" data-embed-title="' + safeAlt + '">' +
                '<div class="chat-embed-poster" data-embed-activate="1" role="button" tabindex="0" title="点击加载播放器">' +
                  '<span class="chat-embed-platform">' + safePlatform + '</span>' +
                  '<span class="chat-embed-play-btn" aria-hidden="true">' +
                    '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"></polygon></svg>' +
                  '</span>' +
                  '<span class="chat-embed-title">' + safeAlt + '</span>' +
                  '<button type="button" class="persona-bubble-btn" data-embed-activate="1" style="padding:4px 12px;font-size:11.5px;color:var(--text-mint);border-color:var(--accent-border);background:var(--accent-soft);">▶ 播放视频</button>' +
                '</div>' +
                '<div class="chat-media-bar">' +
                  '<span class="chat-media-cap">▶ ' + safePlatform + ' · ' + safeAlt + '</span>' +
                  '<span style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0;">' +
                    '<button type="button" class="chat-media-open" data-embed-activate="1" style="font-size:11px;">播放</button>' +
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
                  '<span class="chat-media-cap">🎬 ' + safeAlt + '</span>' +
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
                  '<span class="chat-media-cap">🎵 ' + safeAlt + '</span>' +
                  openLinkHtml +
                '</div>' +
              '</div>'
            );
          }
          return (
            '<div class="chat-media-card" data-media-kind="image" data-media-url="' + safeUrl + '">' +
              '<img class="chat-media-img" src="' + safeUrl + '" alt="' + safeAlt + '" loading="lazy" data-bubble-preview-img="' + safeUrl + '" data-bubble-preview-alt="' + safeAlt + '" />' +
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
            if (seenUrls.has(cleanUrl)) return false;
            if (!self.isSafeMediaUrl(cleanUrl, kind)) return false;
            seenUrls.add(cleanUrl);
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
              /* click-to-zoom disabled */
            });
            img.addEventListener('error', function () {
              const card = img.closest('.chat-media-card');
              const url = (card && card.getAttribute('data-media-url')) || img.getAttribute('src') || '';
              if (card) {
                const safeUrl = self.escapeHtml(url);
                const link = /^https?:\/\//i.test(url)
                  ? ('<a class="chat-media-open" href="' + safeUrl + '" target="_blank" rel="noopener noreferrer">在新窗口打开 ↗</a>')
                  : '';
                card.innerHTML = '<div class="chat-media-fallback"><span>图片暂无法直接加载（可能受外链限制或已失效）</span>' + link + '</div>';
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
                  ? ('<a class="chat-media-open" href="' + safeUrl + '" target="_blank" rel="noopener noreferrer">打开视频链接 ↗</a>')
                  : '';
                card.innerHTML = '<div class="chat-media-fallback"><span>视频暂无法在气泡内直接播放</span>' + link + '</div>';
              }
            });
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
                bodyHtml = html.replace(/<a\s+/gi, '<a target="_blank" rel="noopener noreferrer" ');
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
          if (el) el.classList.remove('hidden');
        },

        hideLoading: function () {
          const el = document.getElementById('globalLoadingOverlay');
          if (el) el.classList.add('hidden');
        },

        toast: function (message, type) {
          const stack = document.getElementById('toastStack');
          if (!stack) return;
          while (stack.firstChild) {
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
            document.getElementById('confirmModal').classList.remove('hidden');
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
            const badge = isMaleHit ? ' [男声推荐]' : '';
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
        setPersonaCaption: function (text, ttlMs, opts) {
          const el = document.getElementById('personaBubble');
          if (!el) return;
          clearTimeout(this._captionTimer);
          clearTimeout(this._bubbleDissolveTimer);
          const clean = String(text || '').trim();
          if (!clean) {
            el.classList.remove('show');
            el.onclick = null;
            this._bubbleDissolveTimer = setTimeout(function () {
              if (!el.classList.contains('show')) {
                el.classList.remove('is-text-reply');
              }
            }, 580);
            return;
          }

          const hasInlineMedia = !!(this.extractBubbleMedia && this.extractBubbleMedia(clean).mediaItems.length);
          const isTextReply = !!((opts && opts.textReply) || hasInlineMedia);
          if (isTextReply) {
            el.classList.add('is-text-reply');
            el.style.maxWidth = '';
            el.style.whiteSpace = '';
            el.onclick = null;
            const closeTip = this.escapeHtml(t('pdfReplyBubbleClose'));
            el.innerHTML =
              '<div class="persona-bubble-head">' +
                '<span class="persona-bubble-title"><span class="dot dot-mint"></span><span>Ayn</span></span>' +
                '<span class="persona-bubble-actions">' +
                  '<button type="button" class="icon-action-btn" data-bubble-action="close" style="min-width:24px;height:24px;padding:0;" title="' + closeTip + '" aria-label="' + closeTip + '">' +
                    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
                  '</button>' +
                '</span>' +
              '</div>' +
              '<div class="persona-bubble-body md-content selectable"></div>';
            const bodyEl = el.querySelector('.persona-bubble-body');
            if (bodyEl) {
              bodyEl.innerHTML = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(clean) : clean;
              if (typeof UI !== 'undefined' && UI.bindBubbleMediaEvents) UI.bindBubbleMediaEvents(bodyEl);
              bodyEl.scrollTop = 0;
            }
            const closeBtn = el.querySelector('[data-bubble-action="close"]');
            if (closeBtn) {
              closeBtn.addEventListener('click', function (ev) {
                ev.stopPropagation();
                el.classList.remove('show');
                clearTimeout(UI._bubbleDissolveTimer);
                UI._bubbleDissolveTimer = setTimeout(function () {
                  if (!el.classList.contains('show')) {
                    el.classList.remove('is-text-reply');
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
            el.classList.add('show');
          requestAnimationFrame(function () {
            try {
              const hdr = document.querySelector('.top-bar, header');
              const safeTop = (hdr ? Math.round(hdr.getBoundingClientRect().bottom) : 60) + 12;
              const rect = el.getBoundingClientRect();
              if (rect.height > 0 && rect.top < safeTop) {
                const delta = safeTop - rect.top;
                const curTop = parseFloat(window.getComputedStyle(el).top);
                if (!Number.isNaN(curTop)) {
                  el.style.bottom = 'auto';
                  el.style.top = Math.round(curTop + delta) + 'px';
                }
              }
            } catch (_) {}
          });
            // 文字模式回复常驻显示，不设自动隐藏，确保长文能完整阅读完
            return;
          }

          el.classList.remove('is-text-reply');
          el.style.top = '';
          el.style.bottom = '';
          el.textContent = clean;
          el.style.maxWidth = clean.length > 36 ? 'min(320px, calc(50vw - 12px))' : '';
          el.style.whiteSpace = clean.length > 36 ? 'pre-line' : '';
          el.onclick = function () {
            el.classList.remove('show');
            if (AppState.turns && AppState.turns.length >= 2 && typeof UI !== 'undefined' && UI.openSessionSummaryModal) {
              UI.openSessionSummaryModal();
            }
          };
          el.classList.add('show');
          requestAnimationFrame(function () {
            try {
              const hdr = document.querySelector('.top-bar, header');
              const safeTop = (hdr ? Math.round(hdr.getBoundingClientRect().bottom) : 60) + 12;
              const rect = el.getBoundingClientRect();
              if (rect.height > 0 && rect.top < safeTop) {
                const delta = safeTop - rect.top;
                const curTop = parseFloat(window.getComputedStyle(el).top);
                if (!Number.isNaN(curTop)) {
                  el.style.bottom = 'auto';
                  el.style.top = Math.round(curTop + delta) + 'px';
                }
              }
            } catch (_) {}
          });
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
          const hasKey = !!(active.config.apiKey && active.config.apiKey.trim());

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

          document.getElementById('topPersonaTag').textContent = getPersonaMeta().label;
        },


        enterVoiceSessionMode: function () {
          if (!Store.hasActiveApiKey()) {
            this.toast(t('toastNeedKeyListen'), 'warn');
            this.openWorkspace('model');
            return false;
          }
          if (AppState.sessionInputMode === 'text') {
            this.toast('当前对话已锁定为文字静音模式，结束本次对话后可重新选择', 'warn');
            return false;
          }
          AppState.sessionInputMode = 'voice';
          AppState.textMode = false;
          if (typeof SoundFX !== 'undefined' && SoundFX.playEnterVoice) {
            SoundFX.playEnterVoice();
          }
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
            this.toast('当前对话已锁定为语音聊天模式，结束本次对话后可重新选择', 'warn');
            return false;
          }
          AppState.sessionInputMode = 'text';
          AppState.textMode = true;
          if (typeof SoundFX !== 'undefined' && SoundFX.playEnterVoice) {
            SoundFX.playEnterVoice();
          }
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
              ? '已进入阅读和工作（支持导入 PDF / TXT 解析），并已完全结束当前对话流程（静默阈值已统一为 10 分钟）'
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
              ? '已退出阅读和工作，并已完全结束当前对话流程'
              : t('workModeExitedToast');
            // toast suppressed for cleaner UX
            Logger.info('work', '已退出工作模式', { endConversationFlow: endFlow });
            const hasDialog = Array.isArray(AppState.turns) && AppState.turns.length >= 2;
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

        updateChatHistoryBadge: function () {
          const badge = document.getElementById('chatHistoryCountBadge');
          const btn = document.getElementById('openChatHistoryBtn');
          const count = Array.isArray(AppState.turns) ? AppState.turns.length : 0;
          if (badge) {
            if (count > 0) {
              badge.textContent = String(Math.max(1, Math.floor(count / 2) || count));
              badge.classList.remove('hidden');
            } else {
              badge.classList.add('hidden');
            }
          }
          if (btn) {
            btn.classList.toggle('has-unread', count > 0);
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
            stageUploadBtn.classList.toggle('hidden', !active);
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
          const dot = document.getElementById('stateDot');
          const label = document.getElementById('stateLabel');
          const masterBtn = document.getElementById('masterListenBtn');
          const masterIcon = document.getElementById('masterBtnIcon');
          const masterLabel = document.getElementById('masterBtnLabel');

          const hasKey = Store.hasActiveApiKey();
          const isTextLocked = hasKey && (AppState.sessionInputMode === 'text' || !!AppState.textMode);
          const isVoiceLocked = hasKey && AppState.sessionInputMode === 'voice';
          const listeningOn = hasKey && !isTextLocked && !!AppState.settings.alwaysListen;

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
          if (choicePair) {
            choicePair.classList.toggle('hidden', inLockedSession);
          }
          if (voiceWrap) {
            voiceWrap.classList.toggle('hidden', !isVoiceLocked);
          }
          if (textStack) {
            textStack.classList.toggle('hidden', !isTextLocked);
          }
          if (uploadBtnEl) {
            uploadBtnEl.style.position = '';
            uploadBtnEl.style.left = '';
            uploadBtnEl.style.top = '';
            uploadBtnEl.style.transform = '';
            if (isTextLocked && capsuleEl) {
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
          const isBotReplyingInText = isTextLocked && (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking');
          const tInp = document.getElementById('textSessionInput');
          const tSend = document.getElementById('textSessionSendBtn');
          const pInp = document.getElementById('pdfTextSelectionInput');
          const pSend = document.getElementById('pdfTextSelectionSendBtn');
          if (tInp) {
            tInp.disabled = !!isBotReplyingInText;
            tInp.placeholder = isBotReplyingInText ? t('textInputBusyPlaceholder') : t('textInputPlaceholder');
          }
          if (tSend) tSend.disabled = !!isBotReplyingInText;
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
if (!hasKey) {
            if (orb) orb.setMuted(true); if (pdfReaderOrb) pdfReaderOrb.setMuted(true);
            masterBtn.classList.remove('is-active', 'is-paused');
            masterBtn.classList.add('is-locked');
            masterBtn.setAttribute('aria-pressed', 'false');
            masterIcon.innerHTML =
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
              '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>' +
              '</svg>';
            masterLabel.textContent = t('masterNeedKey');
            dot.className = 'dot dot-amber';
            label.textContent = t('stateNoKey');
            this.setSubHint(t('hintNoKey'));
            return;
          }

          masterBtn.classList.remove('is-locked');
          masterBtn.classList.toggle('is-active', listeningOn);
          masterBtn.classList.toggle('is-paused', !listeningOn);
          masterBtn.setAttribute('aria-pressed', String(listeningOn));

          if (AppState.workMode) {
            masterIcon.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>';
            masterLabel.textContent = t('workModeBtn');
          } else if (listeningOn) {
            masterIcon.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M15 5v14M9 5v14"/></svg>';
            masterLabel.textContent = t('masterPause');
          } else {
            masterIcon.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';
            masterLabel.textContent = t('masterStart');
          }

          if (isTextLocked) {
            const silentLabel = AppState.workMode ? t('stateTextSilentWork') : t('stateTextSilent');
            const silentHint = AppState.workMode ? t('hintTextSilentWork') : t('hintTextSilent');
            dot.className = AppState.workMode ? 'dot dot-sky' : 'dot dot-mint';
            label.textContent = AppState.convState === 'thinking' ? t('stateThinking') : silentLabel;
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
          if (upBtn) upBtn.classList.toggle('hidden', !AppState.workMode);
        },

        updateIdleArchivePrompt: function () {
          if (typeof StageTaskSlot !== 'undefined') StageTaskSlot.sync(Date.now());
          const wrap = document.getElementById('stopArchiveWrap');
          const roundsEl = document.getElementById('stopArchiveRounds');
          const countdownEl = document.getElementById('autoArchiveCountdown');
          if (!wrap) return;

          const hasTurns = AppState.turns.length >= 2;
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
        openWelcome: function () {
          const ws = document.getElementById('welcomeScreen');
          if (ws) ws.classList.remove('hidden');
          document.getElementById('onboardingModal').classList.add('hidden');
          if (welcomeOrb) {
            welcomeOrb.resize();
            welcomeOrb.start();
          }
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
          if (typeof LockScreen !== 'undefined' && !LockScreen.hasPasswordConfigured()) {
            AppState.onboardingStep = 3;
            this.renderOnboardingStep();
            return;
          }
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
          const step = AppState.onboardingStep;
          const body = document.getElementById('onboardBody');
          const pageEl = document.getElementById('obPageIndicator');
          const prevBtn = document.getElementById('obPrevBtn');
          const skipBtn = document.getElementById('obSkipBtn');
          const nextBtn = document.getElementById('obNextBtn');

          AppState.settings = Store.saveSettings({ persona: 'friendly_concise', personaLocked: true });
          const totalSteps = 4;
          pageEl.textContent = (step + 1) + ' / ' + totalSteps;
          prevBtn.textContent = t('obPrevBtn');
          skipBtn.textContent = t('obSkipBtn');
          prevBtn.classList.toggle('hidden', step === 0);
          // API Key 步（第 3 步）可稍后设置，锁屏密码步（第 4 步）强制必设、不显示跳过
          skipBtn.classList.toggle('hidden', step !== 2);
          nextBtn.textContent = step === (totalSteps - 1) ? t('obFinishBtn') : t('obNextBtn');

          if (step === 0) {
            const rateDisplay = Number(AppState.settings.rate).toFixed(2).replace(/\.00$/, '.0') + 'x';
            const sampleText = t('previewText');
            body.innerHTML =
              '<div>' +
              '<h2 class="onboard-title">' + this.escapeHtml(t('obStep2Title')) + '</h2>' +
              '<p class="onboard-desc">' + this.escapeHtml(t('obStep2Desc')) + '</p>' +
              '</div>' +
              '<div style="display:flex;flex-direction:column;gap:12px;">' +

              '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-secondary);">' +
              '<label for="obRateSlider">' + this.escapeHtml(t('obRateLabel')) + '</label>' +
              '<span id="obRateVal" style="color:var(--text-mint);">' + rateDisplay + '</span>' +
              '</div>' +
              '<input id="obRateSlider" type="range" min="0.7" max="1.4" step="0.05" value="' + AppState.settings.rate + '" style="accent-color:var(--accent);" />' +
              '</div>' +
              '<button id="obPreviewBtn" type="button" class="btn-ghost" style="align-self:flex-start;">' + this.escapeHtml(t('obPreviewBtn', { text: sampleText })) + '</button>' +
              '</div>' +
              '<div class="lock-notice">' + this.escapeHtml(t('obStep2LockNotice')) + '</div>';


            const slider = document.getElementById('obRateSlider');
            slider.addEventListener('input', function () {
              const r = parseFloat(slider.value) || 1;
              document.getElementById('obRateVal').textContent = r.toFixed(2).replace(/\.00$/, '.0') + 'x';
              AppState.settings = Store.saveSettings({ rate: r });
            });
            document.getElementById('obPreviewBtn').addEventListener('click', function () {
              tts.cancel();
              tts.speakSentence(t('previewText'), {
                voiceName: AppState.settings.voiceName,
                rate: AppState.settings.rate,
                lang: AppState.settings.language
              });
            });
            return;
          }

          if (step === 1) {
            body.innerHTML =
              '<div>' +
              '<h2 class="onboard-title">' + this.escapeHtml(t('obStep3Title')) + '</h2>' +
              '<p class="onboard-desc">' + this.escapeHtml(t('obStep3Desc')) + '</p>' +
              '</div>' +
              '<div class="glass-soft" style="border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:12px;">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
              '<span style="font-size:12.5px;color:var(--text-primary);">' + this.escapeHtml(t('obMicRealtimeLabel')) + '</span>' +
              '<button id="obMicAuthBtn" type="button" class="btn-primary" style="padding:7px 14px;font-size:12px;">' + this.escapeHtml(t('obMicAuthBtn')) + '</button>' +
              '</div>' +
              '<div class="meter-track"><div id="obMicMeterFill" class="meter-fill"></div></div>' +
              '</div>' +
              '<div id="obHeardBox" class="glass-soft" style="border-radius:14px;padding:13px 14px;font-size:12.5px;color:var(--text-primary);min-height:54px;display:flex;align-items:center;">' +
              this.escapeHtml(stt.supported ? t('obMicIdleHint') : t('obMicNoStt')) +
              '</div>';

            document.getElementById('obMicAuthBtn').addEventListener('click', async function () {
              const ok = await meter.start();
              if (ok) {
                if (stt.supported) {
                  stt.configure({ lang: AppState.settings.language, patienceMs: 250 });
                  stt.start();
                }
                self.toast(t('toastMicReady'), 'success');
              } else {
                self.toast(t('toastMicDenied'), 'warn');
              }
            });
            return;
          }

          if (step === 2) {
          stt.stop();
          meter.stop();
          const pId = AppState.onboardingProviderId || 'gemini';
          const pInfo = getLocalizedProviderInfo(pId);
          const meta = pInfo.meta;
          const cfg = AppState.providers[pId] || { apiKey: '', model: meta.defaultModel, baseUrl: '' };

          const providerBtns = Object.values(PROVIDERS_META).map(function (m) {
            return '<button type="button" class="ms-provider-btn ' + (m.id === pId ? 'is-active' : '') + '" data-ob-provider="' + m.id + '"><span class="provider-logo-icon">' + getProviderLogoSvg(m.id, 15) + '</span><span>' + m.shortName + '</span></button>';
          }).join('');

          const presetBtns = pInfo.presets.map(function (pr) {
            return (
              '<button type="button" class="preset-chip ' + (cfg.model === pr.id ? 'is-active' : '') + '" data-ob-preset="' + self.escapeHtml(pr.id) + '">' +
              '<span>' + self.escapeHtml(pr.id) + '</span>' +
              '<span class="preset-tag">' + self.escapeHtml(pr.tag) + '</span>' +
              '</button>'
            );
          }).join('');

          body.innerHTML =
            '<div>' +
            '<h2 class="onboard-title">' + this.escapeHtml(t('obStep4Title')) + '</h2>' +
            '<p class="onboard-desc">' + this.escapeHtml(t('obStep4Desc')) + '</p>' +
            '</div>' +
            '<div class="provider-tabs" id="obProviderTabs">' + providerBtns + '</div>' +
            '<div style="display:flex;flex-direction:column;gap:10px;">' +
            '<div>' +
            '<label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:5px;">' + this.escapeHtml(t('obKeyLabel', { name: meta.shortName })) + '</label>' +
            '<input id="obKeyInput" type="text" class="field-input masked-pwd-input" value="' + this.escapeHtml(cfg.apiKey) + '" placeholder="' + this.escapeHtml(meta.keyPlaceholder) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" />' +
            '</div>' +
            '<div>' +
            '<div style="font-size:12px;color:var(--text-secondary);margin-bottom:6px;">' + this.escapeHtml(t('obModelHint')) + '</div>' +
            '<div class="preset-chip-wrap" id="obPresetChips" style="margin-bottom:8px;">' + presetBtns + '</div>' +
            '<input id="obModelInput" type="text" class="field-input" value="' + this.escapeHtml(cfg.model || meta.defaultModel) + '" placeholder="' + this.escapeHtml(t('obModelPlaceholder')) + '" spellcheck="false" />' +
            '<div style="font-size:11.5px;color:var(--text-muted);margin-top:6px;">' + this.escapeHtml(t('obSlowBrainAutoHint')).replace('{model}', '<span style="color:var(--text-sky);">' + this.escapeHtml(cfg.taskModel || meta.defaultTaskModel || meta.defaultModel) + '</span>') + '</div>' +
            '</div>' +
            '<div>' +
            '<label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:5px;">' + this.escapeHtml(t('obBaseUrlLabel')) + '</label>' +
            '<input id="obBaseUrlInput" type="text" class="field-input" value="' + this.escapeHtml(cfg.baseUrl || '') + '" placeholder="' + this.escapeHtml(meta.defaultBaseUrl) + '" spellcheck="false" />' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-top:2px;">' +
            '<button id="obTestConnBtn" type="button" class="btn-ghost">' + this.escapeHtml(t('obTestConnBtn')) + '</button>' +
            '<span id="obTestConnMsg" style="font-size:12px;color:var(--text-secondary);"></span>' +
            '</div>' +
            '</div>';

          body.querySelectorAll('[data-ob-provider]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              AppState.onboardingProviderId = btn.dataset.obProvider;
              self.renderOnboardingStep();
            });
          });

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
            const keyVal = document.getElementById('obKeyInput').value.trim();
            const modelVal = document.getElementById('obModelInput').value.trim() || meta.defaultModel;
            const urlVal = document.getElementById('obBaseUrlInput').value.trim();
            const msgEl = document.getElementById('obTestConnMsg');
            if (!keyVal) {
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
          return;
          }

          if (step === 3) {
            body.innerHTML =
              '<div>' +
              '<h2 class="onboard-title">' + this.escapeHtml(t('obStep5Title')) + '</h2>' +
              '<p class="onboard-desc">' + this.escapeHtml(t('obStep5Desc')) + '</p>' +
              '</div>' +
              '<div style="display:flex;flex-direction:column;gap:10px;">' +
              '<div>' +
              '<label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:5px;">' + this.escapeHtml(t('obStep5PwdLabel', { n: LockScreen.MIN_LEN })) + '</label>' +
              '<input id="obLockPwdInput" type="text" class="field-input masked-pwd-input" value="' + this.escapeHtml(LockScreen.draftPwd) + '" placeholder="' + this.escapeHtml(t('obStep5PwdPlaceholder')) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" />' +
              '</div>' +
              '<div>' +
              '<label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:5px;">' + this.escapeHtml(t('obStep5ConfirmLabel')) + '</label>' +
              '<input id="obLockPwdConfirmInput" type="text" class="field-input masked-pwd-input" value="' + this.escapeHtml(LockScreen.draftConfirm) + '" placeholder="' + this.escapeHtml(t('obStep5ConfirmPlaceholder')) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" />' +
              '</div>' +
              '<div id="obLockPwdErr" style="font-size:12px;color:var(--text-rose);min-height:16px;"></div>' +
              '</div>' +
              '<div class="lock-notice">' + this.escapeHtml(t('obStep5Notice')) + '</div>';

            const pInp = document.getElementById('obLockPwdInput');
            const cInp = document.getElementById('obLockPwdConfirmInput');
            if (pInp) pInp.addEventListener('input', function () { LockScreen.draftPwd = pInp.value; });
            if (cInp) cInp.addEventListener('input', function () { LockScreen.draftConfirm = cInp.value; });
          }
        },

        /* ---------- 工作台控制 ---------- */
        openWorkspace: function (tabName) {
          let tab = tabName || 'vault';
          if (tab === 'logs' && !DEBUG_MODE) tab = 'vault';
          AppState.activeWorkspaceTab = tab;
          if (this.syncComplianceFooterHeight) this.syncComplianceFooterHeight();
          document.getElementById('workspaceModal').classList.remove('hidden');
          this.switchWorkspaceTab(tab);
        },

        closeWorkspace: function () {
          document.getElementById('workspaceModal').classList.add('hidden');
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
            vault: { title: '记忆资料库', sub: '本地存储的对话摘要、待办与归档报告' },
            schedule: { title: '日常与生活', sub: '日程提醒与自动化定时任务总览' },
            skills: { title: '系统技能配置', sub: '内置能力与执行规范设置' },
            bookmarks: { title: '智能书签', sub: '常用参考资料与多行笔记收藏' },
            services: { title: '扩展服务', sub: '实时数据与工具能力开关' },
            voice: { title: '个性与用户档案', sub: '交互风格、语音参数与本地记忆画像' },
            model: { title: '模型与密钥', sub: 'BYOK 多模型提供商与双脑配置' },
            logs: { title: '运行日志', sub: '本地调试与状态追踪' }
          };
          const info = map[tab] || map.vault;
          metaBox.innerHTML =
            '<span class="ws-header-divider">/</span>' +
            '<span class="ws-header-section-title">' + this.escapeHtml(info.title) + '</span>' +
            '<span class="ws-header-section-sub">' + this.escapeHtml(info.sub) + '</span>';
        },

        switchWorkspaceTab: function (tabName) {
          const tab = (tabName === 'logs' && !DEBUG_MODE) ? 'vault' : tabName;
          AppState.activeWorkspaceTab = tab;
          this.syncWorkspaceHeaderMeta(tab);
          document.querySelectorAll('.ws-tab').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.dataset.tab === tab);
          });
          ['vault', 'schedule', 'skills', 'bookmarks', 'services', 'voice', 'model', 'logs'].forEach(function (id) {
            const sec = document.getElementById('tab-' + id);
            if (sec) {
              sec.classList.toggle('hidden', id !== tab);
              if (id === tab) sec.scrollTop = 0;
            }
          });
          if (tab === 'vault') this.renderVaultTab();
          if (tab === 'schedule' && typeof this.renderScheduleTab === 'function') this.renderScheduleTab();
          if (tab === 'skills') this.renderSkillsTab();
          if (tab === 'bookmarks') this.renderBookmarksTab();
          if (tab === 'services') this.renderServicesTab();
          if (tab === 'voice') { this.renderVoiceAndPersonaTab(); this.renderProfileCard(); }
          if (tab === 'model') this.renderModelTab();
          if (tab === 'logs' && DEBUG_MODE) this.renderLogs();
        },

        selectedSkillId: '',
        creatingNewSkill: false,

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
            listEl.innerHTML = '<div class="glass-soft" style="border-radius:14px;padding:18px;text-align:center;font-size:12.5px;color:var(--text-secondary);">' + this.escapeHtml(t('bmEmpty')) + '</div>';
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
                    '<span class="skill-id-pill">' + self.escapeHtml(b.tag || '默认') + '</span>' +
                    '<span class="persona-badge">' + self.escapeHtml(t('bmEnabledBadge')) + '</span>' +
                  '</div>' +
                  '<div style="display:flex;align-items:center;gap:8px;">' +
                    '<button type="button" class="btn-ghost btn-danger-outline bm-del-btn" data-bm-id="' + self.escapeHtml(b.id) + '">' + self.escapeHtml(t('bmDeleteBtn')) + '</button>' +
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
                self.toast('请先输入至少一个网页链接', 'warn');
                return;
              }
              batchBtn.disabled = true;
              const prevTxt = batchBtn.textContent;
              batchBtn.textContent = '整理导入中…';
              try {
                const count = await self.importBookmarksFromText(raw);
                if (count > 0) {
                  if (box) box.value = '';
                  self.renderBookmarksTab();
                  self.toast('已成功导入 ' + count + ' 条书签并自动整理标签', 'success');
                } else {
                  self.toast('未识别到有效网页链接（需包含 http:// 或 https://）', 'warn');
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
          if (/github|gitlab|stackoverflow|npm|pypi|docs\.|developer|api|sdk|rust|python|javascript|typescript|linux/.test(blob)) return '技术开发';
          if (/openai|anthropic|deepseek|huggingface|arxiv|llm|agent|ai|model|machine learning|人工智能|大模型/.test(blob)) return 'AI 前沿';
          if (/figma|dribbble|behance|apple\.com\/design|awwwards|ui|ux|design|设计|视觉/.test(blob)) return '设计灵感';
          if (/bloomberg|reuters|wsj|ft\.com|finance|market|stock|crypto|经济|财经|投资/.test(blob)) return '财经资讯';
          if (/youtube|bilibili|vimeo|podcast|spotify|netflix|视频|播客/.test(blob)) return '影音媒体';
          if (/news|bbc|cnn|nytimes|techcrunch|theverge|36kr|sspai|hacker news|新闻|资讯|博客/.test(blob)) return '资讯阅读';
          return '综合精选';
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

                renderSkillsTab: function () {
          const self = this;
          const _newSkillBtn = document.getElementById('skillNewBtn');
          if (_newSkillBtn) _newSkillBtn.classList.add('hidden');
          const _impSkillBtn = document.getElementById('skillImportBtn');
          if (_impSkillBtn) _impSkillBtn.classList.add('hidden');
          self.creatingNewSkill = false;
          const listEl = document.getElementById('skillList');
          const searchEl = document.getElementById('skillSearchInput');
          if (!listEl || typeof SkillStore === 'undefined') return;

          const q = String(searchEl ? searchEl.value : '').trim().toLowerCase();
          const all = SkillStore.getAll();
          const enabledCount = all.filter(function (s) { return s.enabled !== false; }).length;
          const isEnabledFull = enabledCount >= SkillStore.MAX_ENABLED_SKILLS;
          const countEl = document.getElementById('skillCountBadge');
          if (countEl) {
            countEl.textContent = t('skillCountText', { n: enabledCount, max: SkillStore.MAX_ENABLED_SKILLS });
            countEl.title = t('skillCountTitle', { max: SkillStore.MAX_ENABLED_SKILLS });
            countEl.classList.toggle('is-full', isEnabledFull);
          }
          const filtered = all.filter(function (s) {
            if (!q) return true;
            return (
              s.name.toLowerCase().indexOf(q) >= 0 ||
              s.id.toLowerCase().indexOf(q) >= 0 ||
              s.description.toLowerCase().indexOf(q) >= 0
            );
          });

          if (!this.creatingNewSkill) {
            if (!this.selectedSkillId || !all.some(function (s) { return s.id === self.selectedSkillId; })) {
              this.selectedSkillId = filtered[0] ? filtered[0].id : (all[0] ? all[0].id : '');
            }
          }

          if (!filtered.length) {
            listEl.innerHTML = '<div style="font-size:12.5px;color:var(--text-secondary);padding:12px;">' + self.escapeHtml(t('skillEmptyList')) + '</div>';
          } else {
            listEl.innerHTML = filtered.map(function (s) {
              const isSel = !self.creatingNewSkill && s.id === self.selectedSkillId;
              return (
                '<div class="vault-item ' + (isSel ? 'is-selected' : '') + '" data-skill-select="' + self.escapeHtml(s.id) + '" style="cursor:pointer;">' +
                '<div class="skill-item-row">' +
                '<div style="min-width:0;display:flex;flex-direction:column;gap:4px;">' +
                '<div style="font-size:13px;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + self.escapeHtml(s.name) + '</div>' +
                '<div><span class="skill-id-pill">/' + self.escapeHtml(s.id) + '</span></div>' +
                '</div>' +
                '<label class="toggle-switch" data-skill-toggle-wrap="1" title="' + self.escapeHtml(t('srvToggleTitle')) + '">' +
                '<input type="checkbox" data-skill-toggle="' + self.escapeHtml(s.id) + '" ' + (s.enabled !== false ? 'checked' : '') + ' />' +
                '<span class="toggle-track"></span>' +
                '</label>' +
                '</div>' +
                '<div style="font-size:11.5px;color:var(--text-secondary);line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">' +
                self.escapeHtml(s.description || t('skillNoDesc')) +
                '</div>' +
                '</div>'
              );
            }).join('');

            listEl.querySelectorAll('[data-skill-select]').forEach(function (card) {
              card.addEventListener('click', function (ev) {
                if (ev.target && ev.target.closest && ev.target.closest('[data-skill-toggle-wrap]')) return;
                self.creatingNewSkill = false;
                self.selectedSkillId = card.dataset.skillSelect;
                self.renderSkillsTab();
              });
            });

            listEl.querySelectorAll('[data-skill-toggle]').forEach(function (chk) {
              chk.addEventListener('change', function (ev) {
                ev.stopPropagation();
                const res = SkillStore.toggle(chk.dataset.skillToggle, chk.checked);
                if (!res || !res.ok) {
                  chk.checked = false;
                  UI.toast(t('skillLimitWarn', { max: SkillStore.MAX_ENABLED_SKILLS }), 'warn');
                  return;
                }
                self.renderSkillsTab();
                UI.toast(chk.checked ? t('skillEnabledToast') : t('skillDisabledToast'), 'success');
              });
            });
          }

          this.renderSkillEditor();
        },

        renderSkillEditor: function () {
          const self = this;
          const editorEl = document.getElementById('skillEditor');
          if (!editorEl || typeof SkillStore === 'undefined') return;

          const current = this.creatingNewSkill
            ? { id: '', name: '', description: '', instructions: '# 技能名称 SOP\n1. 第一步…\n2. 输出格式…', enabled: true }
            : SkillStore.getById(this.selectedSkillId);

          if (!current) {
            editorEl.innerHTML = '<div style="margin:auto;text-align:center;color:var(--text-secondary);font-size:13px;">' + self.escapeHtml(t('skillEditorEmpty')) + '</div>';
            return;
          }

          editorEl.innerHTML =
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '<span style="font-size:14.5px;font-weight:700;color:var(--text-primary);">' + self.escapeHtml(current.name) + '</span>' +
            '<span class="skill-id-pill">系统内置技能</span>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" id="skillExportMdBtn" class="btn-ghost" style="padding:5px 11px;font-size:12px;">' + self.escapeHtml(t('skillExportMdBtn')) + '</button>' +
            '<button type="button" id="skillSaveBtn" class="btn-primary" style="padding:6px 15px;font-size:12.5px;">保存配置</button>' +
            '</div>' +
            '</div>' +
            '<div class="dual-field-row">' +
            '<div style="display:flex;flex-direction:column;gap:5px;">' +
            '<label for="skillNameInput" style="font-size:11.5px;color:var(--text-secondary);">' + self.escapeHtml(t('skillNameLabel')) + '</label>' +
            '<input id="skillNameInput" type="text" class="field-input" placeholder="' + self.escapeHtml(t('skillNamePlaceholder')) + '" value="' + self.escapeHtml(current.name) + '" />' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:5px;">' +
            '<label for="skillIdInput" style="font-size:11.5px;color:var(--text-secondary);">' + self.escapeHtml(t('skillIdLabel')) + '</label>' +
            '<input id="skillIdInput" type="text" class="field-input" readonly value="' + self.escapeHtml(current.id) + '" spellcheck="false" />' +
            '</div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:5px;">' +
            '<label for="skillDescInput" style="font-size:11.5px;color:var(--text-secondary);">' + self.escapeHtml(t('skillDescLabel')) + '</label>' +
            '<input id="skillDescInput" type="text" class="field-input" placeholder="' + self.escapeHtml(t('skillDescPlaceholder')) + '" value="' + self.escapeHtml(current.description) + '" />' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:5px;flex:1 1 auto;min-height:130px;overflow:hidden;">' +
            '<label for="skillInstrInput" style="font-size:11.5px;color:var(--text-secondary);flex-shrink:0;">' + self.escapeHtml(t('skillInstrLabel')) + '</label>' +
            '<textarea id="skillInstrInput" class="skill-editor-textarea">' + self.escapeHtml(current.instructions) + '</textarea>' +
            '</div>' +
            '<div style="font-size:11.5px;color:var(--text-muted);flex-shrink:0;line-height:1.5;padding-top:2px;">' + self.escapeHtml(t('skillTipText', { id: current.id || 'skill-id' })) + '</div>';

          const saveBtn = document.getElementById('skillSaveBtn');
          if (saveBtn) {
            saveBtn.addEventListener('click', function () {
              const nameVal = (document.getElementById('skillNameInput').value || '').trim();
              const idVal = (document.getElementById('skillIdInput').value || '').trim();
              const descVal = (document.getElementById('skillDescInput').value || '').trim();
              const instrVal = (document.getElementById('skillInstrInput').value || '').trim();
              if (!nameVal) {
                UI.toast(t('skillNeedNameWarn'), 'warn');
                return;
              }
              if (!instrVal) {
                UI.toast(t('skillNeedInstrWarn'), 'warn');
                return;
              }
              const wantEnabled = current.enabled !== false;
              const saved = SkillStore.upsert({
                id: idVal || nameVal,
                name: nameVal,
                description: descVal || nameVal,
                instructions: instrVal,
                enabled: wantEnabled
              }, isNew ? '' : current.id);
              if (saved) {
                self.creatingNewSkill = false;
                self.selectedSkillId = saved.id;
                self.renderSkillsTab();
                if (wantEnabled && saved.enabled === false) {
                  UI.toast(t('skillSavedLimitWarn', { name: saved.name, max: SkillStore.MAX_ENABLED_SKILLS }), 'warn');
                } else {
                  UI.toast(t('skillSavedToast', { name: saved.name }), 'success');
                }
              }
            });
          }

          const exportMdBtn = document.getElementById('skillExportMdBtn');
          if (exportMdBtn) {
            exportMdBtn.addEventListener('click', function () {
              const md = SkillStore.toMarkdown(current);
              const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = (current.id || 'skill') + '.md';
              a.click();
              setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (_) {} }, 1500);
              UI.toast(t('skillExportedToast', { file: a.download }), 'success');
            });
          }

          const delBtn = document.getElementById('skillDeleteBtn');
          if (delBtn) {
            delBtn.addEventListener('click', async function () {
              const ok = await self.confirm(t('skillDeleteTitle'), t('skillDeleteMsg', { name: current.name }));
              if (!ok) return;
              SkillStore.remove(current.id);
              self.selectedSkillId = '';
              self.renderSkillsTab();
              UI.toast(t('skillDeletedToast'), 'success');
            });
          }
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
              '<span style="font-weight:600;color:' + (tr.role === 'user' ? 'var(--accent)' : 'var(--sky)') + ';">' + self.escapeHtml(tr.role === 'user' ? t('roleMe') : t('roleAyn')) + '：</span>' +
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
            '<button type="button" id="vaultDeleteCardBtn" class="btn-ghost btn-danger-outline">' + this.escapeHtml(t('vaultDeleteBtn')) + '</button>' +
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

          this.renderStateUI();
        },

        /* ---------- Tab 3: 模型与密钥 ---------- */
        renderModelTab: function () {
          const self = this;
          const activeId = AppState.settings.activeProvider || 'gemini';
          const tabsEl = document.getElementById('msProviderTabs');
          tabsEl.innerHTML = Object.values(PROVIDERS_META).map(function (m) {
            const hasK = !!((AppState.providers[m.id] && AppState.providers[m.id].apiKey) || '').trim();
            return (
              '<button type="button" class="ms-provider-btn ' + (m.id === activeId ? 'is-active' : '') + '" data-provider-id="' + m.id + '">' +
              '<span class="dot ' + (hasK ? 'dot-mint' : 'dot-muted') + '" style="width:6px;height:6px;"></span>' +
              '<span class="provider-logo-icon">' + getProviderLogoSvg(m.id, 15) + '</span>' +
              '<span>' + m.shortName + '</span>' +
              '</button>'
            );
          }).join('');

          tabsEl.querySelectorAll('[data-provider-id]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const nextId = btn.dataset.providerId;
              AppState.settings = Store.saveSettings({ activeProvider: nextId });
              const nextHasKey = Store.hasActiveApiKey();
              AppState.providerStatus = nextHasKey ? 'unknown' : 'unconfigured';
              AppState.providerError = '';
              document.getElementById('msSaveMsg').textContent = '';
              Conversation.enforceApiKeyGate();
              self.renderModelTab();
              self.renderStatusPills();
            });
          });

          const pInfo = getLocalizedProviderInfo(activeId);
          const meta = pInfo.meta;
          const cfg = AppState.providers[activeId] || { apiKey: '', model: meta.defaultModel, taskModel: meta.defaultTaskModel || meta.defaultModel, baseUrl: '' };

          const pTitleEl = document.getElementById('msProviderTitle');
          pTitleEl.style.display = 'inline-flex';
          pTitleEl.style.alignItems = 'center';
          pTitleEl.style.gap = '8px';
          pTitleEl.innerHTML = '<span class="provider-logo-icon">' + getProviderLogoSvg(activeId, 18) + '</span><span>' + this.escapeHtml(activeId === 'qwen' ? t('qwenName') : meta.name) + '</span>';
          document.getElementById('msProviderDesc').textContent = pInfo.desc;

          const chip = document.getElementById('msProviderStatusChip');
          const hasKey = !!(cfg.apiKey && cfg.apiKey.trim());
          if (!hasKey) {
            chip.innerHTML = '<span class="dot dot-amber"></span><span>' + this.escapeHtml(t('statusChipUnconfigured')) + '</span>';
          } else if (AppState.providerStatus === 'ok') {
            chip.innerHTML = '<span class="dot dot-mint"></span><span>' + this.escapeHtml(t('statusChipOk')) + '</span>';
          } else if (AppState.providerStatus === 'error') {
            chip.innerHTML = '<span class="dot dot-rose"></span><span>' + this.escapeHtml(t('statusChipError')) + '</span>';
          } else {
            chip.innerHTML = '<span class="dot dot-mint"></span><span>' + this.escapeHtml(t('statusChipSaved')) + '</span>';
          }

          const keyInput = document.getElementById('msApiKeyInput');
          keyInput.value = cfg.apiKey || '';
          keyInput.placeholder = meta.keyPlaceholder;

          const modelInput = document.getElementById('msModelCustomInput');
          modelInput.value = cfg.model || meta.defaultModel;

          const taskModelInput = document.getElementById('msTaskModelInput');
          taskModelInput.value = cfg.taskModel || meta.defaultTaskModel || meta.defaultModel;

          const urlInput = document.getElementById('msBaseUrlInput');
          urlInput.value = cfg.baseUrl || '';
          urlInput.placeholder = meta.defaultBaseUrl;

          const fastList = meta.fastPresets || meta.presets;
          const chipsEl = document.getElementById('msPresetChips');
          chipsEl.innerHTML = fastList.map(function (id, idx) {
            const tag = idx === 0 ? t('fastRecommendTag') : '';
            return (
              '<button type="button" class="preset-chip ' + (modelInput.value.trim() === id ? 'is-active' : '') + '" data-ms-preset="' + self.escapeHtml(id) + '">' +
              '<span>' + self.escapeHtml(id) + '</span>' +
              (tag ? '<span class="preset-tag">' + self.escapeHtml(tag) + '</span>' : '') +
              '</button>'
            );
          }).join('');

          chipsEl.querySelectorAll('[data-ms-preset]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              modelInput.value = btn.dataset.msPreset;
              chipsEl.querySelectorAll('[data-ms-preset]').forEach(function (b) {
                b.classList.toggle('is-active', b === btn);
              });
            });
          });

          modelInput.oninput = function () {
            const val = modelInput.value.trim();
            chipsEl.querySelectorAll('[data-ms-preset]').forEach(function (b) {
              b.classList.toggle('is-active', b.dataset.msPreset === val);
            });
          };

          const slowList = meta.slowPresets || meta.presets;
          const taskChipsEl = document.getElementById('msTaskPresetChips');
          taskChipsEl.innerHTML = slowList.map(function (id, idx) {
            const tag = idx === 0 ? t('slowRecommendTag') : '';
            return (
              '<button type="button" class="preset-chip ' + (taskModelInput.value.trim() === id ? 'is-active-sky' : '') + '" data-ms-task-preset="' + self.escapeHtml(id) + '">' +
              '<span>' + self.escapeHtml(id) + '</span>' +
              (tag ? '<span class="preset-tag">' + self.escapeHtml(tag) + '</span>' : '') +
              '</button>'
            );
          }).join('');

          taskChipsEl.querySelectorAll('[data-ms-task-preset]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              taskModelInput.value = btn.dataset.msTaskPreset;
              taskChipsEl.querySelectorAll('[data-ms-task-preset]').forEach(function (b) {
                b.classList.toggle('is-active-sky', b === btn);
              });
            });
          });

          taskModelInput.oninput = function () {
            const val = taskModelInput.value.trim();
            taskChipsEl.querySelectorAll('[data-ms-task-preset]').forEach(function (b) {
              b.classList.toggle('is-active-sky', b.dataset.msTaskPreset === val);
            });
          };
        },

        verifyActiveProvider: async function (overrideCfg) {
          const active = Store.getActiveProviderConfig();
          const testCfg = overrideCfg ? Object.assign({}, active.config, overrideCfg) : active.config;
          AppState.providerStatus = 'checking';
          this.renderStatusPills();
          const res = await LLM.verify({ providerId: active.providerId, config: testCfg });
          AppState.providerStatus = res.ok ? 'ok' : 'error';
          AppState.providerError = res.error || '';
          this.renderStatusPills();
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

        /* ---------- 停止对话历史记录弹窗 ---------- */
        openSessionSummaryModal: function (fromLock, opts) {
          const self = this;
          const allowExportPdf = !!(opts && opts.allowExportPdf);
          if (!fromLock) {
            LockScreen.pendingLockAfterSummary = false;
            LockScreen.pendingLockReason = '';
          }
          const langLocale = getLangConfig().locale;
          const turns = AppState.turns;
          const listEl = document.getElementById('summaryMsgList');
          document.getElementById('summaryMetaText').textContent = t('summaryMetaText', { n: Math.floor(turns.length / 2) });
          const archiveChk = document.getElementById('summaryArchiveCheckbox');
          archiveChk.checked = false;
          document.getElementById('summaryConfirmBtn').textContent = t('summaryConfirmEndOnly');

          listEl.innerHTML = turns.map(function (turn) {
            const isUser = turn.role === 'user';
            const timeStr = new Date(turn.at).toLocaleTimeString(langLocale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            if (turn.type === 'pdf_upload' && turn.pdfDocId) {
              const labelName = turn.pdfFileName || turn.text || 'document.pdf';
              const charsTag = turn.pdfChars ? (' · ' + turn.pdfChars + ' 字') : '';
              return (
                '<div class="msg-row is-user">' +
                '<button type="button" class="summary-pdf-tag" data-summary-open-pdf="' + self.escapeHtml(turn.pdfDocId) + '">' +
                '<span class="summary-pdf-pill">PDF</span>' +
                '<span>' + self.escapeHtml(labelName + charsTag) + '</span>' +
                '<span style="font-size:11px;color:var(--text-sky);">↗ 重新打开阅读器</span>' +
                '</button>' +
                '<span style="font-size:10.5px;color:var(--text-muted);padding:0 4px;">' + self.escapeHtml(t('roleMe')) + ' · ' + timeStr + '</span>' +
                '</div>'
              );
            }
            const refBadge = turn.taskId
              ? '<button type="button" class="chat-task-ref-btn" style="margin-left:0;margin-top:4px;" data-summary-jump-task="' + self.escapeHtml(turn.taskId) + '">' +
                '<span>↗ ' + self.escapeHtml(t('taskRefLabel', { title: turn.taskTitle || t('taskDefaultTitle') })) + '</span>' +
                '</button>'
              : '';
            return (
              '<div class="msg-row ' + (isUser ? 'is-user' : 'is-assistant') + '">' +
              '<div class="msg-bubble md-content">' + self.renderMarkdown(turn.text) + '</div>' +
              refBadge +
              '<span style="font-size:10.5px;color:var(--text-muted);padding:0 4px;">' + self.escapeHtml(isUser ? t('roleMe') : t('roleAyn')) + ' · ' + timeStr + '</span>' +
              '</div>'
            );
          }).join('');

          if (self.bindBubbleMediaEvents) self.bindBubbleMediaEvents(listEl);
          listEl.querySelectorAll('[data-summary-open-pdf]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const targetDocId = btn.dataset.summaryOpenPdf;
              self.closeSessionSummaryModal();
              WorkModePdfReader.openById(targetDocId);
            });
          });

          listEl.querySelectorAll('[data-summary-jump-task]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const targetTaskId = btn.dataset.summaryJumpTask;
              self.closeSessionSummaryModal();
              TaskBrain.openDrawer(targetTaskId);
            });
          });

          const exportPdfBtn = document.getElementById('summaryExportPdfBtn');
          if (exportPdfBtn) {
            exportPdfBtn.textContent = t('summaryExportPdfBtn');
            exportPdfBtn.classList.toggle('hidden', !(AppState.workMode || allowExportPdf));
          }
          document.getElementById('sessionSummaryModal').classList.remove('hidden');
          listEl.scrollTop = listEl.scrollHeight;
        },

        closeSessionSummaryModal: function () {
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
   skinSelectEl.value = (_bootTheme === 'light' || _bootTheme === 'dark' || _bootTheme === 'mono') ? _bootTheme : 'mono';
   skinSelectEl.addEventListener('change', function (e) {
     const v = e.target.value;
     const val = (v === 'light' || v === 'dark' || v === 'mono') ? v : 'mono';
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

          document.getElementById('welcomeStartBtn').addEventListener('click', function () { self.openOnboarding(true); });
          const unlockForm = document.getElementById('lockUnlockForm');
          if (unlockForm) {
            unlockForm.addEventListener('submit', async function (e) {
              e.preventDefault();
              const inp = document.getElementById('lockUnlockInput');
              await LockScreen.unlock(inp ? inp.value : '');
            });
          }
          document.getElementById('openWorkspaceBtn').addEventListener('click', function () { self.openWorkspace('vault'); });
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
          const pdfInput = document.getElementById('workPdfFileInput');
          if (pdfInput) {
            pdfInput.addEventListener('change', async function (ev) {
              const file = ev.target && ev.target.files && ev.target.files[0];
              ev.target.value = '';
              if (!file) return;
              if (!AppState.workMode) {
                UI.toast(t('workModeNeedKeyToast'), 'warn');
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
                    if (typeof window !== 'undefined' && window.marked && typeof window.marked.parse === 'function') {
                      const rawMdHtml = window.marked.parse(extracted, { gfm: true, breaks: true });
                      mdRenderedHtml = (typeof window.DOMPurify !== 'undefined' && typeof window.DOMPurify.sanitize === 'function')
                        ? window.DOMPurify.sanitize(rawMdHtml)
                        : rawMdHtml;
                    } else if (typeof UI !== 'undefined' && typeof UI.renderMarkdown === 'function') {
                      mdRenderedHtml = UI.renderMarkdown(extracted);
                    }
                  }
                  info = { isTxt: true, isMd: isMd, mdHtml: mdRenderedHtml, truncated: truncated, elapsedMs: Date.now() - t0 };
                } else if (isDocx) {
                  if (!window.mammoth || typeof window.mammoth.convertToHtml !== 'function') {
                    throw new Error('Word 解析组件未就绪，请检查网络连接后刷新重试');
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
                    throw new Error('表格解析组件未就绪，请检查网络连接后刷新重试');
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
                    const previewClipNote = totalRows > MAX_PREVIEW_ROWS ? (' · 预览前 ' + MAX_PREVIEW_ROWS + ' 行') : '';
                    htmlParts.push(
                      '<div class="sheet-section">' +
                      '<div class="sheet-section-header"><span>' + esc(sName) + '</span><span>' + totalRows + ' 行 × ' + maxCols + ' 列' + previewClipNote + '</span></div>' +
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
                const docEntry = await WorkModePdfReader.open(file, extracted.trim(), info);
                const nowTs = Date.now();
                const kindLabel = isMd ? 'Markdown 文档' : (isTxt ? 'TXT 文本' : (isDocx ? 'Word 文档' : (isSheet ? '表格文件' : 'PDF 文档')));
                AppState.turns = (AppState.turns || []).concat([{
                  role: 'user',
                  type: 'pdf_upload',
                  pdfDocId: docEntry.id,
                  pdfFileName: docEntry.fileName,
                  pdfChars: docEntry.text.length,
                  text: '已上传' + kindLabel + '：' + docEntry.fileName + '（' + docEntry.text.length + ' 字）',
                  at: nowTs
                }]);
                Store.saveTurns(AppState.turns);
                AppState.lastTurnAt = nowTs;
                UI.updateIdleArchivePrompt();
                if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
              } catch (err) {
                const msg = err && err.message ? err.message : String(err);
                if (statusEl) statusEl.textContent = msg;
                Logger.error('pdf', 'PDF 解析异常', { file: file.name, error: msg });
                UI.toast(msg, 'error');
              }
            });
          }

          if (providerTaskBtn && taskBackdrop) {
            providerTaskBtn.addEventListener('click', function () {
              TaskBrain.openDrawer();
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
            const VM_LONG_MS = 2000;
            let vmTimer = 0;
            let vmRaf = 0;
            let vmStart = 0;
            let vmTriggered = false;
            let vmSweepTimer = 0;

            const setVmProg = function (v) {
              voiceMainBtnEl.style.setProperty('--lp-progress', Math.max(0, Math.min(1, Number(v) || 0)).toFixed(3));
            };
            const playVmSweep = function () {
              setVmProg(1);
              let sw = voiceMainBtnEl.querySelector('.work-sweep-layer');
              if (!sw) {
                sw = document.createElement('span');
                sw.className = 'work-sweep-layer';
                voiceMainBtnEl.appendChild(sw);
              }
              voiceMainBtnEl.classList.remove('is-work-applied');
              void voiceMainBtnEl.offsetWidth;
              voiceMainBtnEl.classList.add('is-work-applied');
              if (vmSweepTimer) clearTimeout(vmSweepTimer);
              vmSweepTimer = setTimeout(function () {
                vmSweepTimer = 0;
                voiceMainBtnEl.classList.remove('is-work-applied');
                setVmProg(0);
              }, 680);
            };
            const tickVm = function () {
              if (!vmStart) return;
              const r = (performance.now() - vmStart) / VM_LONG_MS;
              setVmProg(r);
              if (r < 1 && vmTimer) vmRaf = requestAnimationFrame(tickVm);
            };
            const clearVm = function (done) {
              if (vmTimer) { clearTimeout(vmTimer); vmTimer = 0; }
              if (vmRaf) { cancelAnimationFrame(vmRaf); vmRaf = 0; }
              vmStart = 0;
              voiceMainBtnEl.classList.remove('is-holding');
              if (!done) setVmProg(0);
            };

            voiceMainBtnEl.addEventListener('pointerdown', function () {
              if (AppState.workMode) return;
              vmTriggered = false;
              clearVm(false);
              vmStart = performance.now();
              voiceMainBtnEl.classList.add('is-holding');
              setVmProg(0.02);
              vmRaf = requestAnimationFrame(tickVm);
              vmTimer = setTimeout(function () {
                vmTriggered = true;
                vmTimer = 0;
                clearVm(true);
                if (typeof ReadingWritingStudio !== 'undefined') {
                  ReadingWritingStudio.toggle();
                } else if (typeof UI !== 'undefined' && UI.setWorkMode) {
                  UI.setWorkMode(!AppState.workMode, { endConversationFlow: false });
                }
                playVmSweep();
              }, VM_LONG_MS);
            });
            voiceMainBtnEl.addEventListener('pointerup', function () { clearVm(false); });
            voiceMainBtnEl.addEventListener('pointerleave', function () { clearVm(false); });
            voiceMainBtnEl.addEventListener('pointercancel', function () { clearVm(false); });
            voiceMainBtnEl.addEventListener('click', function (e) {
              if (vmTriggered) {
                e.preventDefault();
                e.stopPropagation();
                vmTriggered = false;
                return;
              }
              AppState.sessionInputMode = 'voice';
              AppState.textMode = false;
              if (AppState.settings.alwaysListen) {
                AppState.settings = Store.saveSettings({ alwaysListen: false });
                if (typeof stt !== 'undefined' && stt && stt.stop) stt.stop();
                if (typeof meter !== 'undefined' && meter && meter.stop) meter.stop();
                if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel();
                if (typeof orb !== 'undefined' && orb) {
                  orb.setMuted(true);
                  orb.setState('idle');
                }
                if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) {
                  pdfReaderOrb.setMuted(true);
                  pdfReaderOrb.setState('idle');
                }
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
            ta.rows = 2;
            ta.placeholder = textSessInput.placeholder || '输入想法、待办或定时任务… (Enter 发送，Shift + Enter 换行)';
            ta.value = textSessInput.value || '';
            ta.disabled = !!textSessInput.disabled;
            if (textSessInput.getAttribute('aria-label')) ta.setAttribute('aria-label', textSessInput.getAttribute('aria-label'));
            textSessInput.parentNode.replaceChild(ta, textSessInput);
            textSessInput = ta;
          }
          const autoResizeTextSessionInput = function () {
            if (!textSessInput || textSessInput.tagName !== 'TEXTAREA') return;
            textSessInput.style.height = 'auto';
            textSessInput.style.height = Math.min(200, Math.max(52, textSessInput.scrollHeight)) + 'px';
          };
          const textSessSend = document.getElementById('textSessionSendBtn');
          const textWorkHoldBtn = document.getElementById('textCapsuleWorkHoldBtn');

          // Upgrade #textSessionCapsule into a spacious 2-row composer card
          if (textSessCapsule && textSessInput && !textSessCapsule.querySelector('.composer-bottom-bar')) {
            const workWrap = textWorkHoldBtn ? (textWorkHoldBtn.closest('.text-capsule-work-wrap') || textWorkHoldBtn) : null;
            const bottomBar = document.createElement('div');
            bottomBar.className = 'composer-bottom-bar';
            const leftGrp = document.createElement('div');
            leftGrp.className = 'composer-actions-left';
            const rightGrp = document.createElement('div');
            rightGrp.className = 'composer-actions-right';

            if (workWrap) leftGrp.appendChild(workWrap);
            const enterWorkBtn = document.createElement('button');
            enterWorkBtn.type = 'button';
            enterWorkBtn.id = 'composerEnterWorkHoldBtn';
            enterWorkBtn.className = 'text-capsule-work-hold-btn composer-work-trigger-btn';
            enterWorkBtn.title = '长按 2 秒进入阅读和工作模式';
            enterWorkBtn.innerHTML =
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>' +
              '<span>阅读和工作</span>' +
              '<span class="composer-hold-badge">长按进入</span>';
            leftGrp.appendChild(enterWorkBtn);

            const shortcutTip = document.createElement('span');
            shortcutTip.className = 'composer-shortcut-hint';
            shortcutTip.textContent = 'Shift+Enter 换行';
            rightGrp.appendChild(shortcutTip);
            if (textSessSend) rightGrp.appendChild(textSessSend);

            bottomBar.appendChild(leftGrp);
            bottomBar.appendChild(rightGrp);
            textSessCapsule.appendChild(textSessInput);
            textSessCapsule.appendChild(bottomBar);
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
            const busy = (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking');
            if (busy || textSessInput.disabled) {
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
            autoResizeTextSessionInput();
            closeCapsuleModeMenu();
            if (/书签/.test(q) && /https?:\/\//i.test(q) && typeof UI !== 'undefined' && typeof UI.importBookmarksFromText === 'function') {
              UI.importBookmarksFromText(q).then(function (cnt) {
                if (cnt > 0) {
                  if (UI.renderBookmarksTab) UI.renderBookmarksTab();
                  UI.toast('已批量导入 ' + cnt + ' 条书签并自动整理标签', 'success');
                }
              });
              return;
            }
            if (typeof Conversation !== 'undefined' && typeof Conversation.runTurn === 'function') {
              Conversation.runTurn(q);
            }
          };

          if (textSessSend) {
            textSessSend.addEventListener('click', function () { sendSilentText(false); });
          }
          const touchTextTypingActivity = function () {
            if (AppState.turns && AppState.turns.length >= 2 && AppState.convState === 'idle') {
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
            textSessInput.addEventListener('input', function () {
              autoResizeTextSessionInput();
              touchTextTypingActivity();
            });
            textSessInput.addEventListener('keydown', function (e) {
              if (e.isComposing) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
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
            const CW_LONG_MS = 2000;
            let cwTimer = 0;
            let cwRaf = 0;
            let cwStart = 0;
            let cwTriggered = false;

            const setCwProg = function (v) {
              composerWorkTrigger.style.setProperty('--hold-pct', (Math.max(0, Math.min(1, Number(v) || 0)) * 100).toFixed(1) + '%');
            };
            const clearCw = function (done) {
              if (cwTimer) { clearTimeout(cwTimer); cwTimer = 0; }
              if (cwRaf) { cancelAnimationFrame(cwRaf); cwRaf = 0; }
              cwStart = 0;
              composerWorkTrigger.classList.remove('is-holding');
              if (!done) setCwProg(0);
            };
            const tickCw = function () {
              if (!cwStart) return;
              const r = (performance.now() - cwStart) / CW_LONG_MS;
              setCwProg(r);
              if (r < 1 && cwTimer) cwRaf = requestAnimationFrame(tickCw);
            };
            const triggerWorkSparkAndMode = function () {
              if (typeof orb !== 'undefined' && orb) {
                if (typeof orb.celebrate === 'function') orb.celebrate();
                if (typeof orb.replayGoldArch === 'function') orb.replayGoldArch();
                orb.burstFlash = 1.0;
                orb.setWorkMode(true);
              }
              if (typeof ReadingWritingStudio !== 'undefined') {
                ReadingWritingStudio.open('write');
              } else if (typeof UI !== 'undefined' && UI.setWorkMode) {
                UI.setWorkMode(true, { endConversationFlow: false });
              }
              setTimeout(function () {
                setCwProg(0);
              }, 650);
            };

            composerWorkTrigger.addEventListener('pointerdown', function () {
              cwTriggered = false;
              clearCw(false);
              cwStart = performance.now();
              composerWorkTrigger.classList.add('is-holding');
              setCwProg(0.02);
              cwRaf = requestAnimationFrame(tickCw);
              cwTimer = setTimeout(function () {
                cwTriggered = true;
                cwTimer = 0;
                clearCw(true);
                triggerWorkSparkAndMode();
              }, CW_LONG_MS);
            });
            composerWorkTrigger.addEventListener('pointerup', function () { clearCw(false); });
            composerWorkTrigger.addEventListener('pointerleave', function () { clearCw(false); });
            composerWorkTrigger.addEventListener('pointercancel', function () { clearCw(false); });
            composerWorkTrigger.addEventListener('click', function (ev) {
              if (cwTriggered) {
                ev.preventDefault();
                ev.stopPropagation();
                cwTriggered = false;
                return;
              }
              UI.toast('请长按 2 秒进入阅读和工作模式', 'info');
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
              if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                submitPdfTextQuestion();
              }
            });
          }

          const stageUploadBtn = document.getElementById('stageUploadDocBtn');
          if (stageUploadBtn) {
            stageUploadBtn.addEventListener('click', function () {
              if (!AppState.workMode) {
                UI.toast(t('workModeNeedKeyToast'), 'warn');
                return;
              }
              const inp = document.getElementById('workPdfFileInput');
              if (inp) inp.click();
            });
          }
          document.getElementById('stopArchiveBtn').addEventListener('click', function () { Conversation.stopConversationAndReview(); });

          document.getElementById('closeWorkspaceBtn').addEventListener('click', function () { self.closeWorkspace(); });
          document.getElementById('workspaceModal').addEventListener('click', function (e) {
            if (e.target.id === 'workspaceModal') self.closeWorkspace();
          });
          document.querySelectorAll('.ws-tab').forEach(function (btn) {
            btn.addEventListener('click', function () { self.switchWorkspaceTab(btn.dataset.tab); });
          });
          document.getElementById('wsDevReonboardBtn').addEventListener('click', function () { self.triggerDevReonboard(); });

          // 记忆资料库
          document.getElementById('vaultSearchInput').addEventListener('input', function () { self.renderVaultTab(); });
          document.getElementById('vaultTopicSelect').addEventListener('change', function () { self.renderVaultTab(); });
          document.getElementById('vaultExportBtn').addEventListener('click', function () {
            const nowIso = new Date().toISOString();
            const mdChunks = [
              '# Ayn 记忆资料库',
              '',
              '- 导出时间：' + nowIso,
              '- 记忆数量：' + (AppState.memories || []).length
            ];
            (AppState.memories || []).forEach(function (card, idx) {
              const title = String((card && card.title) || t('defaultMemoryTitle')).trim();
              const topic = String((card && card.topic) || t('defaultTopic')).trim();
              const created = card && card.createdAt ? new Date(card.createdAt).toISOString() : '';
              mdChunks.push('', '---', '', '## ' + (idx + 1) + '. ' + title, '', '- 主题：' + topic + (created ? (' | 时间：' + created) : ''));
              const points = Array.isArray(card && card.points) ? card.points : [];
              if (points.length) {
                mdChunks.push('', '### ' + t('vaultCorePoints'), '');
                points.forEach(function (pt) { mdChunks.push('- ' + String(pt || '').trim()); });
              }
              const todos = Array.isArray(card && card.todos) ? card.todos : [];
              if (todos.length) {
                mdChunks.push('', '### ' + t('vaultTodos'), '');
                todos.forEach(function (td) {
                  const done = !!(td && td.done);
                  const txt = typeof td === 'string' ? td : String((td && td.text) || '');
                  mdChunks.push('- [' + (done ? 'x' : ' ') + '] ' + txt.trim());
                });
              }
              const transcript = Array.isArray(card && card.transcript) ? card.transcript : [];
              if (transcript.length) {
                mdChunks.push('', '### ' + t('vaultTranscript'), '');
                transcript.forEach(function (tr) {
                  const who = (tr && tr.role === 'user') ? t('roleMe') : t('roleAyn');
                  mdChunks.push('**' + who + '**：' + String((tr && tr.text) || '').trim());
                });
              }
            });
            const blob = new Blob([mdChunks.join('\n').trim() + '\n'], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const stamp = nowIso.slice(0, 10).replace(/-/g, '');
            a.href = url;
            a.download = 'Ayn-memory-' + stamp + '.md';
            a.click();
            setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_) {} }, 1500);
            self.toast(t('toastExported'), 'success');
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

          const skillSearchEl = document.getElementById('skillSearchInput');
          if (skillSearchEl) {
            skillSearchEl.addEventListener('input', function () { self.renderSkillsTab(); });
          }
          const skillNewBtn = document.getElementById('skillNewBtn');
          if (skillNewBtn) {
            skillNewBtn.addEventListener('click', function () {
              self.creatingNewSkill = true;
              self.renderSkillsTab();
            });
          }
          const skillExportAllBtn = document.getElementById('skillExportAllBtn');
          if (skillExportAllBtn) {
            skillExportAllBtn.addEventListener('click', function () {
              const allSkills = SkillStore.getAll();
              const combinedMd = allSkills.map(function (sk, i) {
                return (i > 0 ? '\n\n---\n\n' : '') + SkillStore.toMarkdown(sk);
              }).join('') + '\n';
              const blob = new Blob([combinedMd], { type: 'text/markdown;charset=utf-8' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'ayn-skills-' + new Date().toISOString().slice(0, 10) + '.md';
              a.click();
              setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (_) {} }, 1500);
              UI.toast('Exported all skills as Markdown', 'success');
            });
          }
          const skillImportBtn = document.getElementById('skillImportBtn');
          const skillImportInput = document.getElementById('skillImportInput');
          if (skillImportBtn && skillImportInput) {
            skillImportBtn.addEventListener('click', function () { skillImportInput.click(); });
            skillImportInput.addEventListener('change', async function (ev) {
              const file = ev.target && ev.target.files && ev.target.files[0];
              ev.target.value = '';
              if (!file) return;
              try {
                                if (!/\.(md|markdown|txt)$/i.test(file.name || '') && file.type && !/markdown|plain/i.test(file.type)) {
                  UI.toast('Please select a Markdown (.md) skill file', 'warn');
                  return;
                }
                const rawText = typeof file.text === 'function' ? await file.text() : await new Response(file).text();
                let importedCount = 0;
                let autoDisabledCount = 0;
                let lastId = '';
                const tryImportOne = function (item) {
                  const norm = SkillStore.normalize(item);
                  if (!norm) return;
                  const wantedEnabled = norm.enabled !== false;
                  const saved = SkillStore.upsert(norm);
                  if (saved) {
                    importedCount++;
                    lastId = saved.id;
                    if (wantedEnabled && saved.enabled === false) {
                      autoDisabledCount++;
                    }
                  }
                };
                const segments = String(rawText || '')
                  .replace(/\r\n/g, '\n')
                  .split(/\n\s*---\s*\n(?=---\s*\n)/g)
                  .map(function (s) { return s.trim(); })
                  .filter(Boolean);
                const docList = segments.length > 1 ? segments : [rawText];
                docList.forEach(function (seg) {
                  const sk = SkillStore.parseMarkdown(seg, file.name);
                  if (sk) tryImportOne(sk);
                });
                if (importedCount > 0) {
                  self.creatingNewSkill = false;
                  self.selectedSkillId = lastId;
                  self.renderSkillsTab();
                  if (autoDisabledCount > 0) {
                    UI.toast('Imported ' + importedCount + ' skill(s) (' + autoDisabledCount + ' disabled by default due to the max ' + SkillStore.MAX_ENABLED_SKILLS + ' enabled limit)', 'warn');
                  } else {
                    UI.toast('Successfully imported ' + importedCount + ' skill(s)', 'success');
                  }
                } else {
                  UI.toast('No valid skills could be parsed from the file', 'warn');
                }
              } catch (err) {
                UI.toast('Failed to import skills: ' + (err && err.message ? err.message : String(err)), 'error');
              }
            });
          }
          document.getElementById('vaultImportInput').addEventListener('change', async function (e) {
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (!file) return;
            try {
                            const rawMd = typeof file.text === 'function' ? await file.text() : await new Response(file).text();
              const normMd = String(rawMd || '').replace(/\r\n/g, '\n').trim();
              if (!normMd) throw new Error(t('importFormatError'));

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
            const pId = AppState.settings.activeProvider || 'gemini';
            const keyVal = document.getElementById('msApiKeyInput').value.trim();
            const modelVal = document.getElementById('msModelCustomInput').value.trim() || PROVIDERS_META[pId].defaultModel;
            const taskModelVal = document.getElementById('msTaskModelInput').value.trim() || PROVIDERS_META[pId].defaultTaskModel || modelVal;
            const urlVal = document.getElementById('msBaseUrlInput').value.trim();
            AppState.providers = Store.saveProviderConfig(pId, { apiKey: keyVal, model: modelVal, taskModel: taskModelVal, baseUrl: urlVal });
            AppState.providerStatus = keyVal ? 'unknown' : 'unconfigured';
            Conversation.enforceApiKeyGate();
            self.renderModelTab();
            self.renderStatusPills();
            const msgEl = document.getElementById('msSaveMsg');
            msgEl.style.color = keyVal ? 'var(--text-mint)' : 'var(--text-amber)';
            msgEl.textContent = keyVal ? t('msgSavedLocal') : t('msgClearedKey');
          });

          document.getElementById('msSaveVerifyBtn').addEventListener('click', async function () {
            const pId = AppState.settings.activeProvider || 'gemini';
            const keyVal = document.getElementById('msApiKeyInput').value.trim();
            const modelVal = document.getElementById('msModelCustomInput').value.trim() || PROVIDERS_META[pId].defaultModel;
            const taskModelVal = document.getElementById('msTaskModelInput').value.trim() || PROVIDERS_META[pId].defaultTaskModel || modelVal;
            const urlVal = document.getElementById('msBaseUrlInput').value.trim();
            const msgEl = document.getElementById('msSaveMsg');

            if (!keyVal) {
              AppState.providers = Store.saveProviderConfig(pId, { apiKey: '', model: modelVal, taskModel: taskModelVal, baseUrl: urlVal });
              AppState.providerStatus = 'unconfigured';
              Conversation.enforceApiKeyGate();
              self.renderModelTab();
              msgEl.style.color = 'var(--text-amber)';
              msgEl.textContent = t('msgEnterApiKey');
              return;
            }

            msgEl.style.color = 'var(--text-sky)';
            msgEl.textContent = t('msgVerifying');
            const res = await self.verifyActiveProvider({ apiKey: keyVal, model: modelVal, taskModel: taskModelVal, baseUrl: urlVal });
            if (res.ok) {
              AppState.providers = Store.saveProviderConfig(pId, { apiKey: keyVal, model: modelVal, taskModel: taskModelVal, baseUrl: urlVal });
              Conversation.enforceApiKeyGate();
              self.renderModelTab();
              self.renderStatusPills();
              msgEl.style.color = 'var(--text-mint)';
              const timingInfo = (res.fastMs && res.slowMs)
                ? t('verifyDualTiming', { fast: res.fastMs, slow: res.slowMs })
                : '';
              msgEl.textContent = t('msgVerifiedSaved') + timingInfo;
              self.toast(t('toastModelConnected', { name: PROVIDERS_META[pId].shortName }), 'success');
            } else {
              msgEl.style.color = 'var(--text-rose)';
              msgEl.textContent = res.error || t('msgVerifyFailed');
            }
          });

          document.getElementById('msClearKeyBtn').addEventListener('click', function () {
            const pId = AppState.settings.activeProvider || 'gemini';
            AppState.providers = Store.saveProviderConfig(pId, { apiKey: '' });
            AppState.providerStatus = 'unconfigured';
            document.getElementById('msApiKeyInput').value = '';
            Conversation.enforceApiKeyGate();
            self.renderModelTab();
            self.renderStatusPills();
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
              const userFocusDigest = userTurns.map(function (tr, idx) {
                return '[用户诉求 ' + (idx + 1) + '] ' + String(tr.text || '').trim().slice(0, 1200);
              }).join('\n\n').slice(0, 9000);
              const dialogueDigest = cleanTurns.map(function (tr, idx) {
                const who = tr.role === 'user' ? '用户' : 'Ayn';
                return '[' + (idx + 1) + '] ' + who + ': ' + String(tr.text || '').trim().slice(0, 1200);
              }).join('\n\n').slice(0, 14000);

              const fallbackMd = function () {
                const firstTopic = userTurns.length ? String(userTurns[0].text || '').trim().slice(0, 40) : '本次交流';
                const parts = [
                  '# ' + firstTopic + ' · 用户观点与问题梳理',
                  '',
                  '## 用户核心诉求与观点'
                ];
                if (userTurns.length) {
                  for (let i = 0; i < userTurns.length && i < 8; i++) {
                    parts.push('- ' + String(userTurns[i].text || '').trim().slice(0, 280));
                  }
                } else {
                  parts.push('- 围绕当前议题进行了交流与梳理。');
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
                'You are an editorial writer distilling a conversation into a clean, cohesive, readable Markdown article centered on the USER\'s ideas, questions, goals, and viewpoints.',
                'Write in ' + t('llmReplyLang') + '.',
                'Strict rules:',
                '- Prioritize the USER\'s intent, questions, observations, and decisions as the backbone and main narrative of the article; do NOT turn the article into a recap or expansion of the assistant\'s replies.',
                '- Use assistant replies ONLY as supporting facts, clarifications, or structured aids where they directly answer or sharpen what the user brought up; strip away assistant filler, tone/persona fluff, and generic AI advice.',
                '- Do NOT output a raw dialogue transcript, Q&A log, turn-by-turn dump, or full conversation appendix.',
                '- Synthesize into a fluent standalone article using clear Markdown headings (# / ##), concise paragraphs, and bullet points where helpful.',
                '- Do not fabricate facts not supported by the conversation.'
              ].join('\n');

              const userPromptText = [
                '请以【用户提出的内容、问题、观点与诉求】为主线，提炼撰写一篇完整、连贯、易读的 Markdown 文章（不要附带完整对话记录，也不要过度偏向机器人的回答）：',
                '',
                '### 用户提出的核心内容（主线依据）',
                userFocusDigest || '（无显式用户发言）',
                '',
                '### 完整对话参考（仅在必要时用助手补充信息佐证用户议题）',
                dialogueDigest
              ].join('\n');

              try {
                const rawMd = await LLM.call({
                  providerId: active.providerId,
                  config: active.config,
                  tier: 'slow',
                  system: systemPrompt,
                  messages: [{ role: 'user', content: userPromptText }],
                  json: false,
                  timeoutMs: 28000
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

              const parts = [];
              if (title) parts.push('# ' + title);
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
                a.download = 'Ayn-task-' + safeSlug + '-' + stamp + '.md';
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

            exportNow: async function () {
              const btn = document.getElementById('summaryExportPdfBtn');
              if (btn) btn.disabled = true;
              const prevArchiving = !!AppState.archiving;
              AppState.archiving = true;
              if (typeof UI !== 'undefined' && UI.showLoading) {
                UI.showLoading(t('summaryExportingPdf'), t('loadingArchiveSub'));
              }
              try {
                const exporter = window.WorkModePdfExporter || this;
                const distilledMd = await exporter.distillArticleMarkdown(AppState.turns || []);
                const finalMd = exporter.formatMarkdownForExport(distilledMd, t('pdfReportTitle')) + '\n';
                const blob = new Blob([finalMd], { type: 'text/markdown;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
                a.href = url;
                a.download = 'Ayn-article-' + stamp + '.md';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
                Logger.info('pdf', '已由对话提炼生成可读文章 PDF', { turnsCount: (AppState.turns || []).length });
                UI.toast(t('summaryExportPdfDone'), 'success');
              } catch (err) {
                const msg = err && err.message ? err.message : String(err);
                Logger.error('pdf', '导出 PDF 失败', { error: msg });
                UI.toast(t('summaryExportPdfFail', { err: msg }), 'error');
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
            const btn = ev.target && ev.target.closest ? ev.target.closest('#taskResultWinExportPdfBtn') : null;
            if (!btn) return;
            ev.preventDefault();
            ev.stopPropagation();
            const currentTaskId = (typeof TaskBrain !== 'undefined' && TaskBrain.activeResultWindowTaskId)
              ? TaskBrain.activeResultWindowTaskId
              : '';
            const list = (typeof TaskBrain !== 'undefined' && TaskBrain.state && Array.isArray(TaskBrain.state.completed))
              ? TaskBrain.state.completed
              : [];
            const taskObj = list.find(function (x) { return x.id === currentTaskId; }) || list[0] || {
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
            if (shouldLock) LockScreen.lock(lockReason);
          });
          document.getElementById('summaryArchiveCheckbox').addEventListener('change', function (e) {
            const btn = document.getElementById('summaryConfirmBtn');
            if (btn) btn.textContent = e.target.checked ? t('summaryConfirmBtn') : t('summaryConfirmEndOnly');
          });
          document.getElementById('summaryConfirmBtn').addEventListener('click', async function (e) {
            const confirmBtn = e.currentTarget;
            if (confirmBtn && confirmBtn.disabled) return;
            if (confirmBtn) confirmBtn.disabled = true;
            const shouldArchive = document.getElementById('summaryArchiveCheckbox').checked;
            const shouldLock = LockScreen.pendingLockAfterSummary;
            const lockReason = LockScreen.pendingLockReason || 'after_summary_confirm';
            LockScreen.pendingLockAfterSummary = false;
            LockScreen.pendingLockReason = '';
            self.closeSessionSummaryModal();
            try {
              if (shouldArchive) {
                await Conversation.archiveCurrentTurns(false);
              } else {
                AppState.turns = [];
                AppState.lastTurnAt = 0;
                Store.saveTurns([]);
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
              if (typeof orb !== 'undefined' && orb) {
                orb.setMuted(true);
                orb.setState('idle');
              }
              if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) {
                pdfReaderOrb.setMuted(true);
                pdfReaderOrb.setState('idle');
              }
              if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption('');
              self.renderWorkModeUI();
              self.renderStateUI();
              self.updateChatHistoryBadge();
              self.updateIdleArchivePrompt();
              if (!shouldArchive) {
                self.toast(t('toastSessionEnded'), 'info');
              }
              if (shouldLock) LockScreen.lock(lockReason);
            } finally {
              if (confirmBtn) confirmBtn.disabled = false;
            }
          });


          // 4 步引导导航（0: 声音, 1: 麦克风, 2: API Key, 3: 锁屏密码）
          document.getElementById('obPrevBtn').addEventListener('click', function () {
            if (AppState.onboardingStep === 2) {
              const pId = AppState.onboardingProviderId || 'gemini';
              const keyEl = document.getElementById('obKeyInput');
              const modelEl = document.getElementById('obModelInput');
              const urlEl = document.getElementById('obBaseUrlInput');
              if (keyEl && modelEl && urlEl) {
                const k = keyEl.value.trim();
                const m = modelEl.value.trim() || PROVIDERS_META[pId].defaultModel;
                const u = urlEl.value.trim();
                AppState.settings = Store.saveSettings({ activeProvider: pId });
                AppState.providers = Store.saveProviderConfig(pId, { apiKey: k, model: m, baseUrl: u });
              }
            }
            if (AppState.onboardingStep > 0) {
              try { stt.stop(); } catch (e) { /* 忽略 */ }
              try { meter.stop(); } catch (e) { /* 忽略 */ }
              AppState.onboardingStep--;
              self.renderOnboardingStep();
            }
          });
          document.getElementById('obSkipBtn').addEventListener('click', function () {
            if (AppState.onboardingStep === 2) {
              AppState.onboardingStep = 3;
              self.renderOnboardingStep();
            }
          });
          document.getElementById('obNextBtn').addEventListener('click', async function () {
            if (AppState.onboardingStep === 2) {
              const pId = AppState.onboardingProviderId || 'gemini';
              const keyEl = document.getElementById('obKeyInput');
              const modelEl = document.getElementById('obModelInput');
              const urlEl = document.getElementById('obBaseUrlInput');
              if (keyEl && modelEl && urlEl) {
                const k = keyEl.value.trim();
                const m = modelEl.value.trim() || PROVIDERS_META[pId].defaultModel;
                const u = urlEl.value.trim();
                AppState.settings = Store.saveSettings({ activeProvider: pId });
                AppState.providers = Store.saveProviderConfig(pId, { apiKey: k, model: m, baseUrl: u });
                Conversation.enforceApiKeyGate();
                self.renderStatusPills();
                self.renderModelTab();
              }
              AppState.onboardingStep = 3;
              self.renderOnboardingStep();
              return;
            }
            if (AppState.onboardingStep === 3) {
              const pEl = document.getElementById('obLockPwdInput');
              const cEl = document.getElementById('obLockPwdConfirmInput');
              const errEl = document.getElementById('obLockPwdErr');
              const pwd = pEl ? pEl.value : LockScreen.draftPwd;
              const conf = cEl ? cEl.value : LockScreen.draftConfirm;
              if (!pwd || pwd.length < LockScreen.MIN_LEN) {
                if (errEl) errEl.textContent = t('obStep5ErrRequired', { n: LockScreen.MIN_LEN });
                if (pEl) pEl.focus();
                return;
              }
              if (pwd !== conf) {
                if (errEl) errEl.textContent = t('obStep5ErrMismatch');
                if (cEl) cEl.focus();
                return;
              }
              const saved = await LockScreen.setMandatoryPassword(pwd);
              if (!saved.ok) {
                if (errEl) errEl.textContent = saved.error || t('obStep5ErrFailed');
                return;
              }
              self.finishOnboarding();
              return;
            }
            if (AppState.onboardingStep === 1) {
              try { stt.stop(); } catch (e) { /* 忽略 */ }
              try { meter.stop(); } catch (e) { /* 忽略 */ }
            }
            AppState.onboardingStep = Math.min(3, AppState.onboardingStep + 1);
            self.renderOnboardingStep();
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
          lbl.textContent = '工作台';
          sidebar.appendChild(lbl);
          sidebar.appendChild(tabsBar);
          wsBody.parentNode.insertBefore(shell, wsBody);
          shell.appendChild(sidebar);
          shell.appendChild(wsBody);
        }

        if (!document.getElementById('wsTabSchedule')) {
          const btn = document.createElement('button');
          btn.id = 'wsTabSchedule';
          btn.type = 'button';
          btn.className = 'ws-tab';
          btn.dataset.tab = 'schedule';
          btn.innerHTML = '<svg class="ws-tab-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg><span class="ws-tab-label">日常与生活</span>';
          btn.addEventListener('click', function () { UI.switchWorkspaceTab('schedule'); });
          const vaultTab = document.getElementById('wsTabVault');
          if (vaultTab && vaultTab.nextSibling) tabsBar.insertBefore(btn, vaultTab.nextSibling);
          else tabsBar.appendChild(btn);
        }
        if (!document.getElementById('tab-schedule')) {
          const sec = document.createElement('section');
          sec.id = 'tab-schedule';
          sec.className = 'ws-panel hidden';
          wsBody.appendChild(sec);
        }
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
              const dtStr = td.dueAt ? new Date(td.dueAt).toLocaleString(getLangConfig().locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '未设定时间';
              return (
                '<div class="sched-card">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
                    '<label style="display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;min-width:0;">' +
                      '<input type="checkbox" data-sched-done="' + esc(td.id) + '" ' + (td.done ? 'checked' : '') + ' style="width:18px;height:18px;accent-color:var(--accent);" />' +
                      '<span class="sched-card-title" style="' + (td.done ? 'text-decoration:line-through;opacity:0.55;' : '') + '">' + esc(td.title) + '</span>' +
                    '</label>' +
                    '<button type="button" class="btn-ghost btn-danger-outline" data-sched-del="' + esc(td.id) + '">删除</button>' +
                  '</div>' +
                  '<div class="sched-card-meta">时间：' + esc(dtStr) + '</div>' +
                '</div>'
              );
            }).join('')
          : '<div class="glass-soft" style="border-radius:14px;padding:18px;color:var(--text-secondary);">暂无待办事件。直接对 Ayn 说「明天下午3点提醒我开会」即可自动创建。</div>';

        const cronCards = crons.length
          ? crons.map(function (cr) {
              const ruleStr = cr.recurrence === 'weekdays'
                ? ('每个交易日 ' + cr.timeOfDay)
                : (cr.recurrence === 'interval' ? ('每隔 ' + cr.intervalMin + ' 分钟') : ('每天 ' + cr.timeOfDay));
              return (
                '<div class="sched-card">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
                    '<span class="sched-card-title">' + esc(cr.title) + '</span>' +
                    '<div style="display:flex;align-items:center;gap:8px;">' +
                      '<button type="button" class="btn-ghost" data-sched-run="' + esc(cr.id) + '">立即运行</button>' +
                      '<label class="toggle-switch"><input type="checkbox" data-sched-toggle="' + esc(cr.id) + '" ' + (cr.enabled ? 'checked' : '') + ' /><span class="toggle-track"></span></label>' +
                      '<button type="button" class="btn-ghost btn-danger-outline" data-sched-del="' + esc(cr.id) + '">删除</button>' +
                    '</div>' +
                  '</div>' +
                  '<div class="sched-card-meta">周期：' + esc(ruleStr) + ' · 服务：' + esc(cr.service || 'reminder') + '</div>' +
                  (cr.lastResult ? ('<div class="sched-card-result">' + esc(cr.lastResult) + '</div>') : '') +
                '</div>'
              );
            }).join('')
          : '<div class="glass-soft" style="border-radius:14px;padding:18px;color:var(--text-secondary);">暂无定时自动化任务。直接说「每个交易日早上9:30查一下 AAPL 和 NVDA 的股价」即可建立。</div>';

        panel.innerHTML =
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">' +
            '<div>' +
              '<h3 style="font-size:18px;font-weight:700;color:var(--text-primary);">日常与生活</h3>' +
              '<div style="font-size:13.5px;color:var(--text-secondary);margin-top:4px;">可直接通过首页输入框告诉 Ayn 添加日程或定时任务；到点或临近时会在右侧弹出提醒卡片</div>' +
            '</div>' +
          '</div>' +
          '<div class="sched-grid">' +
            '<div class="sched-col"><div style="font-size:14.5px;font-weight:700;color:var(--text-primary);">📅 日常待办与提醒 (' + todos.length + ')</div>' + todoCards + '</div>' +
            '<div class="sched-col"><div style="font-size:14.5px;font-weight:700;color:var(--text-primary);">⏱ 周期性生活与定时 (' + crons.length + ')</div>' + cronCards + '</div>' +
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
          UI.toast('已添加：' + saved.title, 'success');
        };
        const addBtn = document.getElementById('schedQuickAddBtn');
        const quickInp = document.getElementById('schedQuickInput');
        if (addBtn) addBtn.addEventListener('click', addQuick);
        if (quickInp) quickInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') addQuick(); });

        panel.querySelectorAll('[data-sched-done]').forEach(function (cb) {
          cb.addEventListener('change', function () {
            ScheduleStore.update(cb.dataset.schedDone, { done: cb.checked });
            UI.renderScheduleTab();
          });
        });
        panel.querySelectorAll('[data-sched-toggle]').forEach(function (cb) {
          cb.addEventListener('change', function () {
            ScheduleStore.update(cb.dataset.schedToggle, { enabled: cb.checked });
            UI.toast(cb.checked ? '定时任务已开启' : '定时任务已暂停', 'info');
          });
        });
        panel.querySelectorAll('[data-sched-run]').forEach(function (btn) {
          btn.addEventListener('click', async function () {
            btn.disabled = true;
            btn.textContent = '执行中…';
            await ScheduleDaemon.runNow(btn.dataset.schedRun);
            UI.renderScheduleTab();
          });
        });
        panel.querySelectorAll('[data-sched-del]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            ScheduleStore.remove(btn.dataset.schedDel);
            UI.renderScheduleTab();
            UI.toast('已删除', 'info');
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
      const ReadingWritingStudio = {
        mounted: false,
        mode: 'write', // 'write' | 'read'
        isFullscreen: false,
        draft: null,
        docs: [],
        activeDocId: '',
        briefingStatus: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
        briefingDocId: '',
        selectedPassage: '',
        selectionRect: null,
        writeSelRange: null,
        floatingReply: '',
        floatingTitle: '',
        scalePercent: 100,
        renderToken: 0,

        mount: function () {
          if (this.mounted || typeof document === 'undefined' || !document.body) return;
          this.mounted = true;
          this.draft = (typeof WriterDraftStore !== 'undefined')
            ? WriterDraftStore.getCurrent()
            : { id: 'draft_1', title: '', content: '', images: [] };

          const wrap = document.createElement('div');
          wrap.id = 'rwStudioOverlay';
          wrap.className = 'rw-studio-overlay hidden';
          wrap.innerHTML =
            '<div class="rw-studio-dialog glass-panel">' +
              '<div class="rw-studio-header">' +
                '<div style="display:flex;align-items:center;gap:12px;">' +
                  '<div class="rw-studio-tabs">' +
                    '<button type="button" class="rw-studio-tab-btn is-active" data-rw-tab="write">✍ 写作</button>' +
                    '<button type="button" class="rw-studio-tab-btn" data-rw-tab="read">📖 阅读</button>' +
                  '</div>' +
                  '<span id="rwStudioWordCount" style="font-size:12.5px;color:var(--text-muted);font-family:var(--font-mono);">0 字</span>' +
                '</div>' +
                '<div id="rwStudioHeaderRight" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                  '<button type="button" id="rwStudioFullscreenBtn" class="btn-ghost">⛶ 全屏模式</button>' +
                  '<button type="button" id="rwStudioCloseBtn" class="btn-ghost">退出</button>' +
                '</div>' +
              '</div>' +
              '<div class="rw-studio-body" id="rwStudioBody"></div>' +
              '<input type="file" id="rwStudioImageInput" accept="image/*" multiple class="hidden" />' +
              '<input type="file" id="rwStudioDocInput" accept=".pdf,.md,.markdown,.txt,.docx,.xlsx,.xls,.csv" multiple class="hidden" />' +
            '</div>';
          document.body.appendChild(wrap);

          const self = this;
          wrap.querySelectorAll('[data-rw-tab]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.mode = btn.dataset.rwTab;
              self.selectedPassage = '';
              self.selectionRect = null;
              self.floatingReply = '';
              self.render();
            });
          });
          document.getElementById('rwStudioFullscreenBtn').addEventListener('click', function () {
            self.isFullscreen = !self.isFullscreen;
            wrap.classList.toggle('is-fullscreen', self.isFullscreen);
            this.textContent = self.isFullscreen ? '退出全屏' : '⛶ 全屏模式';
          });
          document.getElementById('rwStudioCloseBtn').addEventListener('click', function () { self.close(); });
          document.getElementById('rwStudioImageInput').addEventListener('change', function (e) {
            self.handleImageFiles(e.target.files);
            e.target.value = '';
          });
          document.getElementById('rwStudioDocInput').addEventListener('change', function (e) {
            self.handleDocFiles(e.target.files);
            e.target.value = '';
          });
          window.addEventListener('keydown', function (e) {
            if (!self.isOpen()) return;
            if (e.key === 'Escape') {
              if (self.floatingReply) {
                self.floatingReply = '';
                self.syncFloatingBubbleDom();
                return;
              }
              if (self.isFullscreen) {
                self.isFullscreen = false;
                wrap.classList.remove('is-fullscreen');
                const fb = document.getElementById('rwStudioFullscreenBtn');
                if (fb) fb.textContent = '⛶ 全屏模式';
              } else {
                self.close();
              }
            }
          });
        },

        isOpen: function () {
          const el = document.getElementById('rwStudioOverlay');
          return !!(el && !el.classList.contains('hidden'));
        },

        open: function (mode) {
          this.mount();
          if (mode) this.mode = mode;
          if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.currentDoc) {
            const cd = WorkModePdfReader.currentDoc;
            if (!this.docs.some(function (d) { return d.id === cd.id; })) {
              const isPdf = !!(cd.file && (/\.pdf$/i.test(cd.file.name || '') || cd.file.type === 'application/pdf'));
              this.docs.unshift({
                id: cd.id,
                name: cd.fileName || '已导入文档',
                file: isPdf ? cd.file : null,
                isPdf: isPdf,
                text: cd.text || '',
                html: (cd.info && (cd.info.mdHtml || cd.info.html)) || '',
                kind: isPdf ? 'pdf' : ((cd.info && cd.info.isMd) ? 'md' : ((cd.info && (cd.info.isDocx || cd.info.isSheet)) ? 'html' : 'text'))
              });
              if (!this.activeDocId) this.activeDocId = cd.id;
            }
          }
          const el = document.getElementById('rwStudioOverlay');
          if (el) {
            el.classList.remove('hidden');
            el.classList.toggle('is-fullscreen', !!this.isFullscreen);
          }
          const fsBtn = document.getElementById('rwStudioFullscreenBtn');
          if (fsBtn) {
            fsBtn.textContent = this.isFullscreen ? '退出全屏' : '⛶ 全屏模式';
          }
          this.render();
        },

        close: function () {
          const el = document.getElementById('rwStudioOverlay');
          if (el) {
            el.classList.add('hidden');
            el.classList.remove('is-fullscreen');
          }
          this.isFullscreen = false;
          this.selectedPassage = '';
          this.selectionRect = null;
          this.floatingReply = '';
        },

        toggle: function () {
          if (this.isOpen()) this.close();
          else this.open(this.mode || 'write');
        },

        insertImageAtCursor: function (dataUrl, fileName) {
          const ta = document.getElementById('rwContentTextarea');
          const curVal = ta ? ta.value : (this.draft.content || '');
          const start = ta && typeof ta.selectionStart === 'number' ? ta.selectionStart : curVal.length;
          const end = ta && typeof ta.selectionEnd === 'number' ? ta.selectionEnd : curVal.length;
          const imgId = 'img_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
          const safeName = String(fileName || '粘贴图片.png').replace(/[\[\]]/g, '');
          const token = '\n![' + safeName + '](' + imgId + ')\n';

          this.draft.images = (this.draft.images || []).concat([{
            id: imgId,
            name: safeName,
            dataUrl: dataUrl
          }]);
          this.draft.content = curVal.slice(0, start) + token + curVal.slice(end);
          if (typeof WriterDraftStore !== 'undefined') WriterDraftStore.saveCurrent(this.draft);
          this.render();
          UI.toast('已在光标位置插入图片：' + safeName, 'success');
        },

        handleImageFiles: function (fileList) {
          const self = this;
          const files = Array.from(fileList || []).filter(function (f) { return f && /^image\//i.test(f.type); });
          if (!files.length) return;
          files.slice(0, 6).forEach(function (file) {
            const reader = new FileReader();
            reader.onload = function () {
              const dataUrl = String(reader.result || '');
              if (!dataUrl) return;
              self.insertImageAtCursor(dataUrl, file.name || '粘贴图片.png');
            };
            reader.readAsDataURL(file);
          });
        },

        handleDocFiles: async function (fileList) {
          const files = Array.from(fileList || []);
          if (!files.length) return;
          for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const fName = String(file.name || 'document');
            const fMime = String(file.type || '');
            const isMd = fMime === 'text/markdown' || fMime === 'text/x-markdown' || /\.(md|markdown)$/i.test(fName);
            const isTxt = isMd || fMime === 'text/plain' || /\.txt$/i.test(fName);
            const isPdf = fMime === 'application/pdf' || /\.pdf$/i.test(fName);
            const isDocx = fMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || /\.docx$/i.test(fName);
            const isCsv = fMime === 'text/csv' || /\.csv$/i.test(fName);
            const isSheet = isCsv || fMime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || fMime === 'application/vnd.ms-excel' || /\.(xlsx|xls)$/i.test(fName);

            try {
              let text = '';
              let html = '';
              let kind = 'text';
              if (isPdf) {
                kind = 'pdf';
                if (typeof LocalPdfParser !== 'undefined' && LocalPdfParser.extractText) {
                  text = await LocalPdfParser.extractText(file).catch(function () { return ''; });
                }
              } else if (isTxt) {
                text = (typeof file.text === 'function' ? await file.text() : await new Response(file).text()).replace(/\r\n/g, '\n').trim();
                if (isMd && text) {
                  kind = 'md';
                  html = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(text) : '';
                }
              } else if (isDocx && window.mammoth && typeof window.mammoth.convertToHtml === 'function') {
                const ab = await file.arrayBuffer();
                const htmlRes = await window.mammoth.convertToHtml({ arrayBuffer: ab });
                const rawRes = await window.mammoth.extractRawText({ arrayBuffer: ab });
                text = String((rawRes && rawRes.value) || '').trim();
                html = (window.DOMPurify && typeof window.DOMPurify.sanitize === 'function')
                  ? window.DOMPurify.sanitize(String((htmlRes && htmlRes.value) || ''))
                  : String((htmlRes && htmlRes.value) || '');
                kind = 'html';
              } else if (isSheet && window.XLSX && typeof window.XLSX.read === 'function') {
                const wb = isCsv
                  ? window.XLSX.read(await file.text(), { type: 'string' })
                  : window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
                const esc = UI.escapeHtml.bind(UI);
                const htmlParts = [];
                const txtParts = [];
                (wb.SheetNames || []).forEach(function (sn) {
                  const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' }) || [];
                  if (!rows.length) return;
                  const rowsHtml = rows.slice(0, 300).map(function (r, rIdx) {
                    const tag = rIdx === 0 ? 'th' : 'td';
                    return '<tr>' + r.map(function (c) { return '<' + tag + '>' + esc(c) + '</' + tag + '>'; }).join('') + '</tr>';
                  }).join('');
                  htmlParts.push('<div class="sheet-section"><div class="sheet-section-header"><span>' + esc(sn) + '</span><span>' + rows.length + ' 行</span></div><div class="sheet-table-wrap"><table class="sheet-table"><tbody>' + rowsHtml + '</tbody></table></div></div>');
                  txtParts.push('### ' + sn + '\n' + rows.slice(0, 120).map(function (r) { return r.join(' | '); }).join('\n'));
                });
                html = htmlParts.join('');
                text = txtParts.join('\n\n');
                kind = 'html';
              } else {
                UI.toast('暂不支持该文件格式：' + fName, 'warn');
                continue;
              }

              const docObj = {
                id: 'rwdoc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                name: fName,
                file: isPdf ? file : null,
                isPdf: isPdf,
                text: String(text || '').slice(0, 200000),
                html: html,
                kind: kind
              };
              this.docs.unshift(docObj);
              this.activeDocId = docObj.id;
              this.selectedPassage = '';
              this.selectionRect = null;
              this.floatingReply = '';
              UI.toast('已添加到阅读侧边栏：' + fName, 'success');
            } catch (err) {
              UI.toast('解析文档失败：' + (err && err.message ? err.message : String(err)), 'error');
            }
          }
          this.mode = 'read';
          this.render();
        },

        renderPdfPagesInto: async function (containerEl, docObj) {
          if (!containerEl || !docObj || !docObj.file || !window.pdfjsLib || typeof window.pdfjsLib.getDocument !== 'function') {
            return;
          }
          const myToken = ++this.renderToken;
          const baseScale = 1.25;
          containerEl.innerHTML = '<div style="padding:24px;color:var(--text-secondary);font-size:14px;">正在渲染 PDF 页面…</div>';
          try {
            const ab = await docObj.file.arrayBuffer();
            if (myToken !== this.renderToken) return;
            const isFileProto = window.location.protocol === 'file:';
            const workerUrl = (window.AYN_CDN_ASSETS && window.AYN_CDN_ASSETS.pdfJsWorkerUrl) || '';
            if (window.pdfjsLib.GlobalWorkerOptions && !isFileProto && workerUrl) {
              window.pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
            }
            const pdfDoc = await window.pdfjsLib.getDocument({
              data: ab,
              disableWorker: isFileProto || !workerUrl,
              useSystemFonts: true
            }).promise;
            if (myToken !== this.renderToken) return;
            containerEl.innerHTML = '';

            const maxPages = Math.min(pdfDoc.numPages || 1, 35);
            for (let p = 1; p <= maxPages; p++) {
              if (myToken !== this.renderToken) return;
              const page = await pdfDoc.getPage(p);
              const vp = page.getViewport({ scale: baseScale });
              const sheetW = Math.floor(vp.width);
              const sheetH = Math.floor(vp.height);

              const sheet = document.createElement('div');
              sheet.className = 'rw-pdf-page-sheet';
              sheet.style.width = sheetW + 'px';
              sheet.style.height = sheetH + 'px';

              const canvas = document.createElement('canvas');
              canvas.width = sheetW;
              canvas.height = sheetH;
              sheet.appendChild(canvas);

              const textLayer = document.createElement('div');
              textLayer.className = 'rw-pdf-text-overlay';
              textLayer.style.width = sheetW + 'px';
              textLayer.style.height = sheetH + 'px';
              sheet.appendChild(textLayer);

              containerEl.appendChild(sheet);
              await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;

              try {
                const tc = await page.getTextContent();
                const items = Array.isArray(tc && tc.items) ? tc.items : [];
                let extractedForDoc = '';
                items.forEach(function (it) {
                  if (!it || typeof it.str !== 'string' || !it.str.trim()) return;
                  extractedForDoc += it.str + ' ';
                  const tx = window.pdfjsLib.Util.transform(vp.transform, it.transform);
                  const fontHeight = Math.hypot(tx[2], tx[3]) || 12;
                  const angle = Math.atan2(tx[1], tx[0]);
                  const span = document.createElement('span');
                  span.textContent = it.str;
                  span.style.left = tx[4] + 'px';
                  span.style.top = (tx[5] - fontHeight * 0.85) + 'px';
                  span.style.fontSize = fontHeight + 'px';
                  span.style.lineHeight = '1';
                  if (it.width && vp.scale) {
                    const targetW = it.width * vp.scale;
                    span.style.display = 'inline-block';
                    span.style.width = targetW + 'px';
                  }
                  if (Math.abs(angle) > 0.005) {
                    span.style.transform = 'rotate(' + angle + 'rad)';
                  }
                  textLayer.appendChild(span);
                });
                if (!docObj.text && extractedForDoc.trim()) {
                  docObj.text = (docObj.text + '\n' + extractedForDoc.trim()).slice(0, 200000);
                }
              } catch (_) {}
            }
            this.applyReadZoom();
          } catch (err) {
            if (myToken === this.renderToken) {
              containerEl.innerHTML = '<div class="rw-read-content">' + UI.escapeHtml(docObj.text || ('PDF 渲染失败：' + (err && err.message ? err.message : String(err)))) + '</div>';
            }
          }
        },

        applyReadZoom: function () {
          const pct = Math.max(75, Math.min(160, Number(this.scalePercent) || 100));
          this.scalePercent = pct;
          const lbl = document.getElementById('rwZoomPctLabel');
          if (lbl) lbl.textContent = pct + '%';

          const proseWrap = document.querySelector('#rwStudioBody .rw-read-prose-wrap');
          if (!proseWrap) return;
          const factor = pct / 100;
          proseWrap.style.fontSize = (17 * factor).toFixed(2) + 'px';
          proseWrap.querySelectorAll('.rw-read-content, .rw-read-content p, .rw-read-content li, .rw-read-content td, .rw-read-content th').forEach(function (node) {
            node.style.fontSize = (17 * factor).toFixed(2) + 'px';
          });
          proseWrap.querySelectorAll('.rw-pdf-page-sheet').forEach(function (sheet) {
            const baseW = parseFloat(sheet.dataset.baseW || sheet.style.width || '0') || sheet.offsetWidth;
            const baseH = parseFloat(sheet.dataset.baseH || sheet.style.height || '0') || sheet.offsetHeight;
            if (!sheet.dataset.baseW && baseW) sheet.dataset.baseW = String(baseW);
            if (!sheet.dataset.baseH && baseH) sheet.dataset.baseH = String(baseH);
            if (baseW) sheet.style.width = Math.round(baseW * factor) + 'px';
            if (baseH) sheet.style.height = Math.round(baseH * factor) + 'px';
            const cv = sheet.querySelector('canvas');
            const tl = sheet.querySelector('.rw-pdf-text-overlay');
            if (cv) {
              cv.style.width = Math.round(baseW * factor) + 'px';
              cv.style.height = Math.round(baseH * factor) + 'px';
            }
            if (tl) {
              tl.style.width = baseW + 'px';
              tl.style.height = baseH + 'px';
              tl.style.transformOrigin = '0 0';
              tl.style.transform = 'scale(' + factor.toFixed(4) + ')';
            }
          });
        },

        clearPersistentSelectionHighlight: function () {
          try {
            if (typeof CSS !== 'undefined' && CSS.highlights) {
              CSS.highlights.delete('ayn-active-selection');
            }
          } catch (_) {}
          document.querySelectorAll('#rwStudioBody mark.ayn-sel-persist').forEach(function (mk) {
            const parent = mk.parentNode;
            if (!parent) return;
            while (mk.firstChild) parent.insertBefore(mk.firstChild, mk);
            parent.removeChild(mk);
            parent.normalize();
          });
        },

        applyPersistentSelectionHighlight: function (rangeObj) {
          this.clearPersistentSelectionHighlight();
          if (!rangeObj) return;
          // 1. Modern CSS Custom Highlight API (non-invasive, survives input focus/blur cleanly!)
          try {
            if (typeof Highlight !== 'undefined' && typeof CSS !== 'undefined' && CSS.highlights) {
              const hl = new Highlight(rangeObj.cloneRange());
              CSS.highlights.set('ayn-active-selection', hl);
              return;
            }
          } catch (_) {}
          // 2. Safe single-node <mark> fallback if Custom Highlight API is unavailable
          try {
            if (rangeObj.startContainer === rangeObj.endContainer && rangeObj.startContainer.nodeType === 3) {
              const mk = document.createElement('mark');
              mk.className = 'ayn-sel-persist';
              rangeObj.surroundContents(mk);
            }
          } catch (_) {}
        },

        syncSelectionPopoverDom: function () {
          const self = this;
          const body = document.getElementById('rwStudioBody');
          if (!body) return;
          let popEl = document.getElementById('rwSelectionPopover');
          if (!this.selectedPassage) {
            this.clearPersistentSelectionHighlight();
            if (popEl) popEl.remove();
            return;
          }
          if (!popEl) {
            popEl = document.createElement('div');
            popEl.id = 'rwSelectionPopover';
            popEl.className = 'rw-selection-popover rw-selection-mini-pill';
            body.appendChild(popEl);
          } else {
            popEl.className = 'rw-selection-popover rw-selection-mini-pill';
          }

          if (this.mode === 'read') {
            popEl.innerHTML =
              '<button type="button" id="rwPopExplainBtn" class="rw-mini-sel-btn" title="解读选中内容">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/></svg>' +
                '<span>解读</span>' +
              '</button>';
          } else {
            popEl.innerHTML =
              '<button type="button" id="rwPopWriteFocusBtn" class="rw-mini-sel-icon-btn" title="已选中该段文字，可在下方直接与模型交流" aria-label="已选中该段文字，可在下方直接与模型交流">' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
              '</button>';
          }

          const footerAskEl = document.querySelector('#rwStudioBody .rw-read-footer-ask, #rwStudioBody .rw-write-composer-box');
          const footerTop = footerAskEl ? footerAskEl.getBoundingClientRect().top : (window.innerHeight - 110);
          const pillW = this.mode === 'read' ? 76 : 34;
          const pillH = 30;
          const safeBottomLimit = Math.max(78, footerTop - pillH - 8);

          if (this.selectionRect) {
            const r = this.selectionRect;
            // Anchor tightly right next to the end of the selected text (or right above/below the selection edge)
            const anchorX = (typeof r.endX === 'number' && r.endX > 0) ? r.endX : ((typeof r.right === 'number' && r.right > 0) ? r.right : r.left);
            const left = Math.max(16, Math.min(window.innerWidth - pillW - 16, Math.round(anchorX - pillW * 0.35)));
            const preferredAbove = r.top - pillH - 6;
            const preferredBelow = r.bottom + 6;
            let top;
            if (preferredAbove >= 68 && preferredAbove <= safeBottomLimit) {
              top = preferredAbove;
            } else if (preferredBelow <= safeBottomLimit) {
              top = Math.max(68, preferredBelow);
            } else {
              top = Math.max(68, safeBottomLimit);
            }
            popEl.style.left = left + 'px';
            popEl.style.top = Math.round(top) + 'px';
            popEl.style.right = 'auto';
            popEl.style.bottom = 'auto';
          } else {
            popEl.style.right = '28px';
            popEl.style.bottom = Math.max(110, Math.round(window.innerHeight - footerTop + 12)) + 'px';
            popEl.style.left = 'auto';
            popEl.style.top = 'auto';
          }

          const explainBtn = document.getElementById('rwPopExplainBtn');
          if (explainBtn) {
            explainBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
            explainBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const passage = self.selectedPassage;
              if (!passage) return;
              self.sendFloatingQuestion('请简要解读这段内容：' + passage, 'read');
            });
          }
          const writeFocusBtn = document.getElementById('rwPopWriteFocusBtn');
          if (writeFocusBtn) {
            writeFocusBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
            writeFocusBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const qInp = document.getElementById('rwWriteQuickInput');
              if (qInp) qInp.focus();
            });
          }
        },

        // Update floating AI answer bubble in-place without re-rendering writing editor
        syncFloatingBubbleDom: function () {
          const self = this;
          const body = document.getElementById('rwStudioBody');
          if (!body) return;
          let bubbleEl = document.getElementById('rwFloatingAnswerBubble');
          if (!this.floatingReply) {
            if (bubbleEl) bubbleEl.remove();
            return;
          }
          if (!bubbleEl) {
            bubbleEl = document.createElement('div');
            bubbleEl.id = 'rwFloatingAnswerBubble';
            bubbleEl.className = 'rw-floating-bubble glass-panel';
            body.appendChild(bubbleEl);
          }
          const esc = UI.escapeHtml.bind(UI);
          bubbleEl.innerHTML =
            '<div class="rw-floating-bubble-head">' +
              '<span style="font-size:13px;font-weight:700;color:var(--text-primary);">' + esc(this.floatingTitle || '✦ Ayn') + '</span>' +
              '<button type="button" id="rwCloseFloatingBubbleBtn" style="color:var(--text-muted);font-size:15px;">×</button>' +
            '</div>' +
            '<div class="rw-floating-bubble-body md-content selectable">' +
              ((typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(this.floatingReply) : esc(this.floatingReply)) +
            '</div>';

          const closeBtn = document.getElementById('rwCloseFloatingBubbleBtn');
          if (closeBtn) {
            closeBtn.addEventListener('click', function () {
              self.floatingReply = '';
              self.syncFloatingBubbleDom();
            });
          }
        },

        // Record Q&A into AppState.turns (统一纳入聊天记录)
        appendTurnToChatHistory: function (userDisplayText, assistantReplyText) {
          if (typeof AppState === 'undefined' || typeof Store === 'undefined') return;
          const nowTs = Date.now();
          const newTurns = [];
          if (userDisplayText) {
            newTurns.push({ role: 'user', text: String(userDisplayText), at: nowTs });
          }
          if (assistantReplyText) {
            newTurns.push({ role: 'assistant', text: String(assistantReplyText), at: nowTs + 1 });
          }
          if (!newTurns.length) return;
          AppState.turns = (Array.isArray(AppState.turns) ? AppState.turns : []).concat(newTurns);
          AppState.lastTurnAt = nowTs + 1;
          Store.saveTurns(AppState.turns);
          if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
          if (typeof UI !== 'undefined' && UI.updateIdleArchivePrompt) UI.updateIdleArchivePrompt();
        },

        sendFloatingQuestion: async function (questionText, modeKind) {
          const q = String(questionText || '').trim();
          const sel = String(this.selectedPassage || '').trim();
          if (!q && !sel) return;
          if (!Store.hasActiveApiKey()) { UI.toast('请先配置 API Key', 'warn'); return; }

          this.floatingTitle = modeKind === 'read' ? '✦ Ayn 伴读气泡' : '✦ Ayn 写作助手';
          this.floatingReply = '正在思考…';
          this.syncFloatingBubbleDom();

          // Never auto-upload full author text; only attach selected passage when user highlighted text
          const promptParts = [];
          if (sel) {
            promptParts.push('【选中片段】\n' + sel);
          }
          promptParts.push('【问题】\n' + (q || ('请解读选中片段：' + sel)));
          const finalPrompt = promptParts.join('\n\n');
          const historyUserText = sel
            ? ((q ? (q + '\n') : '') + '【选中片段】' + sel)
            : (q || sel);

          try {
            const active = Store.getActiveProviderConfig();
            const reply = await LLM.call({
              providerId: active.providerId,
              config: active.config,
              tier: 'fast',
              system: 'You are Ayn, a concise and insightful assistant. Respond clearly in ' + t('llmReplyLang') + '.',
              messages: [{ role: 'user', content: finalPrompt }],
              json: false,
              timeoutMs: 22000
            });
            const cleanReply = String(reply || '').trim();
            this.floatingReply = cleanReply;
            this.syncFloatingBubbleDom();
            this.appendTurnToChatHistory(historyUserText, cleanReply);
          } catch (e) {
            const errMsg = '请求失败：' + (e && e.message ? e.message : String(e));
            this.floatingReply = errMsg;
            this.syncFloatingBubbleDom();
            this.appendTurnToChatHistory(historyUserText, errMsg);
          }
        },

        buildInlineArticleFlowHtml: function (draftObj, esc) {
          const d = draftObj || { title: '', content: '', images: [] };
          const str = String(d.content || '');
          const imgMap = new Map();
          (d.images || []).forEach(function (im) { if (im && im.id) imgMap.set(im.id, im); });

          const parts = str.split(/(!\[[^\]]*\]\([^)]+\))/g);
          const usedIds = new Set();
          const chunks = parts.map(function (seg) {
            if (!seg) return '';
            const m = seg.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
            if (m && imgMap.has(m[2])) {
              const im = imgMap.get(m[2]);
              usedIds.add(im.id);
              return (
                '<div class="studio-inline-image-card" contenteditable="false">' +
                  '<img src="' + esc(im.dataUrl) + '" alt="' + esc(im.name) + '" data-rw-preview-img="' + esc(im.id) + '" />' +
                  '<div class="studio-inline-image-bar">' +
                    '<span>' + esc(im.name) + '</span>' +
                    '<button type="button" class="btn-ghost btn-danger-outline" style="min-height:26px;padding:2px 10px;font-size:12px;" data-rw-del-img="' + esc(im.id) + '">移除</button>' +
                  '</div>' +
                '</div>'
              );
            }
            return '<span class="rw-flow-text-seg">' + esc(seg) + '</span>';
          });

          (d.images || []).forEach(function (im) {
            if (im && !usedIds.has(im.id)) {
              chunks.push(
                '<div class="studio-inline-image-card" contenteditable="false">' +
                  '<img src="' + esc(im.dataUrl) + '" alt="' + esc(im.name) + '" data-rw-preview-img="' + esc(im.id) + '" />' +
                  '<div class="studio-inline-image-bar">' +
                    '<span>' + esc(im.name) + '</span>' +
                    '<button type="button" class="btn-ghost btn-danger-outline" style="min-height:26px;padding:2px 10px;font-size:12px;" data-rw-del-img="' + esc(im.id) + '">移除</button>' +
                  '</div>' +
                '</div>'
              );
            }
          });

          return chunks.filter(Boolean).join('');
        },

        render: function () {
          const self = this;
          const body = document.getElementById('rwStudioBody');
          const overlay = document.getElementById('rwStudioOverlay');
          const headerRight = document.getElementById('rwStudioHeaderRight');
          if (!body || !overlay) return;
          const actualFs = !!(this.isFullscreen && overlay.classList.contains('is-fullscreen'));
          this.isFullscreen = actualFs;
          overlay.classList.toggle('is-fullscreen', actualFs);
          const fsBtnSync = document.getElementById('rwStudioFullscreenBtn');
          if (fsBtnSync) {
            fsBtnSync.textContent = actualFs ? '退出全屏' : '⛶ 全屏模式';
          }
          overlay.querySelectorAll('[data-rw-tab]').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.dataset.rwTab === self.mode);
          });

          const esc = UI.escapeHtml.bind(UI);
          const countEl = document.getElementById('rwStudioWordCount');

          if (headerRight) {
            let zoomWrap = document.getElementById('rwHeaderZoomGroup');
            if (this.mode === 'read') {
              if (!zoomWrap) {
                zoomWrap = document.createElement('div');
                zoomWrap.id = 'rwHeaderZoomGroup';
                zoomWrap.className = 'pdf-zoom-group';
                zoomWrap.innerHTML =
                  '<button type="button" class="pdf-zoom-btn" id="rwZoomOutBtn" title="缩小">−</button>' +
                  '<span class="pdf-zoom-label" id="rwZoomPctLabel">' + this.scalePercent + '%</span>' +
                  '<button type="button" class="pdf-zoom-btn" id="rwZoomInBtn" title="放大">+</button>';
                headerRight.insertBefore(zoomWrap, headerRight.firstChild);
                document.getElementById('rwZoomOutBtn').addEventListener('click', function () {
                  self.scalePercent = Math.max(75, Number(self.scalePercent || 100) - 10);
                  self.applyReadZoom();
                });
                document.getElementById('rwZoomInBtn').addEventListener('click', function () {
                  self.scalePercent = Math.min(160, Number(self.scalePercent || 100) + 10);
                  self.applyReadZoom();
                });
              } else {
                const lbl = document.getElementById('rwZoomPctLabel');
                if (lbl) lbl.textContent = this.scalePercent + '%';
              }
            } else if (zoomWrap) {
              zoomWrap.remove();
            }
          }

          /* ---------------- Reading Mode ---------------- */
          if (this.mode === 'read') {
            const activeDoc = this.docs.find(function (d) { return d.id === self.activeDocId; }) || this.docs[0] || null;
            if (activeDoc) this.activeDocId = activeDoc.id;
            if (countEl) {
              countEl.textContent = activeDoc
                ? ((activeDoc.isPdf ? 'PDF 原版' : ((activeDoc.text || '').length + ' 字')) + ' · 共 ' + this.docs.length + ' 份')
                : ('共 ' + this.docs.length + ' 份文档');
            }

            const docListHtml = this.docs.length
              ? this.docs.map(function (doc) {
                  const isAct = activeDoc && doc.id === activeDoc.id;
                  return (
                    '<div class="rw-doc-item ' + (isAct ? 'is-active' : '') + '" data-rw-select-doc="' + esc(doc.id) + '">' +
                      '<div style="min-width:0;flex:1;">' +
                        '<div class="rw-doc-item-name">' + esc(doc.name) + '</div>' +
                        '<div class="rw-doc-item-meta">' + (doc.isPdf ? 'PDF 原版渲染' : ((doc.text || '').length + ' 字')) + '</div>' +
                      '</div>' +
                      '<button type="button" class="rw-doc-del-btn" data-rw-del-doc="' + esc(doc.id) + '" title="移除文档">×</button>' +
                    '</div>'
                  );
                }).join('')
              : '<div style="padding:18px 8px;text-align:center;font-size:13px;color:var(--text-muted);line-height:1.6;">尚未添加文档<br/>点击上方按钮导入 PDF、MD、Word、表格或 TXT</div>';

            let mainContentHtml = '';
            if (!activeDoc) {
              mainContentHtml =
                '<div class="rw-read-scroll">' +
                  '<div class="rw-read-prose-wrap" style="align-items:center;text-align:center;padding:72px 16px;">' +
                    '<h3 style="font-size:21px;font-weight:700;color:var(--text-primary);">在左侧添加文档开始沉浸阅读</h3>' +
                    '<p style="font-size:15.5px;color:var(--text-secondary);max-width:46ch;">划选段落后会将选中内容随问题一起发送；未划选时仅发送你的问题，不主动上传全文。</p>' +
                    '<button type="button" id="rwEmptyAddDocBtn" class="btn-primary" style="margin-top:6px;">+ 添加本地文档</button>' +
                  '</div>' +
                '</div>';
            } else {
              const renderedBody = activeDoc.isPdf
                ? '<div id="rwPdfPagesContainer" class="rw-pdf-pages-stack"></div>'
                : ((activeDoc.kind === 'md' || activeDoc.kind === 'html') && activeDoc.html
                  ? '<div id="rwReadContentArea" class="rw-read-content ' + (activeDoc.kind === 'md' ? 'md-content' : 'doc-rich-block') + '">' + activeDoc.html + '</div>'
                  : '<div id="rwReadContentArea" class="rw-read-content">' + esc(activeDoc.text) + '</div>');

              mainContentHtml =
                '<div class="rw-read-scroll" id="rwReadScrollContainer">' +
                  '<div class="rw-read-prose-wrap">' +
                    '<div class="rw-read-doc-title">' + esc(activeDoc.name) + '</div>' +
                    renderedBody +
                  '</div>' +
                '</div>' +
                '<div class="rw-read-footer-ask">' +
                  '<div class="rw-read-composer-box is-compact">' +
                    '<textarea id="rwReadAskTextarea" class="rw-multiline-textarea is-single-line" rows="1" placeholder="有什么想问的，在这里输入后发送…（Shift+Enter 换行）"></textarea>' +
                    '<div class="rw-composer-bottom-row">' +
                      '<span class="rw-composer-hint">Shift + Enter 换行</span>' +
                      '<button type="button" id="rwReadAskSendBtn" class="ayn-send-btn">发送</button>' +
                    '</div>' +
                  '</div>' +
                '</div>';
            }

            const allBookmarks = (typeof BookmarkStore !== 'undefined' && BookmarkStore.getAll) ? BookmarkStore.getAll() : [];
            const bStatus = this.briefingStatus || 'idle';
            const hasReadyBriefing = !!(this.briefingDocId && this.docs.some(function (d) { return d.id === self.briefingDocId; }));
            const bBadgeText = bStatus === 'loading'
              ? '搜索整理中…'
              : (hasReadyBriefing ? '可查看 · ' + allBookmarks.length + ' 源' : (allBookmarks.length + ' 源'));
            const bSubText = bStatus === 'loading'
              ? '正在检索并汇总书签信息流，请稍候（无需退出阅读）…'
              : (hasReadyBriefing
                ? '简报已生成，点击直接在当前阅读窗口查看（再次点击可刷新）'
                : '点击基于书签集合生成信息流简报，在当前窗口阅读');
            const bookmarkFeedCardHtml = allBookmarks.length > 0
              ? ('<div id="rwBookmarkFeedCard" class="rw-bm-feed-card ' + (bStatus === 'loading' ? 'is-loading' : (hasReadyBriefing ? 'is-ready' : '')) + '" role="button" tabindex="0" title="生成并在当前阅读窗口查看书签简报">' +
                  '<div class="rw-bm-feed-card-top">' +
                    '<span class="rw-bm-feed-dot"></span>' +
                    '<span class="rw-bm-feed-title">简报</span>' +
                    '<span class="rw-bm-feed-count">' + bBadgeText + '</span>' +
                  '</div>' +
                  '<div class="rw-bm-feed-sub">' + bSubText + '</div>' +
                  (hasReadyBriefing
                    ? '<div class="rw-bm-feed-actions"><button type="button" id="rwOpenBriefingBtn" class="rw-bm-mini-act">打开简报</button><button type="button" id="rwRefreshBriefingBtn" class="rw-bm-mini-act">重新搜索</button></div>'
                    : '') +
                '</div>')
              : '';

            body.innerHTML =
              '<div class="rw-read-layout">' +
                '<aside class="rw-read-sidebar">' +
                  bookmarkFeedCardHtml +
                  '<button type="button" id="rwSidebarAddDocBtn" class="btn-primary" style="width:100%;">+ 添加文档</button>' +
                  '<div class="rw-read-doc-list">' + docListHtml + '</div>' +
                '</aside>' +
                '<section class="rw-read-main">' + mainContentHtml + '</section>' +
              '</div>';

            self.syncSelectionPopoverDom();
            self.syncFloatingBubbleDom();

            if (activeDoc && activeDoc.isPdf) {
              const pdfContainer = document.getElementById('rwPdfPagesContainer');
              this.renderPdfPagesInto(pdfContainer, activeDoc);
            } else {
              this.applyReadZoom();
            }

            const triggerAddDoc = function () {
              const inp = document.getElementById('rwStudioDocInput');
              if (inp) inp.click();
            };
            const bmFeedCard = document.getElementById('rwBookmarkFeedCard');
            if (bmFeedCard) {
              const runBriefingInReader = async function (forceRefresh) {
                if (self.briefingStatus === 'loading') return;
                const existingDoc = self.briefingDocId
                  ? self.docs.find(function (d) { return d.id === self.briefingDocId; })
                  : null;
                if (existingDoc && !forceRefresh) {
                  self.activeDocId = existingDoc.id;
                  self.selectedPassage = '';
                  self.selectionRect = null;
                  self.render();
                  return;
                }
                const bms = (typeof BookmarkStore !== 'undefined' && BookmarkStore.getAll) ? BookmarkStore.getAll() : [];
                if (!bms.length) return;
                if (!Store.hasActiveApiKey()) {
                  UI.toast(t('toastNeedKeyListen'), 'warn');
                  UI.openWorkspace('model');
                  return;
                }

                self.briefingStatus = 'loading';
                const loadingDocId = 'rw_briefing_doc';
                const loadingMd = '### 正在搜索并整理书签信息流…\n\n已锁定 **' + bms.length + '** 个书签来源，正在汇总最新动态与核心要点，请稍候…';
                const loadingHtml = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(loadingMd) : loadingMd;
                const prevIdx = self.docs.findIndex(function (d) { return d.id === loadingDocId; });
                const loadingDocObj = {
                  id: loadingDocId,
                  name: '✦ 书签信息流简报（搜索中…）',
                  file: null,
                  isPdf: false,
                  text: loadingMd,
                  html: loadingHtml,
                  kind: 'md'
                };
                if (prevIdx >= 0) self.docs[prevIdx] = loadingDocObj;
                else self.docs.unshift(loadingDocObj);
                self.briefingDocId = loadingDocId;
                self.activeDocId = loadingDocId;
                self.render();

                const bmLines = bms.slice(0, 20).map(function (b, idx) {
                  return (idx + 1) + '. [' + (b.tag || '默认') + '] ' + (b.title || b.url) + ' - ' + b.url + (b.note ? ('（' + b.note + '）') : '');
                }).join('\n');
                const prompt = [
                  '请基于我当前的书签集合，检索并整理一份清晰、结构化的「书签信息流简报」（使用 Markdown 排版）：',
                  '1. 按分类标签归纳核心动态、值得关注的趋势与要点；',
                  '2. 每条附带对应书签来源名称与链接；',
                  '3. 结尾给出简短阅读建议。',
                  '',
                  bmLines
                ].join('\n');

                try {
                  const active = Store.getActiveProviderConfig();
                  const reply = await LLM.call({
                    providerId: active.providerId,
                    config: active.config,
                    tier: 'fast',
                    system: 'You are Ayn, an insightful research briefing assistant. Produce a clean, well-structured Markdown briefing in ' + t('llmReplyLang') + '.',
                    messages: [{ role: 'user', content: prompt }],
                    json: false,
                    timeoutMs: 32000
                  });
                  const mdContent = String(reply || '').trim() || '暂无可汇总的信息流内容。';
                  const renderedHtml = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(mdContent) : mdContent;
                  const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  const readyDoc = {
                    id: loadingDocId,
                    name: '✦ 书签信息流简报 (' + nowLabel + ')',
                    file: null,
                    isPdf: false,
                    text: mdContent,
                    html: renderedHtml,
                    kind: 'md'
                  };
                  const idxNow = self.docs.findIndex(function (d) { return d.id === loadingDocId; });
                  if (idxNow >= 0) self.docs[idxNow] = readyDoc;
                  else self.docs.unshift(readyDoc);
                  self.briefingStatus = 'ready';
                  self.briefingDocId = loadingDocId;
                  self.activeDocId = loadingDocId;
                  if (self.isOpen()) self.render();
                  UI.toast('简报已生成，可在当前阅读窗口查看', 'success');
                } catch (err) {
                  const errMd = '### 简报生成失败\n\n' + (err && err.message ? err.message : String(err));
                  const idxErr = self.docs.findIndex(function (d) { return d.id === loadingDocId; });
                  if (idxErr >= 0) {
                    self.docs[idxErr].name = '✦ 书签信息流简报（失败）';
                    self.docs[idxErr].text = errMd;
                    self.docs[idxErr].html = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(errMd) : errMd;
                  }
                  self.briefingStatus = 'error';
                  if (self.isOpen()) self.render();
                }
              };

              bmFeedCard.addEventListener('click', function (ev) {
                if (ev.target && ev.target.closest && ev.target.closest('#rwRefreshBriefingBtn')) {
                  ev.stopPropagation();
                  runBriefingInReader(true);
                  return;
                }
                if (ev.target && ev.target.closest && ev.target.closest('#rwOpenBriefingBtn')) {
                  ev.stopPropagation();
                  runBriefingInReader(false);
                  return;
                }
                runBriefingInReader(false);
              });
              bmFeedCard.addEventListener('keydown', function (ev) {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  runBriefingInReader(false);
                }
              });
            }
            const sideAddBtn = document.getElementById('rwSidebarAddDocBtn');
            if (sideAddBtn) sideAddBtn.addEventListener('click', triggerAddDoc);
            const emptyAddBtn = document.getElementById('rwEmptyAddDocBtn');
            if (emptyAddBtn) emptyAddBtn.addEventListener('click', triggerAddDoc);

            body.querySelectorAll('[data-rw-select-doc]').forEach(function (item) {
              item.addEventListener('click', function (ev) {
                if (ev.target && ev.target.closest && ev.target.closest('[data-rw-del-doc]')) return;
                self.activeDocId = item.dataset.rwSelectDoc;
                self.selectedPassage = '';
                self.selectionRect = null;
                self.floatingReply = '';
                self.render();
              });
            });
            body.querySelectorAll('[data-rw-del-doc]').forEach(function (btn) {
              btn.addEventListener('click', function (ev) {
                ev.stopPropagation();
                const delId = btn.dataset.rwDelDoc;
                self.docs = self.docs.filter(function (d) { return d.id !== delId; });
                if (self.activeDocId === delId) self.activeDocId = self.docs[0] ? self.docs[0].id : '';
                self.selectedPassage = '';
                self.selectionRect = null;
                self.floatingReply = '';
                self.render();
              });
            });

            // Capture selection inside document; clicking inside document without dragging clears selection,
            // while clicking outside the document (e.g. composer input) preserves selection!
            const readScroll = document.getElementById('rwReadScrollContainer');
            if (readScroll) {
              readScroll.addEventListener('mouseup', function (ev) {
                if (ev.target && ev.target.closest && ev.target.closest('#rwSelectionPopover, #rwFloatingAnswerBubble')) return;
                setTimeout(function () {
                  const selObj = window.getSelection ? window.getSelection() : null;
                  const sel = selObj ? String(selObj.toString() || '').trim() : '';
                  if (sel && sel.length >= 1) {
                    let rect = null;
                    let activeRange = null;
                    try {
                      if (selObj.rangeCount > 0) {
                        activeRange = selObj.getRangeAt(0);
                        const clientRects = activeRange.getClientRects ? Array.from(activeRange.getClientRects()).filter(r => r.width > 0 || r.height > 0) : [];
                        const lastRect = clientRects.length ? clientRects[clientRects.length - 1] : activeRange.getBoundingClientRect();
                        const br = activeRange.getBoundingClientRect();
                        if (lastRect && (lastRect.width > 0 || lastRect.height > 0)) {
                          rect = {
                            left: lastRect.left,
                            right: lastRect.right,
                            endX: lastRect.right,
                            top: br ? br.top : lastRect.top,
                            bottom: lastRect.bottom
                          };
                        }
                      }
                    } catch (_) {}
                    self.selectedPassage = sel.slice(0, 2000);
                    self.selectionRect = rect;
                    if (activeRange) self.applyPersistentSelectionHighlight(activeRange);
                    self.syncSelectionPopoverDom();
                  } else if (self.selectedPassage) {
                    self.selectedPassage = '';
                    self.selectionRect = null;
                    self.syncSelectionPopoverDom();
                  }
                }, 10);
              });
            }

            const askTa = document.getElementById('rwReadAskTextarea');
            const askSend = document.getElementById('rwReadAskSendBtn');
            const resizeAskTa = function () {
              if (!askTa) return;
              askTa.style.height = '34px';
              askTa.style.height = Math.min(110, Math.max(34, askTa.scrollHeight)) + 'px';
            };
            const submitReadAsk = function () {
              const q = String(askTa ? askTa.value : '').trim();
              if (!q && !self.selectedPassage) return;
              if (askTa) { askTa.value = ''; resizeAskTa(); }
              self.sendFloatingQuestion(q, 'read');
            };
            if (askSend) askSend.addEventListener('click', submitReadAsk);
            if (askTa) {
              askTa.addEventListener('input', resizeAskTa);
              askTa.addEventListener('keydown', function (e) {
                if (e.isComposing) return;
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submitReadAsk();
                }
              });
            }
            return;
          }

          /* ---------------- Writing Mode ---------------- */
          const d = this.draft || { title: '', content: '', images: [] };
          if (countEl) countEl.textContent = (d.content || '').length + ' 字 · ' + (d.images || []).length + ' 图';

          const hasImages = Array.isArray(d.images) && d.images.length > 0;
          const editorMainHtml = hasImages
            ? ('<div id="rwInlineRichEditor" class="rw-inline-rich-editor" contenteditable="true" data-placeholder="在这里专注写作… 插入图片后会按位置实时显示（Shift+Enter 换行）。">' +
                self.buildInlineArticleFlowHtml(d, esc) +
               '</div>' +
               '<textarea id="rwContentTextarea" class="hidden">' + esc(d.content) + '</textarea>')
            : ('<textarea id="rwContentTextarea" class="studio-writer-textarea" placeholder="在这里专注写作… 插入图片后会按位置实时显示（Shift+Enter 换行）。">' + esc(d.content) + '</textarea>');

          body.innerHTML =
            '<div class="rw-write-shell">' +
              '<div class="rw-write-scroll" id="rwWriteScrollContainer">' +
                '<div class="studio-writer-pane">' +
                  '<div class="studio-writer-toolbar">' +
                    '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                      '<button type="button" id="rwInsertImgBtn" class="btn-ghost">🖼 插入图片（支持 Cmd/Ctrl+V 贴图）</button>' +
                      '<button type="button" id="rwPolishBtn" class="btn-ghost btn-ai-accent">✦ 校对与排版</button>' +
                    '</div>' +
                    '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                      '<button type="button" id="rwExportMdBtn" class="btn-ghost">导出 MD</button>' +
                    '</div>' +
                  '</div>' +
                  '<div id="rwAiSuggestionBox" class="hidden"></div>' +
                  '<input id="rwTitleInput" type="text" class="studio-writer-title" placeholder="输入文章标题…" value="' + esc(d.title) + '" />' +
                  editorMainHtml +
                '</div>' +
              '</div>' +
              '<div class="rw-write-composer-box">' +
                '<div class="rw-write-composer-inner is-compact">' +
                  '<textarea id="rwWriteQuickInput" class="rw-multiline-textarea is-single-line" rows="1" placeholder="想向 Ayn 问什么？输入后发送将以悬浮气泡展示…（Shift+Enter 换行）"></textarea>' +
                  '<div class="rw-composer-bottom-row">' +
                    '<span class="rw-composer-hint">Shift + Enter 换行</span>' +
                    '<button type="button" id="rwWriteQuickSendBtn" class="ayn-send-btn">发送</button>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>';

          self.syncFloatingBubbleDom();

          const titleInp = document.getElementById('rwTitleInput');
          const contentTa = document.getElementById('rwContentTextarea');
          const richEditor = document.getElementById('rwInlineRichEditor');
          const writeScroll = document.getElementById('rwWriteScrollContainer');

          // Keep the bottom line comfortably visible above the composer footer when typing/wrapping
          const keepWriterBottomVisible = function () {
            if (!writeScroll) return;
            requestAnimationFrame(function () {
              writeScroll.scrollTop = Math.max(0, writeScroll.scrollHeight - writeScroll.clientHeight + 28);
            });
          };

          const syncFromRichEditor = function () {
            if (!richEditor || !contentTa) return;
            const serializeNode = function (node) {
              if (!node) return '';
              if (node.nodeType === 3) return String(node.nodeValue || '');
              if (node.nodeType !== 1) return '';
              const el = node;
              if (el.classList && el.classList.contains('studio-inline-image-card')) {
                const imgId = (el.querySelector('[data-rw-del-img]') && el.querySelector('[data-rw-del-img]').dataset.rwDelImg) || '';
                const altName = (el.querySelector('img') && el.querySelector('img').alt) || '图片';
                return imgId ? ('\n![' + altName + '](' + imgId + ')\n') : '';
              }
              const tag = (el.tagName || '').toUpperCase();
              if (tag === 'BR') return '\n';
              let out = '';
              Array.from(el.childNodes || []).forEach(function (ch) { out += serializeNode(ch); });
              if ((tag === 'DIV' || tag === 'P') && out && !out.endsWith('\n')) out += '\n';
              return out;
            };
            let rawOut = '';
            Array.from(richEditor.childNodes || []).forEach(function (ch) { rawOut += serializeNode(ch); });
            contentTa.value = rawOut.replace(/\n{3,}/g, '\n\n');
          };

          const saveDraft = function () {
            if (richEditor) syncFromRichEditor();
            self.draft.title = titleInp.value;
            self.draft.content = contentTa.value;
            if (typeof WriterDraftStore !== 'undefined') WriterDraftStore.saveCurrent(self.draft);
            if (countEl) countEl.textContent = self.draft.content.length + ' 字 · ' + (self.draft.images || []).length + ' 图';
            keepWriterBottomVisible();
          };

          titleInp.addEventListener('input', saveDraft);
          if (contentTa && !richEditor) {
            contentTa.addEventListener('input', saveDraft);
            contentTa.addEventListener('keyup', keepWriterBottomVisible);
          }
          if (richEditor) {
            richEditor.addEventListener('input', saveDraft);
            richEditor.addEventListener('keyup', keepWriterBottomVisible);
          }

          const pasteTarget = richEditor || contentTa;
          if (pasteTarget) {
            pasteTarget.addEventListener('paste', function (ev) {
              const items = ev.clipboardData && ev.clipboardData.items ? Array.from(ev.clipboardData.items) : [];
              const imgFiles = items.filter(function (it) { return it.type && it.type.indexOf('image/') === 0; }).map(function (it) { return it.getAsFile(); }).filter(Boolean);
              if (imgFiles.length) {
                ev.preventDefault();
                self.handleImageFiles(imgFiles);
              }
            });
          }

          document.getElementById('rwInsertImgBtn').addEventListener('click', function () {
            const inp = document.getElementById('rwStudioImageInput');
            if (inp) inp.click();
          });

          body.querySelectorAll('[data-rw-del-img]').forEach(function (btn) {
            btn.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              const delId = btn.dataset.rwDelImg;
              self.draft.images = (self.draft.images || []).filter(function (x) { return x.id !== delId; });
              self.draft.content = String(self.draft.content || '').replace(new RegExp('\\n*!\\[[^\\]]*\\]\\(' + delId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\)\\n*', 'g'), '\n').trim();
              if (typeof WriterDraftStore !== 'undefined') WriterDraftStore.saveCurrent(self.draft);
              self.render();
            });
          });
          body.querySelectorAll('[data-rw-preview-img]').forEach(function (imgEl) {
            imgEl.addEventListener('click', function (ev) {
              ev.stopPropagation();
              /* click-to-zoom disabled */
            });
          });

          const quickInp = document.getElementById('rwWriteQuickInput');
          const quickSend = document.getElementById('rwWriteQuickSendBtn');
          const resizeQuickTa = function () {
            if (!quickInp) return;
            quickInp.style.height = '34px';
            quickInp.style.height = Math.min(110, Math.max(34, quickInp.scrollHeight)) + 'px';
          };
          const submitWriteQuick = function () {
            const q = String(quickInp ? quickInp.value : '').trim();
            if (!q) return;
            if (quickInp) { quickInp.value = ''; resizeQuickTa(); }
            self.sendFloatingQuestion(q, 'write');
          };
          if (quickSend) quickSend.addEventListener('click', submitWriteQuick);
          if (quickInp) {
            quickInp.addEventListener('input', resizeQuickTa);
            quickInp.addEventListener('keydown', function (e) {
              if (e.isComposing) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitWriteQuick();
              }
            });
          }

          // Enable selection popover in writing mode (textarea selection or rich-editor selection)
          const writeScrollArea = document.getElementById('rwWriteScrollContainer');
          if (writeScrollArea) {
            const captureWriteSelection = function (ev) {
              if (ev && ev.target && ev.target.closest && ev.target.closest('#rwSelectionPopover, #rwFloatingAnswerBubble')) return;
              const mouseX = (ev && typeof ev.clientX === 'number' && ev.clientX > 0) ? ev.clientX : 0;
              const mouseY = (ev && typeof ev.clientY === 'number' && ev.clientY > 0) ? ev.clientY : 0;
              setTimeout(function () {
                let selText = '';
                let rect = null;
                let activeRange = null;
                if (contentTa && document.activeElement === contentTa && typeof contentTa.selectionStart === 'number') {
                  selText = String(contentTa.value || '').slice(contentTa.selectionStart, contentTa.selectionEnd).trim();
                  const br = contentTa.getBoundingClientRect();
                  if (br && selText.length >= 1) {
                    self.writeSelRange = { start: contentTa.selectionStart, end: contentTa.selectionEnd };
                    const ex = mouseX || (br.left + 48);
                    const ey = mouseY || (br.top + 32);
                    rect = { left: ex, right: ex, endX: ex, top: ey - 14, bottom: ey + 10 };
                  }
                } else {
                  const selObj = window.getSelection ? window.getSelection() : null;
                  selText = selObj ? String(selObj.toString() || '').trim() : '';
                  if (selText.length >= 1 && selObj && selObj.rangeCount > 0) {
                    try {
                      activeRange = selObj.getRangeAt(0);
                      const clientRects = activeRange.getClientRects ? Array.from(activeRange.getClientRects()).filter(r => r.width > 0 || r.height > 0) : [];
                      const lastRect = clientRects.length ? clientRects[clientRects.length - 1] : activeRange.getBoundingClientRect();
                      const br = activeRange.getBoundingClientRect();
                      if (lastRect && (lastRect.width > 0 || lastRect.height > 0)) {
                        rect = { left: lastRect.left, right: lastRect.right, endX: lastRect.right, top: br ? br.top : lastRect.top, bottom: lastRect.bottom };
                      }
                    } catch (_) {}
                  }
                }
                if (selText.length >= 1) {
                  self.selectedPassage = selText.slice(0, 2000);
                  self.selectionRect = rect;
                  if (activeRange) self.applyPersistentSelectionHighlight(activeRange);
                  self.syncSelectionPopoverDom();
                } else if (ev && ev.type === 'mouseup' && self.selectedPassage) {
                  const inEditor = ev.target && ev.target.closest && ev.target.closest('#rwContentTextarea, #rwInlineRichEditor');
                  if (inEditor) {
                    self.selectedPassage = '';
                    self.selectionRect = null;
                    self.writeSelRange = null;
                    self.syncSelectionPopoverDom();
                  }
                }
              }, 10);
            };
            writeScrollArea.addEventListener('mouseup', captureWriteSelection);
            writeScrollArea.addEventListener('keyup', captureWriteSelection);
          }

          document.getElementById('rwExportMdBtn').addEventListener('click', function () {
            const md = '# ' + (self.draft.title || '未命名文稿') + '\n\n' + (self.draft.content || '') + '\n';
            const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = (self.draft.title || 'ayn-draft').replace(/[\\/:*?"<>|]+/g, '_') + '.md';
            a.click();
            setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (_) {} }, 1200);
            UI.toast('已导出 Markdown', 'success');
          });



          document.getElementById('rwPolishBtn').addEventListener('click', async function () {
            const btn = this;
            const txt = (contentTa.value || '').trim();
            if (!txt) { UI.toast('请先写一点正文内容', 'warn'); return; }
            if (!Store.hasActiveApiKey()) { UI.toast('请先配置 API Key', 'warn'); return; }
            btn.disabled = true;
            btn.textContent = '校对中…';
            try {
              const active = Store.getActiveProviderConfig();
              const checked = await LLM.call({
                providerId: active.providerId,
                config: active.config,
                tier: 'fast',
                system: [
                  'You are a strict copy-editor and proofreader. Your ONLY job is to:',
                  '1. Fix typos, spelling errors, wrong characters, and punctuation mistakes.',
                  '2. Fix clear grammatical errors or missing/duplicated words.',
                  '3. Clean up paragraph breaks, spacing, and Markdown formatting for neat readability.',
                  'STRICT PROHIBITIONS:',
                  '- Do NOT rewrite, expand, embellish, summarize, or noticeably alter the author\'s original content, wording, voice, or ideas.',
                  '- Keep the original sentences and style intact as much as possible.',
                  'Output ONLY the corrected and neatly formatted text without any preamble or commentary.'
                ].join('\n'),
                messages: [{ role: 'user', content: txt.slice(0, 8000) }],
                json: false,
                timeoutMs: 22000
              });
              const box = document.getElementById('rwAiSuggestionBox');
              if (box && checked) {
                box.className = 'studio-ai-banner';
                box.innerHTML =
                  '<div style="font-weight:700;">✦ 校对与排版结果（仅修正错别字、语法与格式，保留原文内容）</div>' +
                  '<div style="white-space:pre-wrap;">' + esc(checked.trim()) + '</div>' +
                  '<div style="display:flex;gap:8px;">' +
                    '<button type="button" id="rwApplyPolishBtn" class="btn-primary" style="min-height:34px;padding:6px 14px;font-size:13px;">采纳替换</button>' +
                    '<button type="button" id="rwDismissPolishBtn" class="btn-ghost" style="min-height:34px;padding:6px 14px;font-size:13px;">忽略</button>' +
                  '</div>';
                document.getElementById('rwApplyPolishBtn').addEventListener('click', function () {
                  contentTa.value = checked.trim();
                  saveDraft();
                  box.className = 'hidden';
                  UI.toast('已应用校对与排版', 'success');
                });
                document.getElementById('rwDismissPolishBtn').addEventListener('click', function () {
                  box.className = 'hidden';
                });
              }
            } catch (e) {
              UI.toast('校对失败：' + (e && e.message ? e.message : String(e)), 'error');
            } finally {
              btn.disabled = false;
              btn.textContent = '✦ 校对与排版';
            }
          });
        }
      };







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
      : ((document.documentElement.getAttribute('data-theme') || 'dark') === 'mono' ? '#0a0a0a' : '#a7f3d0'));
  const favHref = (typeof window !== 'undefined' && typeof window.createBrandFaviconDataUrl === 'function')
    ? window.createBrandFaviconDataUrl(markCol)
    : '';

  if (favHref) {
    const existingFav = document.querySelector('link[rel="icon"]');
    if (!existingFav || existingFav.getAttribute('href') !== favHref) {
      document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]').forEach(function (lnk) {
        if (lnk.parentNode) lnk.parentNode.removeChild(lnk);
      });
      const linkEl = document.createElement('link');
      linkEl.id = 'aynFavicon';
      linkEl.rel = 'icon';
      linkEl.type = 'image/svg+xml';
      linkEl.href = favHref;
      if (document.head) document.head.appendChild(linkEl);
    }
    const appleIconEl = document.getElementById('aynAppleTouchIcon');
    if (appleIconEl && appleIconEl.getAttribute('href') !== favHref) {
      appleIconEl.setAttribute('href', favHref);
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
    welcomeSlot.style.width = '168px';
    welcomeSlot.style.height = '168px';
    const expectedW = getAyuniPureLogoSvg(168);
    if (expectedW && welcomeSlot.innerHTML !== expectedW) welcomeSlot.innerHTML = expectedW;
  }
  const lockSlot = document.querySelector('#lockScreenModal .brand-logo-slot, #ayuniLockLogoSlot');
  if (lockSlot) {
    lockSlot.classList.add('ayn-pure-mark');
    lockSlot.style.color = markCol;
    lockSlot.style.width = '124px';
    lockSlot.style.height = '124px';
    const expectedL = getAyuniPureLogoSvg(124);
    if (expectedL && lockSlot.innerHTML !== expectedL) lockSlot.innerHTML = expectedL;
  }

  const welcomeTitleEl = document.querySelector('#welcomeScreen .welcome-title');
  if (welcomeTitleEl) {
    welcomeTitleEl.setAttribute('data-ayn-headline', 'v2');
    const expectedWelTitle = '<span class="ayn-headline-prefix">a assistant the friend</span><span class="ayn-headline-main"><span class="welcome-ayuni-wordmark"><span class="ayuni-ayn-green">Ay</span>u<span class="ayuni-ayn-green">n</span>i</span></span>';
    if (welcomeTitleEl.innerHTML !== expectedWelTitle) {
      welcomeTitleEl.innerHTML = expectedWelTitle;
    }
  }

  document.querySelectorAll('.brand-name').forEach(function (bn) {
    if (bn.textContent !== 'AYN') {
      bn.textContent = 'AYN';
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
  window.addEventListener('load', function () { reassert(); setTimeout(reassert, 60); setTimeout(reassert, 500); }, { once: true });
})();
