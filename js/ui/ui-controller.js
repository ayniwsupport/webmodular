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

        init: function () {
          this.applySavedThemeOnBoot();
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
              const dateEl = document.getElementById('lockClockDate');
              if (dateEl) {
                const now = new Date();
                const loc = (typeof getLangConfig === 'function' && getLangConfig().locale) ? getLangConfig().locale : undefined;
                try {
                  dateEl.textContent = now.toLocaleDateString(loc, { month: 'long', day: 'numeric', weekday: 'long' });
                } catch (_) {
                  dateEl.textContent = now.toLocaleDateString();
                }
              }
            };
            updateDate();
            setInterval(updateDate, 60000);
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
      const _monoLabel = ayuniTr('topSkinMono');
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
          setText('taskResultWinShareBtn', ayuniTr('shareBtnLabel'));
          setAttr('taskResultWinShareBtn', 'title', ayuniTr('shareModalTitle'));
          const _wsSbLbl = document.querySelector('.ws-sidebar-section-label');
          if (_wsSbLbl) _wsSbLbl.textContent = ayuniTr('wsSidebarTitle');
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

          setText('welcomeSubText', ayuniTr('welTagline'));
          setText('welcomeBackBtnLabel', ayuniTr('welBackBtn'));
          setText('welcomeMobileLabel', ayuniTr('welMobileSectionLabel'));
          setText('topOpenWelcomeBtn', ayuniTr('topMenuGetMobile'));
          setAttr('topBrandHomeBtn', 'title', ayuniTr('welTopBrandTitle'));
          setText('mobOverlayTitle', ayuniTr('mobTitle'));
          setText('mobOverlayDesc', ayuniTr('mobDesc'));
          setText('msAdvancedToggleText', ayuniTr('msAdvancedToggle'));
          setText('offlineBannerText', ayuniTr('offlineBannerText'));
          setText('stageGalleryHeadline', ayuniTr('homeGalleryHeadline'));
          setText('stageFooterLocalNote', ayuniTr('homeFooterLocalNote'));
          setText('stageFooterGetAppBtn', ayuniTr('homeFooterGetApp'));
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

          setText('topLockNowBtn', t('lockBtn'));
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
          setText('lockFooterGetAppBtn', ayuniTr('homeFooterGetApp'));
          setText('wsVoiceLockedTag', t('voiceLockedTag'));
          setText('wsVoiceLockedNotice', t('voiceLockedNotice'));

          // 同步补充静态 HTML 元素、动态菜单、任务浮窗、上传按钮、工作台面包屑、读写工作室与外观抽屉多语言
          setAttr('mobileProviderTaskBtn', 'title', t('mobileProviderTaskTitle'));
          setAttr('enterSilentTextBtn', 'title', t('enterSilentTextTitle'));
          setAttr('textSessionCapsule', 'aria-label', t('textSessionCapsuleAria'));
          setAttr('textSessionInput', 'placeholder', t('textInputPlaceholder'));
          setText('composerRwBtnLabel', t('composerRwBtn'));
          setAttr('composerEnterWorkHoldBtn', 'title', t('composerRwTitle'));
          setText('composerShiftEnterHint', t('composerShiftEnterHint'));
          setText('vaultTopicAllOpt', t('vaultTopicAll'));
          setText('bmTagAllOpt', t('bmAllTags'));
          setText('summaryExportPdfBtn', t('summaryExportPdfBtn'));
          setText('confirmTitle', t('confirmDefaultTitle'));
          setText('globalLoadingText', t('loadingArchiveManual'));
          setText('globalLoadingSub', t('loadingArchiveSub'));
          setText('taskResultWinImportDocBtn', t('taskQuoteToDocsBtn'));
          setAttr('taskResultWinImportDocBtn', 'title', t('taskQuoteToDocsBtn'));
          setAttr('pdfReaderModal', 'aria-label', t('pdfReaderAria'));
          setAttr('pdfZoomCluster', 'aria-label', t('pdfZoomAria'));
          setAttr('pdfFsSelectionBubble', 'aria-label', t('pdfFsSelAria'));
          setAttr('pdfFsReplyBubble', 'aria-label', t('pdfFsReplyAria'));
          setAttr('pdfFsTextBar', 'aria-label', t('pdfFsBarAria'));
          setAttr('pdfFsTextInput', 'placeholder', t('pdfFsInputPlaceholder'));
          setAttr('imageLightboxModal', 'aria-label', t('imgLightboxAria'));
          setText('taskTabTasksBtn', t('taskTabTasks'));
          setText('taskTabLogBtn', t('taskTabLog'));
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
          if (typeof this.renderServicesTab === 'function') this.renderServicesTab();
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

            const isZh = (typeof getLangCode === 'function' && String(getLangCode()).toLowerCase().indexOf('zh') === 0);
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
          const isZh = (typeof getLangCode === 'function' && String(getLangCode()).toLowerCase().indexOf('zh') === 0);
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
            el.style.zIndex = '9999';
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

        setPersonaCaption: function (text, ttlMs, opts) {
          const el = document.getElementById('personaBubble');
          if (!el) return;
          const self = this;
          clearTimeout(this._captionTimer);
          clearTimeout(this._bubbleDissolveTimer);
          const clean = String(text || '').trim();
          if (!clean) {
            el.classList.remove('show');
            el.onclick = null;
            this._bubbleDissolveTimer = setTimeout(function () {
              if (!el.classList.contains('show')) {
                el.classList.remove('is-text-reply', 'is-pinned-pos', 'is-fixed-narrow');
                el.style.top = '';
                el.style.bottom = '';
              }
            }, 580);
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

          const _topPersonaTagEl = document.getElementById('topPersonaTag');
          if (_topPersonaTagEl) _topPersonaTagEl.textContent = getPersonaMeta().label;
        },


        enterVoiceSessionMode: function () {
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
            this.toast(ayuniTr('toastLockedVoiceMode'), 'warn');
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

        updateChatHistoryBadge: function () {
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
            const isLive = inVoice || inText || (Array.isArray(AppState.turns) && AppState.turns.length > 0 && AppState.sessionInputMode !== 'none');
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
          const galleryHeadline = document.getElementById('stageGalleryHeadline');
          if (galleryHeadline) {
            galleryHeadline.classList.toggle('hidden', inLockedSession);
          }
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
            uploadBtnEl.classList.toggle('hidden', !(isTextLocked || isVoiceLocked || AppState.workMode));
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
          if (upBtn) {
            const _showUp = !!(AppState.textMode || AppState.sessionInputMode === 'text' || AppState.sessionInputMode === 'voice' || AppState.workMode);
            upBtn.classList.toggle('hidden', !_showUp);
          }
        },

        updateIdleArchivePrompt: function () {
          if (typeof StageTaskSlot !== 'undefined') StageTaskSlot.sync(Date.now());
          const wrap = document.getElementById('stopArchiveWrap');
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
          const cur = document.documentElement.getAttribute('data-theme') || 'mono';
          document.querySelectorAll('#welcomeSkinSwitcher [data-wel-theme]').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.getAttribute('data-wel-theme') === cur);
          });
        },

        renderWelcomeDownloads: function () {
          const self = this;
          const sec = document.getElementById('welcomeDownloadSection');
          const row = document.getElementById('welcomeDownloadRow');
          const mobBox = document.getElementById('mobDownloadBtns');
          const dlEnabled = (typeof AyuniDownloadConfig !== 'undefined' && AyuniDownloadConfig.isEnabled());

          if (sec) sec.classList.toggle('hidden', !dlEnabled);
          if (!dlEnabled) {
            if (mobBox) mobBox.innerHTML = '';
            return;
          }

          const ios = AyuniDownloadConfig.getPlatform('ios');
          const andr = AyuniDownloadConfig.getPlatform('android');
          const esc = this.escapeHtml.bind(this);

          const appleSvg = '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.67-.81 1.12-1.94 1-3.08-.96.04-2.13.64-2.82 1.45-.61.7-.115 1.85-1.01 2.97 1.07.08 2.16-.54 2.83-1.34z"/></svg>';
          const androidSvg = '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24a11.46 11.46 0 0 0-8.94 0L5.65 5.67c-.19-.28-.54-.37-.83-.22-.3.16-.42.54-.26.85l1.84 3.18C4.09 10.97 2.5 13.5 2.5 16.5h19c0-3-1.59-5.53-3.9-7.02zM8.5 14a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm7 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/></svg>';

          function subFor(p, defaultKey) {
            if (!p) return '';
            if (p.status === 'coming_soon') return ayuniTr('welComingSoon');
            if (p.status === 'testflight') return ayuniTr('welTestFlight');
            return ayuniTr(defaultKey);
          }

          if (row) {
            const btns = [];
            if (ios) {
              btns.push(
                '<button type="button" class="welcome-dl-btn" data-wel-dl="ios">' +
                  appleSvg +
                  '<span class="welcome-dl-copy"><strong>' + esc(ayuniTr('welIosTitle')) + '</strong><small>' + esc(subFor(ios, 'welIosSub')) + '</small></span>' +
                '</button>'
              );
            }
            if (andr) {
              btns.push(
                '<button type="button" class="welcome-dl-btn" data-wel-dl="android">' +
                  androidSvg +
                  '<span class="welcome-dl-copy"><strong>' + esc(ayuniTr('welAndroidTitle')) + '</strong><small>' + esc(subFor(andr, 'welAndroidSub')) + '</small></span>' +
                '</button>'
              );
            }
            row.innerHTML = btns.join('');

            row.querySelectorAll('[data-wel-dl]').forEach(function (btn) {
              btn.addEventListener('click', function () {
                const pid = btn.getAttribute('data-wel-dl');
                const pCfg = AyuniDownloadConfig.getPlatform(pid);
                if (!pCfg) return;
                if (pCfg.status === 'coming_soon' || !pCfg.url) {
                  self.toast(ayuniTr('welComingSoonToast'), 'info');
                  return;
                }
                const pop = document.getElementById('welcomeQrPopover');
                const qrCanvas = document.getElementById('welcomeQrCanvas');
                const qrTitle = document.getElementById('welcomeQrTitle');
                const qrSub = document.getElementById('welcomeQrSub');
                const qrLink = document.getElementById('welcomeQrDirectLink');
                if (!pop) {
                  window.open(pCfg.url, '_blank', 'noopener,noreferrer');
                  return;
                }
                const pName = pid === 'ios' ? 'iOS' : 'Android';
                if (qrTitle) qrTitle.textContent = ayuniTr('welScanTitle', { platform: pName });
                if (qrSub) qrSub.textContent = ayuniTr('welScanSub');
                if (qrLink) {
                  qrLink.href = pCfg.url;
                  qrLink.textContent = ayuniTr('welDirectOpen');
                }
                if (qrCanvas && window.AyuniMiniQR && typeof window.AyuniMiniQR.drawToCanvas === 'function') {
                  window.AyuniMiniQR.drawToCanvas(qrCanvas, pCfg.url, 168);
                }
                pop.classList.remove('hidden');
              });
            });
          }

          if (mobBox) {
            const mBtns = [];
            if (ios) {
              const isSoon = ios.status === 'coming_soon' || !ios.url;
              mBtns.push(isSoon
                ? '<button type="button" class="btn-primary mob-dl-btn" disabled style="opacity:0.65;">' + appleSvg + '<span>' + esc(ayuniTr('mobIosBtn')) + ' · ' + esc(ayuniTr('welComingSoon')) + '</span></button>'
                : '<a class="btn-primary mob-dl-btn" href="' + esc(ios.url) + '" target="_blank" rel="noopener noreferrer">' + appleSvg + '<span>' + esc(ayuniTr('mobIosBtn')) + '</span></a>'
              );
            }
            if (andr) {
              const isSoon = andr.status === 'coming_soon' || !andr.url;
              mBtns.push(isSoon
                ? '<button type="button" class="btn-ghost mob-dl-btn" disabled style="opacity:0.65;">' + androidSvg + '<span>' + esc(ayuniTr('mobAndroidBtn')) + ' · ' + esc(ayuniTr('welComingSoon')) + '</span></button>'
                : '<a class="btn-ghost mob-dl-btn" href="' + esc(andr.url) + '" target="_blank" rel="noopener noreferrer">' + androidSvg + '<span>' + esc(ayuniTr('mobAndroidBtn')) + '</span></a>'
              );
            }
            mobBox.innerHTML = mBtns.join('');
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
              { id: 'mono',  label: ayuniTr('ob2SkinMono'),  bg: '#f6f5f2', fg: '#141413', border: 'rgba(20,20,19,0.14)' },
              { id: 'light', label: ayuniTr('ob2SkinLight'), bg: '#eef5f1', fg: '#0b7f58', border: 'rgba(11,127,88,0.22)' },
              { id: 'dark',  label: ayuniTr('ob2SkinDark'),  bg: '#0c141c', fg: '#34d399', border: 'rgba(52,211,153,0.26)' }
            ];
            const logoSvg = function (col) {
              return '<svg width="40" height="40" viewBox="0 0 128 128" fill="none" aria-hidden="true">' +
                '<path d="M 34.54 45.11 A 32.0 33.0 0 0 1 93.46 45.11" stroke="' + col + '" stroke-width="4.6" stroke-linecap="round"/>' +
                '<ellipse cx="51" cy="71" rx="4.5" ry="8.0" transform="rotate(-14 51 71)" fill="' + col + '"/>' +
                '<ellipse cx="77" cy="71" rx="4.5" ry="8.0" transform="rotate(14 77 71)" fill="' + col + '"/>' +
              '</svg>';
            };
            const cardsHtml = skins.map(function (sk) {
              const active = sk.id === curTheme;
              const txtCol = sk.id === 'dark' ? '#edf5f2' : '#141413';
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

          const providerBtns = Object.values(PROVIDERS_META).map(function (m) {
            return '<button type="button" class="ms-provider-btn ' + (m.id === pId ? 'is-active' : '') + '" data-ob-provider="' + m.id + '"><span class="provider-logo-icon">' + getProviderLogoSvg(m.id, 15) + '</span><span>' + m.shortName + '</span></button>';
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
            '<div class="provider-tabs" id="obProviderTabs">' + providerBtns + '</div>' +
            '<div style="display:flex;flex-direction:column;gap:12px;">' +
              (isNoKey
                ? ('<div style="font-size:12.5px;color:var(--text-secondary);padding:10px 12px;border-radius:12px;background:var(--control-bg);border:1px solid var(--glass-border);">' + esc(ayuniTr('ob2OllamaHint')) + '</div>' +
                   '<input id="obKeyInput" type="hidden" value="' + esc(cfg.apiKey) + '" />')
                : ('<div>' +
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;flex-wrap:wrap;">' +
                      '<label style="font-size:12px;color:var(--text-secondary);">' + esc(t('obKeyLabel', { name: meta.shortName })) + '</label>' +
                      '<span style="font-size:11.5px;color:var(--text-muted);">' + esc(ayuniTr('ob2DefaultModelNote', { model: cfg.model || meta.defaultModel })) + '</span>' +
                    '</div>' +
                    '<input id="obKeyInput" type="text" class="field-input masked-pwd-input" value="' + esc(cfg.apiKey) + '" placeholder="' + esc(meta.keyPlaceholder) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" />' +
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
            vault: { title: t('wsMetaVaultTitle'), sub: t('wsMetaVaultSub') },
            bookmarks: { title: t('wsMetaBookmarksTitle'), sub: t('wsMetaBookmarksSub') },
            services: { title: t('wsMetaServicesTitle'), sub: t('wsMetaServicesSub') },
            voice: { title: t('wsMetaVoiceTitle'), sub: t('wsMetaVoiceSub') },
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
          ['vault', 'schedule', 'bookmarks', 'services', 'voice', 'model', 'logs'].forEach(function (id) {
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
            '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
            '<button type="button" id="vaultExportCardDocBtn" class="btn-ghost" style="border-color:var(--sky-border);color:var(--text-sky);">' + this.escapeHtml(/^zh/i.test(String(getLangCode() || '')) ? '导出 MD' : 'Export MD') + '</button>' +
            '<button type="button" id="vaultDeleteCardBtn" class="btn-ghost btn-danger-outline">' + this.escapeHtml(t('vaultDeleteBtn')) + '</button>' +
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

          this.renderStateUI();
        },

        /* ---------- Tab 3: 模型与密钥 ---------- */
        renderModelTab: function () {
          const self = this;
          const activeId = AppState.settings.activeProvider || 'gemini';
          const tabsEl = document.getElementById('msProviderTabs');
          tabsEl.innerHTML = Object.values(PROVIDERS_META).map(function (m) {
            const hasK = !!(m.noKeyRequired || ((AppState.providers[m.id] && AppState.providers[m.id].apiKey) || '').trim());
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
          const sumPill = document.getElementById('msActiveModelSummary');
          if (sumPill) {
            sumPill.textContent = ayuniTr('msDefaultModelBadge', { model: cfg.model || meta.defaultModel });
          }
          const advDet = document.getElementById('msAdvancedDetails');
          if (advDet && activeId === 'ollama') {
            advDet.open = true;
          }
          const descEl = document.getElementById('msProviderDesc');
          if (descEl) {
            descEl.textContent = pInfo.desc;
            const oldFetchBtn = document.getElementById('msOllamaFetchModelsBtn');
            if (oldFetchBtn) oldFetchBtn.remove();
            if (activeId === 'ollama' && typeof LLM !== 'undefined' && LLM.fetchOllamaModels) {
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
                    const merged = Array.from(new Set(models.concat(meta.presets || []))).slice(0, 12);
                    PROVIDERS_META.ollama.presets = merged;
                    PROVIDERS_META.ollama.fastPresets = merged.slice(0, 6);
                    PROVIDERS_META.ollama.slowPresets = merged.slice(0, 6);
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
          const hasKey = !!((meta && meta.noKeyRequired) || (cfg.apiKey && cfg.apiKey.trim()));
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
              const labelName = turn.pdfFileName || turn.text || 'document';
              const extMatch = String(labelName).match(/\.([a-z0-9]+)$/i);
              const badgeExt = extMatch ? extMatch[1].toUpperCase().slice(0, 5) : 'DOC';
              const charsTag = turn.pdfChars ? (' · ' + ayuniTr('summaryCharsUnit', { n: turn.pdfChars })) : '';
              return (
                '<div class="msg-row is-user">' +
                '<button type="button" class="summary-pdf-tag" data-summary-open-pdf="' + self.escapeHtml(turn.pdfDocId) + '">' +
                '<span class="summary-pdf-pill">' + self.escapeHtml(badgeExt) + '</span>' +
                '<span>' + self.escapeHtml(labelName + charsTag) + '</span>' +
                '<span style="font-size:11px;color:var(--text-sky);">' + self.escapeHtml(ayuniTr('summaryReopenReader')) + '</span>' +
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
              if (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.openDocById === 'function') {
                UnifiedStudio.openDocById(targetDocId);
              } else if (typeof UnifiedStudio !== 'undefined' && typeof UnifiedStudio.open === 'function') {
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
              TaskBrain.openDrawer(targetTaskId);
            });
          });

          const exportPdfBtn = document.getElementById('summaryExportPdfBtn');
          if (exportPdfBtn) {
            const _isZh = /^zh/i.test(String(getLangCode() || ''));
            exportPdfBtn.textContent = _isZh ? '导出 MD' : 'Export MD';
            const _hasAnyTurns = Array.isArray(AppState.turns) && AppState.turns.length > 0;
            exportPdfBtn.classList.toggle('hidden', !_hasAnyTurns);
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
          const welQrPop = document.getElementById('welcomeQrPopover');
          const welQrClose = document.getElementById('welcomeQrCloseBtn');
          if (welQrClose && welQrPop) {
            welQrClose.addEventListener('click', function () {
              welQrPop.classList.add('hidden');
            });
          }
          if (welQrPop) {
            welQrPop.addEventListener('click', function (ev) {
              if (ev.target === welQrPop) welQrPop.classList.add('hidden');
            });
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
          const topWelMenuBtn = document.getElementById('topOpenWelcomeBtn');
          if (topWelMenuBtn) {
            topWelMenuBtn.addEventListener('click', function () {
              const pop = document.getElementById('topMorePopover');
              if (pop) pop.classList.add('hidden');
              self.openWelcome(true);
            });
          }
          const stageFooterAppBtn = document.getElementById('stageFooterGetAppBtn');
          const stageFooterAppDot = document.getElementById('stageFooterAppDot');
          if (stageFooterAppBtn) {
            const dlOn = (typeof AyuniDownloadConfig === 'undefined') ? true : AyuniDownloadConfig.isEnabled();
            stageFooterAppBtn.classList.toggle('hidden', !dlOn);
            if (stageFooterAppDot) stageFooterAppDot.classList.toggle('hidden', !dlOn);
            stageFooterAppBtn.addEventListener('click', function () {
              self.openWelcome(true);
            });
          }
          const lockFooterAppBtn = document.getElementById('lockFooterGetAppBtn');
          const lockFooterDlDot = document.getElementById('lockFooterDlDot');
          if (lockFooterAppBtn) {
            const dlOn = (typeof AyuniDownloadConfig === 'undefined') ? true : AyuniDownloadConfig.isEnabled();
            lockFooterAppBtn.classList.toggle('hidden', !dlOn);
            if (lockFooterDlDot) lockFooterDlDot.classList.toggle('hidden', !dlOn);
            lockFooterAppBtn.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              self.openWelcome(true);
            });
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
                const _isZhDoc = /^zh/i.test(String(getLangCode() || ''));
                const _docCnt = (typeof SessionDocStore !== 'undefined' && SessionDocStore.getAll) ? SessionDocStore.getAll().length : 1;
                UI.toast(_isZhDoc ? ('已载入「' + docEntry.fileName + '」（当前会话共 ' + _docCnt + ' 份文档），可直接提问或在对话记录中点击阅读') : ('Loaded "' + docEntry.fileName + '" (' + _docCnt + ' doc(s) in session). Ask anytime or open from chat history.'), 'success');
                const _inpFocus = document.getElementById('textSessionInput');
                if (_inpFocus) { try { _inpFocus.focus(); } catch (_) {} }
              } catch (err) {
                const msg = err && err.message ? err.message : String(err);
                Logger.error('pdf', 'PDF 解析异常', { file: file.name, error: msg });
                UI.toast(msg, 'error');
              }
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
            ta.rows = 2;
            ta.placeholder = textSessInput.placeholder || ayuniTr('textInputPlaceholderFallback');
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
            enterWorkBtn.title = t('composerRwTitle');
            enterWorkBtn.innerHTML =
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>' +
              '<span id="composerRwBtnLabel">' + this.escapeHtml(t('composerRwBtn')) + '</span>';
            leftGrp.appendChild(enterWorkBtn);

            const shortcutTip = document.createElement('span');
            shortcutTip.id = 'composerShiftEnterHint';
            shortcutTip.className = 'composer-shortcut-hint';
            shortcutTip.textContent = t('composerShiftEnterHint');
            rightGrp.appendChild(shortcutTip);
            if (textSessSend) rightGrp.appendChild(textSessSend);

            bottomBar.appendChild(leftGrp);
            bottomBar.appendChild(rightGrp);
            textSessCapsule.appendChild(textSessInput);
            textSessCapsule.appendChild(bottomBar);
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
                  UI.toast(ayuniTr('bmBatchImportedToast', { n: cnt }), 'success');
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
              if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                submitPdfTextQuestion();
              }
            });
          }

          const stageUploadBtn = document.getElementById('stageUploadDocBtn');
          if (stageUploadBtn) {
            stageUploadBtn.addEventListener('click', function () {
              if (!Store.hasActiveApiKey()) {
                UI.toast(t('toastNeedKeyListen'), 'warn');
                self.openWorkspace('model');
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
                  if (!key) continue;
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
                      if (!k) return;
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

            const activeMetaForSave = PROVIDERS_META[pId] || {};
            if (!keyVal && !activeMetaForSave.noKeyRequired) {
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

            exportNow: async function (customTurns, customOpts) {
              const opts = customOpts || {};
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
                  const _isZhBadge = /^zh/i.test(String(getLangCode() || ''));
                  TaskBrain.openDocumentWindow({
                    title: docTitle,
                    markdown: finalMd,
                    badge: _isZhBadge ? '对话成稿' : 'Document',
                    createdAt: opts.createdAt || Date.now(),
                    filePrefix: 'Ayuni-doc'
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
              } catch (err) {
                const msg = err && err.message ? err.message : String(err);
                Logger.error('pdf', '导出文档失败', { error: msg });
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
                if (typeof SessionDocStore !== 'undefined' && SessionDocStore.clear) SessionDocStore.clear();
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
    welcomeSlot.style.width = '104px';
    welcomeSlot.style.height = '104px';
    const expectedW = getAyuniPureLogoSvg(104);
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
    const expectedWelTitle = '<span class="welcome-ayuni-wordmark"><span class="ayuni-ayn-green">Ay</span>u<span class="ayuni-ayn-green">n</span>i</span>';
    if (welcomeTitleEl.innerHTML !== expectedWelTitle) {
      welcomeTitleEl.innerHTML = expectedWelTitle;
    }
  }

  document.querySelectorAll('.brand-name').forEach(function (bn) {
    const expectedBrandHtml = '<span class="ayuni-ayn-green">Ay</span>u<span class="ayuni-ayn-green">n</span>i';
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
  window.addEventListener('load', function () { reassert(); setTimeout(reassert, 60); setTimeout(reassert, 500); }, { once: true });
})();
