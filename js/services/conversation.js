'use strict';

/* ============================================================================
       * 11. 全双工对话状态机、API Key 门禁与 20 秒 / 5 分钟归档管理
       * ============================================================================ */
      let orb = null;
      let welcomeOrb = null;
      let lockOrb = null;
      let pdfReaderOrb = null;
      const tts = new SpeechSpeaker();

      const ECHO_HP_TEXT = {
        'zh-CN': '我戴着耳机（外放时请关闭，回声防护会更严格）',
        'zh-TW': '我戴著耳機（外放時請關閉，回音防護會更嚴格）',
        'en-US': 'I am wearing headphones (turn off for speakers: stricter echo protection)',
        'ja-JP': 'ヘッドホン使用中（スピーカー時はオフ：エコー対策を強化）',
        'ko-KR': '헤드폰 사용 중 (스피커 사용 시 끄기: 에코 방지 강화)',
        'fr-FR': 'Je porte un casque (désactiver avec haut-parleurs : anti-écho renforcé)',
        'es-ES': 'Uso auriculares (desactivar con altavoces: antieco más estricto)'
      };
      // 外放回声电平门限：播报期持续估计回声底噪，只有明显高于底噪的人声才允许触发打断
      // 识别故障诊断：把 Chrome 返回的错误码翻译成可操作的提示
      function diagText(code) {
        const map = {
          'network': t('diagNetwork'),
          'audio-capture': t('diagAudioCapture'),
          'silent-mic': t('diagSilentMic')
        };
        return map[code] || t('diagFallback', { code: code });
      }
      // 麦克风电平明显有人声，却长时间没有任何识别结果 → 提示排查
      const SttWatch = {
        since: 0, loud: 0, warnedAt: 0,
        feed: function (lv) {
          const now = Date.now();
          if (!AppState.settings.alwaysListen || !stt.active || AppState.convState === 'speaking' || AppState.convState === 'thinking') {
            this.since = 0; this.loud = 0; return;
          }
          if (!this.since) this.since = now;
          if (stt.lastResultAt && stt.lastResultAt > this.since) { this.since = stt.lastResultAt; this.loud = 0; }
          if (lv > 0.18) this.loud++;
          if (now - this.since > 15000 && this.loud > 40 && now - this.warnedAt > 120000) {
            this.warnedAt = now;
            this.since = now; this.loud = 0;
            Logger.warn('stt', '麦克风有人声但长时间无识别结果', { lastResultAt: stt.lastResultAt || 0, failCount: stt.failCount });
            UI.toast(diagText('silent-mic'), 'error');
          }
        }
      };

      const EchoGuard = {
        samples: [],
        base: 0,
        feed: function (lv) {
          const now = Date.now();
          this.samples.push([now, lv]);
          while (this.samples.length && now - this.samples[0][0] > 2500) this.samples.shift();
          if (AppState.convState === 'speaking') {
            this.base = this.base ? this.base * 0.996 + lv * 0.004 : lv;
          } else {
            this.base = 0;
          }
        },
        reset: function () { this.samples = []; this.base = 0; },
        peak: function (ms) {
          const now = Date.now();
          let p = 0;
          for (let i = 0; i < this.samples.length; i++) {
            if (now - this.samples[i][0] <= ms && this.samples[i][1] > p) p = this.samples[i][1];
          }
          return p;
        },
        userLikely: function () {
          const p = this.peak(4500);
          const thr = Math.min(0.45, Math.max(this.base * 1.6, this.base + 0.1, 0.08));
          const ok = p > thr;
          Logger.debug('conv', '回声电平门限判定', { peak: Number(p.toFixed(3)), base: Number(this.base.toFixed(3)), thr: Number(thr.toFixed(3)), pass: ok });
          return ok;
        }
      };

      const meter = new MicLevelMeter(function (lv) {
        EchoGuard.feed(lv);
        SttWatch.feed(lv);
        AppState.micLevel = lv;
        const obBar = document.getElementById('obMicMeterFill');
        if (obBar) obBar.style.width = Math.round(lv * 100) + '%';
      });

      const stt = new SpeechRecognizer({
        onSpeechStart: function () {
          if (!Store.hasActiveApiKey()) return;
          if (AppState.workMode && AppState.convState === 'speaking') return;
          if (AppState.convState === 'idle') {
            Conversation.setState('listening');
          } else if (AppState.convState === 'speaking' && AppState.settings.headphones) {
            Conversation.enterSpeakingThinking(0);
          }
        },
        onInterim: function (text) {
          const obModal = document.getElementById('onboardingModal');
          if (obModal && !obModal.classList.contains('hidden')) {
            const obHeard = document.getElementById('obHeardBox');
            if (obHeard) obHeard.textContent = text ? t('obHeardInterim', { text: text }) : t('obMicSampleSay');
            return;
          }
          if (!Store.hasActiveApiKey()) return;
          if (AppState.workMode && AppState.convState === 'speaking') return;
          Conversation.handleInterim(text);
        },
        onFinal: function (text) {
          const obModal = document.getElementById('onboardingModal');
          if (obModal && !obModal.classList.contains('hidden')) {
            const obHeard = document.getElementById('obHeardBox');
            if (obHeard) obHeard.textContent = t('obHeardFinal', { text: text });
            return;
          }
          if (!Store.hasActiveApiKey()) {
            Conversation.enforceApiKeyGate();
            return;
          }
          if (AppState.workMode && AppState.convState === 'speaking') {
            Logger.debug('conv', '工作模式播报中忽略麦克风输入（防回声）', { heard: String(text || '').slice(0, 32) });
            return;
          }
          Conversation.handleUserSpeech(text);
        },
        onError: function (msg) {
          UI.toast(msg, 'warn');
        },
        onFatalStop: function (reason) {
          Logger.warn('conv', '语音识别异常中止，同步切换为暂停状态', { reason: reason });
          Conversation.applyAlwaysListen(false, false);
        }
      });

      const Conversation = {
        setState: function (next) {
          if (AppState.convState !== next) {
            Logger.debug('conv', '状态切换', { from: AppState.convState, to: next });
          }
          AppState.convState = next;
          if (orb) orb.setState(next);
          if (pdfReaderOrb) pdfReaderOrb.setState(next);
          UI.renderStateUI();
        },

        normalizeShort: function (text) {
          return String(text || '').toLowerCase().replace(/[，。！？、,.!?；;：:""''「」『』\s]/g, '').trim();
        },

        _interimEval: { speakId: 0, inFlight: false, lastLen: 0, timer: 0, handledAction: '', handledAt: 0 },

        resetInterimEval: function (keepHandled) {
          clearTimeout(this._interimEval.timer);
          this._interimEval.timer = 0;
          this._interimEval.inFlight = false;
          this._interimEval.lastLen = 0;
          this._interimEval.speakId = AppState.speakId;
          if (!keepHandled) {
            this._interimEval.handledAction = '';
            this._interimEval.handledAt = 0;
          }
        },

        // 计算识别文本与 Ayn 正在/刚刚播报台词的重合度，超过 50% 判定为回声并丢弃
        // 回声参照只取“刚播出的最近 3 句”：整段任务结果很长，用全文比对会把用户的插话误判成回声
        pushEchoRef: function (sentence) {
          const a = AppState.echoRefs || (AppState.echoRefs = []);
          a.push(String(sentence || ''));
          if (a.length > 3) a.shift();
        },
        echoRefText: function () {
          const a = AppState.echoRefs || [];
          if (a.length) return a.join(' ');
          return String(AppState.lastSpokenReply || '').slice(-120);
        },

        calcEchoOverlap: function (heardText, refText) {
          const h = this.normalizeShort(heardText);
          const r = this.normalizeShort(refText);
          if (!h || !r) return 0;
          if (r.indexOf(h) !== -1) return 1;

          // 按字符频率计算识别文本中有多少比例落在播报台词内（兼容中英文与部分漏字/错字）
          const refCounts = {};
          for (let i = 0; i < r.length; i++) {
            const ch = r[i];
            refCounts[ch] = (refCounts[ch] || 0) + 1;
          }
          let matchedChars = 0;
          for (let i = 0; i < h.length; i++) {
            const ch = h[i];
            if (refCounts[ch] > 0) {
              matchedChars++;
              refCounts[ch]--;
            }
          }
          const charRatio = matchedChars / h.length;

          // 若长度 >= 2，再结合 2-gram 连续片段重合率，避免纯单字巧合误杀
          if (h.length >= 2 && r.length >= 2) {
            const refBigrams = new Set();
            for (let i = 0; i < r.length - 1; i++) {
              refBigrams.add(r.slice(i, i + 2));
            }
            let bigramHits = 0;
            const totalBigrams = h.length - 1;
            for (let i = 0; i < totalBigrams; i++) {
              if (refBigrams.has(h.slice(i, i + 2))) bigramHits++;
            }
            const bigramRatio = bigramHits / totalBigrams;
            // 参照文本远长于识别文本时，字符重合只是常用字巧合，不计入
            const charPart = r.length <= h.length * 2.5 ? charRatio * 0.85 : 0;
            return Math.max(bigramRatio, charPart, this.fuzzyRatio(h, r));
          }
          return charRatio;
        },

        // 近似子串匹配（编辑距离）：容忍语音识别把回声转成同音字/漏字/错字
        fuzzyRatio: function (h, r) {
          if (h.length < 4) return 0;
          const a = h.slice(0, 60);
          const b = r.slice(0, 800);
          const n = a.length;
          const m = b.length;
          let prev = new Array(m + 1).fill(0);
          for (let i = 1; i <= n; i++) {
            const cur = new Array(m + 1);
            cur[0] = i;
            for (let j = 1; j <= m; j++) {
              const cost = a[i - 1] === b[j - 1] ? 0 : 1;
              cur[j] = Math.min(prev[j - 1] + cost, prev[j] + 1, cur[j - 1] + 1);
            }
            prev = cur;
          }
          let best = n;
          for (let j = 0; j <= m; j++) if (prev[j] < best) best = prev[j];
          return (1 - best / n) * 0.9;
        },

        isLikelyEcho: function (heardText) {
          const hp = !!AppState.settings.headphones;
          const ECHO_TAIL_MS = hp ? 900 : 2200;
          const inEchoWindow =
            AppState.convState === 'speaking' ||
            (AppState.lastSpeakEndAt > 0 && (Date.now() - AppState.lastSpeakEndAt) <= ECHO_TAIL_MS);
          if (!inEchoWindow) return false;

          const refFull = this.echoRefText();
          if (!refFull) return false;
          const overlap = this.calcEchoOverlap(heardText, refFull);
          // 阈值随识别文本长度变化：越短越容易巧合，要求越接近原句
          const n = this.normalizeShort(heardText).length;
          const base = n < 5 ? 0.99 : (n < 9 ? 0.6 : 0.45);
          return overlap > (hp ? base + 0.1 : base);
        },

        enforceApiKeyGate: function () {
          const hasKey = Store.hasActiveApiKey();
          if (!hasKey) {
            stt.stop();
            meter.stop();
            tts.cancel();
            AppState.reqId++;
            AppState.speakId++;
            AppState.pendingUserText = '';
            AppState.deferredUserText = '';
            AppState.currentSentence = '';
            AppState.convState = 'idle';
            if (orb) {
              orb.setState('idle');
              orb.setMuted(true);
            }
            UI.renderInterim('');
            UI.renderStatusPills();
            UI.renderStateUI();
            UI.updateIdleArchivePrompt();
            return false;
          }
          UI.renderStatusPills();
          UI.renderStateUI();
          return true;
        },

        applyAlwaysListen: async function (enabled, showToast) {
          if (enabled && !Store.hasActiveApiKey()) {
            this.enforceApiKeyGate();
            if (showToast) UI.toast(t('toastNeedKeyListen'), 'warn');
            return false;
          }

          if (enabled) {
            if (!stt.supported) {
              AppState.settings = Store.saveSettings({ alwaysListen: false });
              if (orb) orb.setMuted(true); if (pdfReaderOrb) pdfReaderOrb.setMuted(true);
              UI.renderStateUI();
              if (showToast) UI.toast(t('toastNoStt'), 'warn');
              return false;
            }
            // 先请求麦克风授权，若用户点击拒绝则立即回滚为暂停状态，不显示倾听中
            const micOk = await meter.start();
            if (!micOk) {
              stt.stop();
              AppState.settings = Store.saveSettings({ alwaysListen: false });
              if (orb) orb.setMuted(true); if (pdfReaderOrb) pdfReaderOrb.setMuted(true);
              if (AppState.convState !== 'idle') this.setState('idle');
              else UI.renderStateUI();
              UI.toast(t('sttPermDenied'), 'warn');
              return false;
            }
            const persona = getPersonaMeta();
            stt.configure({ lang: AppState.settings.language, patienceMs: persona.patienceMs });
            const sttOk = stt.start();
            if (!sttOk) {
              meter.stop();
              AppState.settings = Store.saveSettings({ alwaysListen: false });
              if (orb) orb.setMuted(true); if (pdfReaderOrb) pdfReaderOrb.setMuted(true);
              UI.renderStateUI();
              if (showToast) UI.toast(t('toastMicFail'), 'warn');
              return false;
            }
            AppState.settings = Store.saveSettings({ alwaysListen: true });
            if (orb) orb.setMuted(false); if (pdfReaderOrb) pdfReaderOrb.setMuted(false);
            UI.renderStateUI();
            if (showToast) UI.toast(t('toastListeningStarted'), 'success');
            PersonaManager.emit('listening_started', {});
            return true;
          } else {
            AppState.settings = Store.saveSettings({ alwaysListen: false });
            if (orb) orb.setMuted(true); if (pdfReaderOrb) pdfReaderOrb.setMuted(true);
            stt.stop();
            meter.stop();
            tts.cancel();
            AppState.reqId++;
            AppState.speakId++;
            AppState.pendingUserText = '';
            AppState.deferredUserText = '';
            AppState.currentSentence = '';
            AppState.lastSpokenReply = '';
            AppState.lastSpeakEndAt = 0;
            UI.renderInterim('');
            if (AppState.convState !== 'idle') this.setState('idle');
            else UI.renderStateUI();
            if (showToast) UI.toast(t('toastListeningPaused'), 'info');
            PersonaManager.onListenStopped();
            return true;
          }
        },

        toggleMasterListen: async function () {
          if (!Store.hasActiveApiKey()) {
            this.enforceApiKeyGate();
            UI.openWorkspace('model');
            UI.toast(t('toastNeedKeyListen'), 'warn');
            return;
          }
          if (AppState.settings.alwaysListen) {
            const hasDialog = this.hasUserConversation(AppState.turns);
            await this.applyAlwaysListen(false, !hasDialog);
            if (hasDialog) UI.openSessionSummaryModal();
          } else {
            await this.applyAlwaysListen(true, true);
          }
        },

        enterSpeakingThinking: function (autoRevertMs) {
          if (AppState.convState !== 'speaking') return;
          if (orb) orb.setState('speaking_thinking');
          clearTimeout(this._blendRevertTimer);
          if (autoRevertMs && autoRevertMs > 0) {
            this._blendRevertTimer = setTimeout(function () {
              if (
                AppState.convState === 'speaking' &&
                !AppState.deferredUserText &&
                !AppState.bargeEvalCount &&
                orb
              ) {
                orb.setState('speaking');
              }
            }, autoRevertMs);
          }
        },

        stopSpeaking: function (silent, forceWorkModeStop) {
          if (AppState.workMode && !forceWorkModeStop && !silent) {
            Logger.debug('conv', '工作模式下阻止打断当前播报');
            return;
          }
          clearTimeout(this._blendRevertTimer);
          AppState.speakId++;
          this.resetInterimEval(true);
          AppState.currentSentence = '';
          AppState.lastSpeakEndAt = Date.now();
          tts.cancel();
          if (!silent && orb && typeof orb.interrupt === 'function') {
            orb.interrupt();
          }
          this.handleSessInterrupt();
        },

        speakReply: async function (reply) {
          const isSilentText = !!(AppState.textMode || AppState.sessionInputMode === 'text');
                    if (AppState.forcedNextInputIntent) {
            AppState.forcedNextInputIntent = '';
          }
          if (isSilentText) {
            try { if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel(); } catch (e) {}
            const cleanText = String(reply || '').trim();
            AppState.currentSentence = '';
            AppState.currentAnnounce = '';
            AppState.lastTurnAt = Date.now();
            this.setState('idle');
            if (cleanText && typeof UI !== 'undefined' && UI.setPersonaCaption) {
              UI.setPersonaCaption(cleanText, 0, { textReply: true });
            }
            if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen && WorkModePdfReader.isOpen() && cleanText) {
              const rBox = document.getElementById('pdfSelectionResultBox');
              if (rBox) rBox.textContent = cleanText;
              if (WorkModePdfReader.isFullscreen && typeof WorkModePdfReader.showFullscreenReplyBubble === 'function') {
                WorkModePdfReader.showFullscreenReplyBubble(cleanText);
              }
            }
            if (typeof UI !== 'undefined' && UI.updateIdleArchivePrompt) UI.updateIdleArchivePrompt();
            if (typeof UI !== 'undefined' && UI.renderStateUI) UI.renderStateUI();
            return;
          }
          const mySpeakId = ++AppState.speakId;
          this.resetInterimEval(false);
          AppState.lastSpokenReply = String(reply || '');
          AppState.echoRefs = [];
          AppState.lastSpeakEndAt = 0;
          this.setState('speaking');
          const sentences = tts.splitSentences(reply);

          for (let i = 0; i < sentences.length; i++) {
            if (mySpeakId !== AppState.speakId) return;
            AppState.currentSentence = sentences[i];
            this.pushEchoRef(sentences[i]);
            await tts.speakSentence(sentences[i], {
              voiceName: AppState.settings.voiceName,
              rate: AppState.settings.rate,
              lang: AppState.settings.language
            });
          }

          if (mySpeakId !== AppState.speakId) return;
          this.afterSpeakDone();
        },

        afterSpeakDone: function () {
          AppState.currentSentence = '';
          AppState.currentAnnounce = '';
          AppState.lastSpeakEndAt = Date.now();
          stt.clearBuffer();
          if (AppState.workMode && IS_CHROME && stt.active && window.location.protocol !== 'file:') {
            stt.refresh('work-mode-post-speak');
          }
          UI.renderInterim('');
          this.setState('idle');
          UI.updateIdleArchivePrompt();
          if (AppState.settings.alwaysListen && Store.hasActiveApiKey()) {
            // 仅在识别器未运行时恢复，不再强制重启，彻底消除播报后的 260ms 接话盲区
            stt.ensureRunning(false, 'post-speak-ensure');
          }

          if (AppState.deferredUserText) {
            const later = AppState.deferredUserText;
            AppState.deferredUserText = '';
            Logger.info('conv', '自动回应延后的插话', { text: later.slice(0, 40) });
            this.runTurn(later);
          } else {
            PersonaManager.afterSpeak();
          }
        },

        // 流式播报循环：边收句子边开口；返回 true 表示正常播完
        runSpeakLoop: async function (sess) {
          while (true) {
            if (sess.id !== AppState.speakId) return false;
            if (!sess.queue.length) {
              if (sess.doneStream) break;
              await new Promise(function (r) { sess.wake = r; });
              sess.wake = null;
              continue;
            }
            const item = sess.queue.shift();
            // 首句极速开口后，将队列中已就绪的相邻短句合并成自然语段，减少 TTS 启停顿挫
            if (sess.started && !item.filler) {
              while (sess.queue.length && !sess.queue[0].filler && (item.text.length + sess.queue[0].text.length) <= 85) {
                item.text = item.text + ' ' + sess.queue.shift().text;
              }
            }
            if (!sess.started) {
              sess.started = true;
              this.resetInterimEval(false);
              AppState.pendingUserText = '';
              AppState.lastSpokenReply = '';
              AppState.echoRefs = [];
              AppState.lastSpeakEndAt = 0;
              this.setState('speaking');
            }
            if (!item.filler) sess.realStarted = true;
            AppState.currentSentence = item.text;
            this.pushEchoRef(item.text);
            AppState.lastSpokenReply = (AppState.lastSpokenReply + ' ' + item.text).trim();
            sess.current = item;
            await tts.speakSentence(item.text, {
              voiceName: AppState.settings.voiceName,
              rate: AppState.settings.rate,
              lang: AppState.settings.language
            });
            if (sess.id !== AppState.speakId) return false;
            if (!item.filler) sess.spoken.push(item.text);
            sess.current = null;
          }
          return true;
        },

        commitTurn: function (sess, text, interrupted) {
          if (sess.committed) return;
          sess.committed = true;
          const now = Date.now();
          const turn = { role: 'assistant', text: text || '…', at: now };
          if (interrupted) turn.interrupted = true;
          sess.turnRef = turn;
          this.markTrailingProactiveAnswered();
          AppState.turns = AppState.turns.concat([{ role: 'user', text: sess.userText, at: now }, turn]);
          Store.saveTurns(AppState.turns);
          AppState.lastTurnAt = now;
          UI.updateIdleArchivePrompt();
          if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
        },

        // 被打断：聊天记录里只保留用户真正听到的句子，并标记 interrupted，下一轮模型会知道自己没说完
        handleSessInterrupt: function () {
          const sess = AppState.activeSess;
          if (!sess || sess.finished || sess.interrupted) return;
          sess.interrupted = true;
          clearTimeout(sess.fillerTimer);
          if (sess.wake) { const w = sess.wake; sess.wake = null; w(); }
          if (sess.discard) return;
          const text = sess.spoken.length ? (sess.spoken.join(' ') + '…') : '…';
          if (sess.committed) {
            if (sess.turnRef) {
              sess.turnRef.text = text;
              sess.turnRef.interrupted = true;
              Store.saveTurns(AppState.turns);
            }
          } else {
            this.commitTurn(sess, text, true);
          }
          Logger.info('conv', '播报被打断，聊天记录已改为已播出的部分', { spokenSentences: sess.spoken.length });
        },

        // 执行快脑语义判定返回的 6 种播报期意图
        applyBargeDecision: function (decision, heardText, fromInterim) {
          if (decision === 'ignore') {
            if (orb && !AppState.deferredUserText && !AppState.bargeEvalCount && AppState.convState === 'speaking') {
              orb.setState('speaking');
            }
            return;
          }

          if (decision === 'cancel') {
            Logger.info('conv', '模型判定为纯喊停，立即停止播报', { fromInterim: !!fromInterim, heard: heardText.slice(0, 36) });
            if (fromInterim) {
              this._interimEval.handledAction = 'cancel';
              this._interimEval.handledAt = Date.now();
            }
            this.stopSpeaking();
            AppState.lastSpokenReply = '';
            AppState.lastSpeakEndAt = 0;
            AppState.deferredUserText = '';
            stt.clearBuffer();
            UI.renderInterim('');
            this.setState('idle');
            if (AppState.settings.alwaysListen && Store.hasActiveApiKey()) {
              stt.ensureRunning(false, 'post-cancel-ensure');
            }
            return;
          }

          if (decision === 'hold') {
            if (PersonaManager.holdResult()) {
              Logger.info('conv', '模型判定为暂缓播报任务结果', { fromInterim: !!fromInterim, heard: heardText.slice(0, 36) });
              if (fromInterim) {
                this._interimEval.handledAction = 'hold';
                this._interimEval.handledAt = Date.now();
              }
              stt.clearBuffer();
              UI.renderInterim('');
              return;
            }
            // 若当前并无任务结果可暂缓，降级按普通打断处理
            decision = 'interrupt';
          }

          if (decision === 'resume') {
            if (PersonaManager.resumeResult()) {
              Logger.info('conv', '模型判定为恢复播报暂缓任务结果', { fromInterim: !!fromInterim, heard: heardText.slice(0, 36) });
              if (fromInterim) {
                this._interimEval.handledAction = 'resume';
                this._interimEval.handledAt = Date.now();
              }
              stt.clearBuffer();
              UI.renderInterim('');
              return;
            }
            decision = 'interrupt';
          }

          if (decision === 'defer') {
            if (!fromInterim) {
              AppState.deferredUserText = AppState.deferredUserText ? (AppState.deferredUserText + ' ' + heardText) : heardText;
            }
            if (orb) orb.setState('speaking_thinking');
            return;
          }

          // decision === 'interrupt'
          this.stopSpeaking();
          AppState.deferredUserText = '';
          if (fromInterim) {
            // Interim 抢跑打断：立刻闭嘴并切入 listening，等待用户把话说完后由 isFinal 提交完整句子
            Logger.info('conv', 'Interim 抢跑判定为打断，已提前停止播报等待用户说完', { heard: heardText.slice(0, 36) });
            this.setState('listening');
          } else {
            stt.clearBuffer();
            this.runTurn(heardText);
          }
        },

        hasUserConversation: function (turns) {
          const arr = Array.isArray(turns) ? turns : AppState.turns;
          if (!Array.isArray(arr) || arr.length < 2) return false;
          return arr.some(function (t) { return t && t.role === 'user'; });
        },

        markTrailingProactiveAnswered: function () {
          const arr = Array.isArray(AppState.turns) ? AppState.turns : [];
          if (!arr.length) return;
          const last = arr[arr.length - 1];
          if (last && last.role === 'assistant' && last.proactive) {
            delete last.proactive;
          }
        },

        appendProactiveTurn: function (text) {
          const clean = String(text || '').trim();
          if (!clean) return;
          const now = Date.now();
          const turnObj = { role: 'assistant', text: clean, at: now, proactive: true };
          const cur = Array.isArray(AppState.turns) ? AppState.turns.slice() : [];
          const last = cur.length ? cur[cur.length - 1] : null;
          // 未被用户接茬的主动气泡只保留最新一条，避免堆积污染上下文
          if (last && last.role === 'assistant' && last.proactive) {
            cur[cur.length - 1] = turnObj;
          } else {
            cur.push(turnObj);
          }
          AppState.turns = cur;
          Store.saveTurns(AppState.turns);
          if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
          Logger.debug('conv', '已将个性管理器主动气泡融入当前会话', { chars: clean.length, totalTurns: AppState.turns.length });
        },

        appendSystemAssistantTurn: function (text, taskRef) {
          const clean = String(text || '').trim();
          if (!clean) return;
          const now = Date.now();
          const turnObj = { role: 'assistant', text: clean, at: now, systemNotice: true };
          if (taskRef && taskRef.taskId) {
            turnObj.taskId = String(taskRef.taskId);
            turnObj.taskTitle = String(taskRef.taskTitle || '');
          }
          AppState.turns = AppState.turns.concat([turnObj]);
          Store.saveTurns(AppState.turns);
          if (this.hasUserConversation(AppState.turns)) {
            AppState.lastTurnAt = now;
          }
          UI.updateIdleArchivePrompt();
          if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
          Logger.debug('conv', '已将后台任务播报内容写入聊天记录', { chars: clean.length, totalTurns: AppState.turns.length, taskId: turnObj.taskId || '' });
        },

        handleInterim: function (text) {
          if (AppState.workMode) return;
          if (AppState.convState !== 'speaking') return;
          const clean = String(text || '').trim();
          if (!clean) return;
          if (this.isLikelyEcho(clean)) {
            Logger.debug('conv', '播报期临时识别忽略：疑似回声', { heard: clean.slice(0, 24) });
            return;
          }
          const nl = this.normalizeShort(clean).length;
          if (!AppState.settings.headphones) {
            if (nl < 2 || (!EchoGuard.userLikely() && this.calcEchoOverlap(clean, this.echoRefText()) > 0.5)) {
              return;
            }
          }
          // 无论什么个性，在说话/播报过程中只要听到非回声人声，立刻进入 speaking_thinking 融合态
          this.enterSpeakingThinking(0);

          // 并行抢跑：说话尚未结束即提前发快脑语义判定，避免等整句说完才闭嘴
          const ie = this._interimEval;
          if (ie.speakId !== AppState.speakId) this.resetInterimEval(false);
          if (nl < 2 || ie.inFlight) return;
          if (ie.lastLen > 0 && nl < ie.lastLen + 3) return;

          const self = this;
          clearTimeout(ie.timer);
          ie.timer = setTimeout(async function () {
            ie.timer = 0;
            if (AppState.convState !== 'speaking' || ie.inFlight || !Store.hasActiveApiKey()) return;
            const evalSpeakId = AppState.speakId;
            ie.inFlight = true;
            ie.lastLen = nl;
            AppState.bargeEvalCount = (AppState.bargeEvalCount || 0) + 1;
            let decision = 'ignore';
            try {
              const persona = getPersonaMeta();
              const active = Store.getActiveProviderConfig();
              decision = await LLM.evaluateBargeIn({
                providerId: active.providerId,
                config: active.config,
                speaking: AppState.currentSentence || AppState.lastSpokenReply.slice(-120),
                heard: clean,
                bargeIn: persona.bargeIn,
                bargeBias: persona.bargeBias,
                isAnnouncingTask: !!AppState.currentAnnounce,
                hasHeldResult: (typeof PersonaManager !== 'undefined') && (!!PersonaManager.heldText || PersonaManager.holdUntil > Date.now()),
                isInterim: true
              });
            } finally {
              ie.inFlight = false;
              AppState.bargeEvalCount = Math.max(0, (AppState.bargeEvalCount || 1) - 1);
            }
            if (AppState.convState !== 'speaking' || evalSpeakId !== AppState.speakId) return;
            self.applyBargeDecision(decision, clean, true);
          }, 120);
        },

        handleUserSpeech: async function (text) {
          if (AppState.workMode && AppState.convState === 'speaking') {
            Logger.debug('conv', '工作模式播报中跳过处理语音输入', { state: AppState.convState });
            return;
          }
          const clean = String(text || '').trim();
          if (!clean) {
            if (AppState.convState === 'listening') this.setState('idle');
            return;
          }

          if (this.isLikelyEcho(clean)) {
            Logger.info('conv', '检测到播报回声（重合度>50%），已直接忽略', {
              heard: clean.slice(0, 40),
              state: AppState.convState
            });
            UI.renderInterim('');
            if (AppState.convState === 'listening') this.setState('idle');
            else if (AppState.convState === 'speaking' && orb && !AppState.deferredUserText && !AppState.bargeEvalCount) {
              orb.setState('speaking');
            }
            return;
          }

          // 若同一句的 Interim 抢跑已执行了 cancel / hold / resume，忽略紧随而至的同句 isFinal
          const ie = this._interimEval;
          if (ie.handledAction && (Date.now() - ie.handledAt) < 2500) {
            Logger.info('conv', '已由 Interim 抢跑处理完该指令，跳过重复 Final', { action: ie.handledAction, heard: clean.slice(0, 32) });
            ie.handledAction = '';
            ie.handledAt = 0;
            return;
          }

          const st = AppState.convState;

          if (st === 'speaking' && AppState.workMode) {
            Logger.info('conv', '工作模式播报期间忽略打断输入，等待当前播报完整结束');
            return;
          }

          if (st === 'speaking') {
            clearTimeout(ie.timer);
            ie.timer = 0;
            if (!AppState.settings.headphones) {
              const nl = this.normalizeShort(clean).length;
              if (nl < 2 || (!EchoGuard.userLikely() && this.calcEchoOverlap(clean, this.echoRefText()) > 0.5)) {
                Logger.info('conv', '外放模式：未通过长度/电平门限，忽略疑似回声', { heard: clean.slice(0, 40), len: nl });
                UI.renderInterim('');
                if (orb && !AppState.deferredUserText && !AppState.bargeEvalCount) orb.setState('speaking');
                return;
              }
            }

            const persona = getPersonaMeta();
            const rule = persona.bargeIn;
            const bias = persona.bargeBias;
            this.enterSpeakingThinking(0);

            // 100% 交由快脑模型结合当前个性与上下文判定 6 种意图
            const evalSpeakId = AppState.speakId;
            AppState.bargeEvalCount = (AppState.bargeEvalCount || 0) + 1;
            let decision = 'interrupt';
            try {
              const active = Store.getActiveProviderConfig();
              decision = await LLM.evaluateBargeIn({
                providerId: active.providerId,
                config: active.config,
                speaking: AppState.currentSentence || AppState.lastSpokenReply.slice(-120),
                heard: clean,
                bargeIn: rule,
                bargeBias: bias,
                isAnnouncingTask: !!AppState.currentAnnounce,
                hasHeldResult: (typeof PersonaManager !== 'undefined') && (!!PersonaManager.heldText || PersonaManager.holdUntil > Date.now()),
                isInterim: false
              });
            } finally {
              AppState.bargeEvalCount = Math.max(0, (AppState.bargeEvalCount || 1) - 1);
            }

            Logger.info('conv', '播报期模型语义判定完成', {
              persona: persona.id,
              bargeIn: rule,
              bargeBias: bias,
              decision: decision,
              heard: clean.slice(0, 36)
            });

            // 若后台判定期间当前播报已经自然结束
            if (AppState.convState !== 'speaking' || evalSpeakId !== AppState.speakId) {
              if (decision === 'resume') {
                PersonaManager.resumeResult();
              } else if (decision !== 'ignore' && decision !== 'cancel' && decision !== 'hold' && AppState.convState === 'idle') {
                this.runTurn(clean);
              }
              return;
            }

            this.applyBargeDecision(decision, clean, false);
            return;
          }

          if (AppState.pendingUserText) {
            const merged = AppState.pendingUserText + ' ' + clean;
            Logger.info('conv', '思考期合并追问', { merged: merged.slice(0, 60) });
            this.runTurn(merged);
            return;
          }

          this.runTurn(clean);
        },

        runTurn: async function (userText) {
          if (!Store.hasActiveApiKey()) {
            this.enforceApiKeyGate();
            return;
          }
          const isSilentText = !!(AppState.textMode || AppState.sessionInputMode === 'text');
          AppState.lastActivityAt = Date.now();
          if (isSilentText) {
            try { if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel(); } catch (e) {}
          }

          // Immediately lock input & switch stage robot to thinking state
          this.setState('thinking');

          let route = { intent: 'chat' };
          try {
            route = (typeof IntentRouter !== 'undefined' && IntentRouter.classifyWithLLM)
              ? await IntentRouter.classifyWithLLM(userText)
              : ((typeof IntentRouter !== 'undefined' && IntentRouter.classify) ? IntentRouter.classify(userText) : { intent: 'chat' });
          } catch (_) {
            route = { intent: 'chat' };
          }
          if (route.intent === 'schedule_query' && typeof ScheduleStore !== 'undefined') {
            const allScheds = ScheduleStore.getAll ? ScheduleStore.getAll() : [];
            const activeScheds = allScheds.filter(function (s) { return s.status !== 'done' && !s.done; });
            const mdBubble = IntentRouter.formatScheduleBubbleMd(activeScheds);
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: mdBubble, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) {
              UI.setPersonaCaption(mdBubble, 0, { textReply: true });
            }
            this.setState('idle');
            return;
          }

          if (route.intent === 'schedule_add' && route.payload) {
            const savedSched = ScheduleStore.add(route.payload);
            const timeLabel = IntentRouter.formatScheduleTime ? IntentRouter.formatScheduleTime(savedSched) : '';
            const ack = t('schedSavedAck', {
              title: savedSched.title,
              time: timeLabel ? (' (' + timeLabel + ')') : ''
            });
            if (typeof TaskBrain !== 'undefined' && TaskBrain.recordDirectTask) {
              TaskBrain.recordDirectTask({ category: 'schedule', title: savedSched.title, query: userText, result: ack });
            }
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: ack, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(ack, 0, { textReply: true });
            this.setState('idle');
            return;
          }

          if (route.intent === 'memo_add' && route.payload && typeof MemoStore !== 'undefined') {
            const savedMemo = MemoStore.add(route.payload.content, route.payload.tag);
            const ack = t('memoSavedAck', {
              content: (savedMemo ? savedMemo.content : route.payload.content),
              tag: (savedMemo && savedMemo.tag ? (' `#' + savedMemo.tag + '`') : '')
            });
            if (typeof TaskBrain !== 'undefined' && TaskBrain.recordDirectTask) {
              TaskBrain.recordDirectTask({ category: 'memo', title: (savedMemo ? savedMemo.content : route.payload.content).slice(0, 28), query: userText, result: ack });
            }
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: ack, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(ack, 0, { textReply: true });
            this.setState('idle');
            return;
          }

          if (route.intent === 'memo_query' && typeof MemoStore !== 'undefined') {
            const matchedMemos = MemoStore.search ? MemoStore.search(route.keyword || '') : MemoStore.getAll();
            const mdBubble = IntentRouter.formatMemoBubbleMd(matchedMemos, route.keyword || '');
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: mdBubble, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(mdBubble, 0, { textReply: true });
            this.setState('idle');
            return;
          }

          if (route.intent === 'memo_delete' && typeof MemoStore !== 'undefined') {
            let deletedMemos = [];
            let queryDesc = route.keyword || (route.index > 0 ? ('#' + route.index) : '');
            if (route.index > 0 && MemoStore.removeByIndex) {
              const removedOne = MemoStore.removeByIndex(route.index);
              if (removedOne) deletedMemos = [removedOne];
            } else if (route.keyword && MemoStore.removeByKeyword) {
              deletedMemos = MemoStore.removeByKeyword(route.keyword);
            }
            const mdBubble = IntentRouter.formatMemoDeleteBubbleMd
              ? IntentRouter.formatMemoDeleteBubbleMd(deletedMemos, queryDesc)
              : (deletedMemos.length ? ('已删除 ' + deletedMemos.length + ' 条备忘录。') : '未找到匹配的备忘录。');
            if (deletedMemos.length && typeof TaskBrain !== 'undefined' && TaskBrain.recordDirectTask) {
              TaskBrain.recordDirectTask({ category: 'memo', title: t('taskTitleDeleteMemo'), query: userText, result: mdBubble });
            }
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: mdBubble, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(mdBubble, 0, { textReply: true });
            this.setState('idle');
            return;
          }

          if (route.intent === 'memo_clear' && typeof MemoStore !== 'undefined') {
            const clearedCount = MemoStore.clear ? MemoStore.clear() : 0;
            const mdBubble = IntentRouter.formatMemoClearBubbleMd
              ? IntentRouter.formatMemoClearBubbleMd(clearedCount)
              : ('已清空 ' + clearedCount + ' 条备忘录。');
            if (clearedCount > 0 && typeof TaskBrain !== 'undefined' && TaskBrain.recordDirectTask) {
              TaskBrain.recordDirectTask({ category: 'memo', title: t('taskTitleClearMemos'), query: userText, result: mdBubble });
            }
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: mdBubble, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(mdBubble, 0, { textReply: true });
            this.setState('idle');
            return;
          }

          if (route.intent === 'schedule_complete' && typeof ScheduleStore !== 'undefined') {
            let completedItems = [];
            let queryDesc = route.keyword || (route.index > 0 ? ('#' + route.index) : '');
            if (route.all && ScheduleStore.completeAll) {
              completedItems = ScheduleStore.completeAll();
            } else if (route.index > 0 && ScheduleStore.completeByIndex) {
              const doneOne = ScheduleStore.completeByIndex(route.index);
              if (doneOne) completedItems = [doneOne];
            } else if (route.keyword && ScheduleStore.completeByKeyword) {
              completedItems = ScheduleStore.completeByKeyword(route.keyword);
            }
            const mdBubble = IntentRouter.formatScheduleCompleteBubbleMd
              ? IntentRouter.formatScheduleCompleteBubbleMd(completedItems, queryDesc)
              : (completedItems.length ? ('已完成 ' + completedItems.length + ' 项待办。') : '未找到匹配的待办事项。');
            if (completedItems.length && typeof TaskBrain !== 'undefined' && TaskBrain.recordDirectTask) {
              TaskBrain.recordDirectTask({ category: 'schedule', title: t('taskTitleCompleteTodo'), query: userText, result: mdBubble });
            }
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: mdBubble, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(mdBubble, 0, { textReply: true });
            this.setState('idle');
            return;
          }

          if (route.intent === 'schedule_delete' && typeof ScheduleStore !== 'undefined') {
            let deletedScheds = [];
            let queryDesc = route.keyword || (route.index > 0 ? ('#' + route.index) : '');
            if (route.index > 0 && ScheduleStore.removeByIndex) {
              const delOne = ScheduleStore.removeByIndex(route.index);
              if (delOne) deletedScheds = [delOne];
            } else if (route.keyword && ScheduleStore.removeByKeyword) {
              deletedScheds = ScheduleStore.removeByKeyword(route.keyword);
            }
            const mdBubble = IntentRouter.formatScheduleDeleteBubbleMd
              ? IntentRouter.formatScheduleDeleteBubbleMd(deletedScheds, queryDesc)
              : (deletedScheds.length ? ('已删除 ' + deletedScheds.length + ' 项待办。') : '未找到匹配的待办事项。');
            if (deletedScheds.length && typeof TaskBrain !== 'undefined' && TaskBrain.recordDirectTask) {
              TaskBrain.recordDirectTask({ category: 'schedule', title: t('taskTitleDeleteTodo'), query: userText, result: mdBubble });
            }
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: mdBubble, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(mdBubble, 0, { textReply: true });
            this.setState('idle');
            return;
          }

          if (route.intent === 'bookmark_add' && typeof IntentRouter !== 'undefined') {
            const addedBms = await IntentRouter.handleBookmarkCommand(userText);
            if (addedBms && addedBms.length) {
              const ack = 'Saved **' + addedBms.length + '** bookmark(s):\n' + addedBms.map(function (b) {
                return '- [' + b.title + '](' + b.url + ') `#' + b.tag + '`';
              }).join('\n');
              const nowTs = Date.now();
              AppState.turns = (AppState.turns || []).concat([
                { role: 'user', text: userText, at: nowTs },
                { role: 'assistant', text: ack, at: nowTs + 1 }
              ]);
              Store.saveTurns(AppState.turns);
              AppState.lastTurnAt = nowTs + 1;
              if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
              if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(ack, 0, { textReply: true });
              this.setState('idle');
              return;
            }
          }

          if (route.intent === 'task' && typeof TaskBrain !== 'undefined') {
            TaskBrain.enqueueOrAppend({
              action: 'new',
              category: route.category || 'general',
              title: route.title || userText.slice(0, 24),
              query: userText
            });
            const ack = 'Started task **' + (route.title || 'Request') + '** in the background. Track progress in the Activity Island.';
            const nowTs = Date.now();
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: ack, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && UI.setPersonaCaption) UI.setPersonaCaption(ack, 0, { textReply: true });
            this.setState('idle');
            return;
          }

          // 支持 /技能名 或 /skill-id 直接触发轻量级 Skill 后台任务
          const slashHit = (typeof SkillStore !== 'undefined') ? SkillStore.matchSlashCommand(userText) : null;
          if (slashHit && slashHit.skill) {
            const sk = slashHit.skill;
            const reqBody = slashHit.rest || '请按该技能手册处理当前对话上下文、记忆资料库或当前打开的文档。';
            const ack = '已启用技能「' + sk.name + '」并在后台开始处理，完成后会在右上角呈现。';
            const nowTs = Date.now();
            TaskBrain.enqueueOrAppend({
              action: 'new',
              title: sk.name,
              query: 'Use skill "' + sk.id + '" (' + sk.name + '). First call load_skill({"id":"' + sk.id + '"}), then follow its SOP instructions strictly.\nUser request: ' + reqBody
            });
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userText, at: nowTs },
              { role: 'assistant', text: ack, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            UI.updateIdleArchivePrompt();
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (isSilentText) {
              if (typeof PersonaManager !== 'undefined' && PersonaManager.showBubble) {
                PersonaManager.showBubble(ack, { isTextReply: true });
              }
              this.setState('idle');
            } else {
              this.setState('speaking');
              tts.speakSentence(ack, {
                voiceName: AppState.settings.voiceName,
                rate: AppState.settings.rate,
                lang: getLangCode()
              }).then(function () {
                if (AppState.convState === 'speaking') Conversation.setState('idle');
              });
            }
            return;
          }

          const myReqId = ++AppState.reqId;
          AppState.pendingUserText = userText;
          this.setState('thinking');
          UI.updateIdleArchivePrompt();

          const active = Store.getActiveProviderConfig();
          tts.cancel();
          const sess = {
            id: ++AppState.speakId, userText: userText, queue: [], spoken: [], current: null,
            started: false, realStarted: false, doneStream: false, interrupted: false, discard: false,
            committed: false, finished: false, fillerSpoken: false, wake: null, fillerTimer: 0, turnRef: null
          };
          AppState.activeSess = sess;
          const wake = function () { if (sess.wake) { const w = sess.wake; sess.wake = null; w(); } };
          const push = function (text, filler) {
            tts.splitSentences(text).forEach(function (sn) {
              const x = String(sn || '').trim();
              if (x) sess.queue.push({ text: x, filler: !!filler });
            });
            wake();
          };
          const loopP = this.runSpeakLoop(sess);
          let raw = '';
          let emitted = 0;
          let gotAny = false;
          let firstChunkDone = false;
          const onDelta = function (delta, full) {
            gotAny = true;
            raw = full;
            if (sess.interrupted || sess.discard) return;
            const ck = !isSilentText ? nextSpeakChunk(stripReplyTags(raw), emitted, !firstChunkDone) : null;
            if (ck) {
              emitted = ck.to;
              firstChunkDone = true;
              push(ck.text, false);
            }
          };
          const shouldStop = function () { return sess.discard || (myReqId !== AppState.reqId && !sess.interrupted); };
          const isExplicitTaskTurn = (AppState.forcedNextInputIntent === 'task');
          if (AppState.forcedNextInputIntent) {
            AppState.forcedNextInputIntent = '';
          }
          const effectiveUserText = isExplicitTaskTurn
            ? ('[用户已明确指定本条为任务]\n' + userText)
            : userText;
          const chatOpts = {
            providerId: active.providerId,
            config: active.config,
            personaId: AppState.settings.persona,
            history: AppState.turns,
            userText: effectiveUserText,
            isSilentText: isSilentText
          };

          let reply = '';
          let ok = true;
          try {
            try {
              reply = await LLM.chat(Object.assign({}, chatOpts, { onDelta: onDelta, shouldStop: shouldStop }));
            } catch (se) {
              const em = String(se && se.message ? se.message : se);
              if (gotAny) {
                reply = raw;
                Logger.warn('llm', '流式输出中途中断，使用已收到的内容', { error: em.slice(0, 80) });
              } else if (/\s\d{3}:/.test(em)) {
                throw se;
              } else {
                Logger.warn('llm', '流式请求失败，回退普通请求', { error: em.slice(0, 80) });
                reply = await LLM.chat(chatOpts);
              }
            }
            AppState.providerStatus = 'ok';
            UI.renderStatusPills();
          } catch (e) {
            clearTimeout(sess.fillerTimer);
            sess.doneStream = true;
            sess.finished = true;
            wake();
            if (myReqId !== AppState.reqId) return;
            AppState.pendingUserText = '';
            AppState.speakId++;
            tts.cancel();
            this.setState('idle');
            AppState.providerStatus = 'error';
            AppState.providerError = e && e.message ? e.message : String(e);
            UI.renderStatusPills();
            Logger.error('conv', '对话请求失败', { error: AppState.providerError });
            UI.toast(t('toastRequestFailed', { err: AppState.providerError }), 'error');
            return;
          }

          clearTimeout(sess.fillerTimer);
          const full = reply || raw;
          const explicitEndIntent = /^(?:结束对话|停止对话|结束本次对话|先聊到这|聊到这吧|今天就聊到这|拜拜|再见|end session|stop conversation|goodbye)\s*[。.!！?？~～]*$/i.test(String(userText || '').trim());
          const shouldEndSession = /\[\[END_SESSION\]\]/i.test(full) || explicitEndIntent;
          const shouldHoldResult = /\[\[HOLD_RESULT\]\]/i.test(full);
          const shouldResumeResult = /\[\[RESUME_RESULT\]\]/i.test(full);
          let bookmarkPayload = null;
          if (isSilentText) {
            const bmMatch = full.match(/\[\[BOOKMARK:(\{[\s\S]*?\})\]\]/i);
            if (bmMatch && bmMatch[1]) {
              try {
                bookmarkPayload = JSON.parse(bmMatch[1]);
              } catch (e) {
                Logger.warn('bookmark', '解析模型返回的 BOOKMARK 标签失败，尝试兜底提取', { raw: bmMatch[1].slice(0, 100) });
              }
            }
            if (!bookmarkPayload && /(加入书签|存为书签|添加到书签|记到书签|加个书签|书签)/i.test(userText)) {
              const urlHit = userText.match(/https?:\/\/[^\s，。；！？"'<>]+/i) || userText.match(/(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\/[^\s，。；！？"'<>]*)?/i);
              if (urlHit && urlHit[0]) {
                const nameHit = userText.match(/(?:名称(?:为|是)?|标题(?:为|是)?|叫|名为)[:：\s]*([^，,。；;！!？?\n]+)/i);
                const tagHit = userText.match(/(?:标签(?:为|是)?|分类(?:为|是)?)[:：\s]*([^，,。；;！!？?\n]+)/i);
                const rawTagStr = tagHit && tagHit[1] ? tagHit[1].trim() : '';
                const isAutoTag = !rawTagStr || /自动整理|自动生成|自动分类|模型整理|由你定/.test(rawTagStr);
                bookmarkPayload = {
                  url: urlHit[0].trim(),
                  title: nameHit && nameHit[1] ? nameHit[1].trim() : '',
                  tag: isAutoTag ? '' : rawTagStr,
                  note: '',
                  _autoTag: isAutoTag
                };
              }
            }
          }
          let nicknamePayload = null;
          const nickMatch = full.match(/\[\[NICKNAME:(\{[\s\S]*?\})\]\]/i);
          if (nickMatch && nickMatch[1]) {
            try {
              nicknamePayload = JSON.parse(nickMatch[1]);
            } catch (e) {
              Logger.warn('profile', '解析模型返回的 NICKNAME 标签失败，已忽略', { raw: nickMatch[1].slice(0, 80) });
            }
          }
          let taskPayload = null;
          const taskMatch = full.match(/\[\[?\s*TASK\s*:\s*(\{[\s\S]*?\})\s*(?:\]\]?|$)/i);
          if (taskMatch && taskMatch[1]) {
            const rawTaskJson = taskMatch[1].trim();
            try {
              taskPayload = JSON.parse(rawTaskJson);
            } catch (e) {
              // 容错修复：处理模型常见的换行未转义、尾逗号或引号未转义问题
              try {
                const repaired = rawTaskJson
                  .replace(/\r?\n/g, ' ')
                  .replace(/,\s*\}/g, '}');
                taskPayload = JSON.parse(repaired);
              } catch (e2) {
                const actM = rawTaskJson.match(/"action"\s*:\s*"([^"]+)"/i);
                const titM = rawTaskJson.match(/"title"\s*:\s*"([^"]+)"/i);
                const qryM = rawTaskJson.match(/"query"\s*:\s*"([\s\S]+?)"\s*(?:,|\})/);
                const noteM = rawTaskJson.match(/"note"\s*:\s*"([^"]+)"/i);
                if (qryM || noteM) {
                  taskPayload = {
                    action: (actM && actM[1]) || 'new',
                    title: (titM && titM[1]) || userText.slice(0, 18),
                    query: (qryM && qryM[1]) || userText,
                    note: (noteM && noteM[1]) || ''
                  };
                  Logger.info('task', '通过容错正则成功恢复畸形 TASK 标签', { title: taskPayload.title });
                } else {
                  Logger.warn('task', '解析模型返回的 TASK 标签失败，已忽略', { raw: rawTaskJson.slice(0, 120) });
                }
              }
            }
          }
          let queryPayload = null;
          const queryMatch = full.match(/\[\[QUERY:(\{[\s\S]*?\})\]\]/i);
          if (queryMatch && queryMatch[1]) {
            try {
              queryPayload = JSON.parse(queryMatch[1]);
            } catch (e) {
              Logger.warn('data', '解析模型返回的 QUERY 标签失败，已忽略', { raw: queryMatch[1].slice(0, 120) });
            }
          }
          let cleanReply = stripReplyTags(full).trim();
          // 代码层硬兜底：若快脑口头承诺“已发送到后台/正在后台处理”却漏发了 [[TASK:...]] 标记，自动补发后台任务
          if (!taskPayload && !queryPayload && cleanReply) {
            const promisedTask = /((已|已经|正在|这就).{0,8}(发|派|提交|加入|启动|开始).{0,6}(后台|任务|队列))|(进度.{0,4}右上角)|(sent.{0,12}background)|(background task)|(dispatched.{0,12}task)/i.test(cleanReply);
            if (promisedTask) {
              const ctxTurns = AppState.turns.slice(-4).map(function (tr) {
                return (tr.role === 'user' ? 'User: ' : 'Ayn: ') + String(tr.text || '').slice(0, 160);
              }).join('\n');
              const fallbackQuery = ctxTurns ? (ctxTurns + '\nUser: ' + userText) : userText;
              const isRunningSame = !!(TaskBrain.state && TaskBrain.state.running);
              taskPayload = {
                action: 'new',
                title: userText.replace(/[\r\n]+/g, ' ').trim().slice(0, 18) || t('taskDefaultTitle'),
                query: fallbackQuery
              };
              Logger.warn('task', '检测到快脑口头承诺派发任务但漏发 TASK 标记，已触发代码层自动补发', {
                title: taskPayload.title,
                hadRunning: isRunningSame,
                replySnippet: cleanReply.slice(0, 60)
              });
            }
          }

          if (sess.discard) {
            sess.doneStream = true; sess.finished = true; wake();
            return;
          }
          if (myReqId !== AppState.reqId) {
            // 已被新一轮取代：若是播报中被打断，任务标记仍要保留
            if (sess.interrupted && taskPayload) TaskBrain.enqueueOrAppend(taskPayload);
            sess.doneStream = true; sess.finished = true; wake();
            return;
          }
          AppState.pendingUserText = '';

          if (queryPayload && typeof RealtimeDataService !== 'undefined') {
            sess.discard = true;
            sess.doneStream = true;
            wake();
            await loopP;
            if (myReqId !== AppState.reqId) return;

            const qRes = await RealtimeDataService.executeQuery(queryPayload);
            if (myReqId !== AppState.reqId) return;

            if (qRes.ok && qRes.contextLine) {
              const broadcastSystem = [
                'You are Ayn in a live voice conversation.',
                getPersonaMeta(AppState.settings.persona).prompt,
                'Broadcast the live query result naturally and concisely in ' + t('llmReplyLang') + '.',
                'Keep it spoken-friendly (1-3 sentences), state key figures/conditions clearly without Markdown, emojis, or filler openings like "好的/根据查询结果".'
              ].join('\n');
              try {
                const broadcastReply = await LLM.call({
                  providerId: active.providerId,
                  config: active.config,
                  system: broadcastSystem,
                  messages: [
                    { role: 'user', content: userText },
                    { role: 'assistant', content: qRes.contextLine + '\nPlease broadcast this concisely to the user.' }
                  ],
                  json: false,
                  timeoutMs: 7000
                });
                cleanReply = stripReplyTags(broadcastReply).trim() || qRes.spokenText || qRes.contextLine;
              } catch (bErr) {
                Logger.warn('data', '实时结果口语润色失败，使用简明播报兜底', { error: bErr && bErr.message ? bErr.message : String(bErr) });
                cleanReply = qRes.spokenText || qRes.contextLine;
              }
            } else {
              cleanReply = qRes.spokenFallback || cleanReply || ((t('rt') && t('rt').errGeneric) || 'Live lookup failed.');
            }

            if (myReqId !== AppState.reqId) return;
            AppState.pendingUserText = '';
            this.commitTurn(sess, cleanReply, false);
            if (isSilentText) {
              try { if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel(); } catch (e) {}
              sess.doneStream = true;
              sess.finished = true;
              AppState.currentSentence = '';
              AppState.currentAnnounce = '';
              AppState.lastTurnAt = Date.now();
              this.setState('idle');
              const qReplyText = String(cleanReply || '').trim();
              if (qReplyText && typeof UI !== 'undefined' && UI.setPersonaCaption) {
                UI.setPersonaCaption(qReplyText, 0, { textReply: true });
              }
              if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen && WorkModePdfReader.isOpen() && qReplyText) {
                const rBox = document.getElementById('pdfSelectionResultBox');
                if (rBox) rBox.textContent = qReplyText;
                if (WorkModePdfReader.isFullscreen && typeof WorkModePdfReader.showFullscreenReplyBubble === 'function') {
                  WorkModePdfReader.showFullscreenReplyBubble(qReplyText);
                }
              }
              if (typeof UI !== 'undefined' && UI.updateIdleArchivePrompt) UI.updateIdleArchivePrompt();
              if (typeof UI !== 'undefined' && UI.renderStateUI) UI.renderStateUI();
              return;
            }
            await this.speakReply(cleanReply);
            sess.finished = true;
            return;
          }

          if (!sess.committed) this.commitTurn(sess, cleanReply || full, false);
          if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen()) {
            const pdfReplyText = (cleanReply || full || '').trim();
            if (pdfReplyText) {
              const rBox = document.getElementById('pdfSelectionResultBox');
              if (rBox) rBox.textContent = pdfReplyText;
              if (WorkModePdfReader.isFullscreen && typeof WorkModePdfReader.showFullscreenReplyBubble === 'function') {
                WorkModePdfReader.showFullscreenReplyBubble(pdfReplyText);
              }
            }
          }
          if (taskPayload) TaskBrain.enqueueOrAppend(taskPayload);

          if (isSilentText) {
            sess.doneStream = true;
            sess.finished = true;
            wake();
            AppState.currentSentence = '';
            AppState.currentAnnounce = '';
            AppState.lastTurnAt = Date.now();
            this.setState('idle');
            UI.updateIdleArchivePrompt();
            const fullText = (cleanReply || full || '').trim();
            if (fullText && typeof UI !== 'undefined' && UI.setPersonaCaption) {
              UI.setPersonaCaption(fullText, 0, { textReply: true });
            }
            if (typeof UI !== 'undefined' && UI.renderStateUI) {
              UI.renderStateUI();
            }
          } else {
            if (!sess.interrupted) {
              const rest = cleanReply.slice(emitted).trim();
              if (rest) push(rest, false);
            }
            sess.doneStream = true;
            wake();
            ok = await loopP;
            sess.finished = true;
            if (ok) this.afterSpeakDone();
          }

          if (nicknamePayload && nicknamePayload.nickname && typeof UserProfile !== 'undefined') {
            UserProfile.applyExtraction({ identity: { nickname: String(nicknamePayload.nickname).trim() } }, true);
            if (typeof UI !== 'undefined' && UI.renderProfileIfOpen) UI.renderProfileIfOpen();
          }
          if (isSilentText && bookmarkPayload && typeof BookmarkStore !== 'undefined') {
            const normBmUrl = BookmarkStore.normalizeUrl(bookmarkPayload.url);
            if (normBmUrl) {
              let finalTag = String(bookmarkPayload.tag || '').trim();
              if (!finalTag || bookmarkPayload._autoTag || /自动整理|自动生成|自动分类|auto/i.test(finalTag)) {
                finalTag = await BookmarkStore.inferTagFromText({
                  url: normBmUrl,
                  title: bookmarkPayload.title,
                  note: bookmarkPayload.note,
                  rawText: userText
                });
              }
              const savedBm = BookmarkStore.addFromChat({
                url: normBmUrl,
                title: bookmarkPayload.title,
                tag: finalTag,
                note: bookmarkPayload.note
              });
              if (savedBm) {
                Logger.info('bookmark', '已通过文字聊天添加书签', { id: savedBm.id, title: savedBm.title, tag: savedBm.tag, url: savedBm.url });
                if (typeof UI !== 'undefined') {
                  if (UI.activeWorkspaceTab === 'bookmarks' && UI.renderBookmarksTab) UI.renderBookmarksTab();
                  if (UI.toast) UI.toast('Bookmarked: "' + savedBm.title + '" [' + savedBm.tag + ']', 'success');
                }
              }
            }
          }
          if (shouldHoldResult && typeof PersonaManager !== 'undefined') {
            PersonaManager.holdResult();
          }
          if (shouldResumeResult && ok && typeof PersonaManager !== 'undefined') {
            PersonaManager.resumeResult();
          }

          if (shouldEndSession && ok) {
            Logger.info('conv', '模型识别到用户结束对话意图，自动停止语音并结束本次对话');
            await this.applyAlwaysListen(false, false);
            if (this.hasUserConversation(AppState.turns)) {
              UI.openSessionSummaryModal();
            } else {
              UI.toast(t('toastSessionEnded'), 'info');
            }
          }
        },

        stopConversationAndReview: async function () {
          await this.applyAlwaysListen(false, false);
          if (this.hasUserConversation(AppState.turns)) {
            UI.openSessionSummaryModal();
          }
        },

        completeEndSessionFlow: function (opts) {
          const silent = !!(opts && opts.silent);
          try { this.stopSpeaking(true); } catch (e) { /* ignore */ }
          try { stt.stop(); } catch (e) { /* ignore */ }
          try { meter.stop(); } catch (e) { /* ignore */ }
          try { tts.cancel(); } catch (e) { /* ignore */ }
          AppState.reqId++;
          AppState.speakId++;
          AppState.pendingUserText = '';
          AppState.deferredUserText = '';
          AppState.currentSentence = '';
          AppState.currentAnnounce = '';
          AppState.lastSpokenReply = '';
          AppState.lastSpeakEndAt = 0;
          AppState.turns = [];
          AppState.lastTurnAt = 0;
          Store.saveTurns([]);
          const keepListening = !!(opts && opts.keepListening);
          if (!keepListening && AppState.settings && AppState.settings.alwaysListen) {
            AppState.settings = Store.saveSettings({ alwaysListen: false });
          }
          if (typeof orb !== 'undefined' && orb) orb.setMuted(!keepListening);
          if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) pdfReaderOrb.setMuted(!keepListening);
          if (AppState.convState !== 'idle') {
            this.setState('idle');
          } else if (typeof UI !== 'undefined' && UI.renderStateUI) {
            UI.renderStateUI();
          }
          if (typeof UI !== 'undefined') {
            if (UI.updateIdleArchivePrompt) UI.updateIdleArchivePrompt();
            if (UI.renderStatusPills) UI.renderStatusPills();
            if (UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (!silent && UI.toast) {
              UI.toast('Current conversation ended', 'info');
            }
          }
          Logger.info('conv', '已完全结束当前对话流程并清空活跃会话');
        },

        archiveCurrentTurns: async function (autoTriggered) {
          if (AppState.archiving) return null;
          const snapshot = AppState.turns.slice();
          if (!this.hasUserConversation(snapshot)) return null;

          AppState.archiving = true;
          UI.showLoading(
            autoTriggered ? t('loadingArchiveAuto') : t('loadingArchiveManual'),
            t('loadingArchiveSub')
          );
          AppState.turns = [];
          AppState.lastTurnAt = 0;
          Store.saveTurns([]);
          UI.updateIdleArchivePrompt();

          try {
            let summary;
            if (Store.hasActiveApiKey()) {
              const active = Store.getActiveProviderConfig();
              try {
                const existingTopics = Array.from(new Set(
                  (AppState.memories || []).map(function (m) { return m && m.topic ? String(m.topic).trim() : ''; }).filter(Boolean)
                ));
                summary = await LLM.summarize({
                  providerId: active.providerId,
                  config: active.config,
                  turns: snapshot,
                  existingTopics: existingTopics
                });
              } catch (e) {
                Logger.warn('memory', '模型整理记忆失败，改用本地规则兜底', { error: e && e.message ? e.message : String(e) });
                summary = LLM.fallbackSummarize(snapshot);
              }
            } else {
              summary = LLM.fallbackSummarize(snapshot);
            }

            if (typeof UserProfile !== 'undefined') {
              await UserProfile.extractFromTurns(snapshot, false);
              if (typeof UI !== 'undefined' && UI.renderProfileIfOpen) UI.renderProfileIfOpen();
            }

            let finalTopic = summary.topic;
            let baseMemories = (AppState.memories || []).slice();
            if (Store.hasActiveApiKey() && typeof LLM.reconcileArchiveTopics === 'function') {
              try {
                const active = Store.getActiveProviderConfig();
                const rec = await LLM.reconcileArchiveTopics({
                  providerId: active.providerId,
                  config: active.config,
                  cards: baseMemories,
                  newTopic: summary.topic
                });
                if (rec && typeof rec === 'object') {
                  if (rec.newTopic) finalTopic = rec.newTopic;
                  if (Array.isArray(rec.updatedCards)) baseMemories = rec.updatedCards;
                  if (rec.mergedCount > 0) {
                    Logger.info('memory', '归档时已顺带合并历史零散主题', { mergedCards: rec.mergedCount });
                  }
                }
              } catch (recErr) {
                Logger.warn('memory', '归档时主题归并失败，已按基础规则收敛', {
                  error: recErr && recErr.message ? recErr.message : String(recErr)
                });
                finalTopic = LLM.normalizeTopic(summary.topic, baseMemories.map(function (m) { return m.topic; }));
              }
            } else {
              finalTopic = LLM.normalizeTopic(summary.topic, baseMemories.map(function (m) { return m.topic; }));
            }

            const archivedTasks = (typeof TaskBrain !== 'undefined')
              ? TaskBrain.collectArchivedTasksForTurns(snapshot)
              : [];
            const card = {
              id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
              createdAt: Date.now(),
              title: summary.title,
              topic: finalTopic,
              points: summary.points,
              todos: (summary.todos || []).map(function (txt, idx) {
                return { id: 'todo_' + Date.now() + '_' + idx, text: txt, done: false };
              }),
              transcript: snapshot,
              archivedTasks: archivedTasks
            };

            AppState.memories = Store.saveMemories([card].concat(baseMemories));
            UI.renderVaultTab();
            UI.renderVaultProfileCard();

            Logger.info('memory', '已整理并归档对话记忆', { id: card.id, title: card.title, autoTriggered: !!autoTriggered });
              if (autoTriggered) {
                if (typeof UI !== 'undefined' && UI.resetSessionModeLock) UI.resetSessionModeLock();
                if (AppState.workMode && typeof UI !== 'undefined' && UI.setWorkMode) {
                  UI.setWorkMode(false, { endConversationFlow: false });
                }
              }
            UI.toast(
              autoTriggered ? t('toastAutoArchived', { title: card.title }) : t('toastManualArchived', { title: card.title }),
              'success'
            );
            return card;
          } finally {
            AppState.archiving = false;
            UI.hideLoading();
          }
        },

        startIdleMonitor: function () {
          const self = this;
          if (!AppState.lastActivityAt) AppState.lastActivityAt = Date.now();
          if (!window.__aynActivityBound) {
            window.__aynActivityBound = true;
            const markActive = function () { AppState.lastActivityAt = Date.now(); };
            ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'].forEach(function (evt) {
              window.addEventListener(evt, markActive, { passive: true });
            });
          }

          clearInterval(AppState.idleTimerId);
          AppState.idleTimerId = setInterval(function () {
            if (
              IS_CHROME &&
              window.location.protocol !== 'file:' &&
              AppState.settings.alwaysListen &&
              Store.hasActiveApiKey() &&
              AppState.convState === 'idle' &&
              stt.active &&
              stt.recognition &&
              !stt.buffer &&
              stt.lastStartAt > 0 &&
              (Date.now() - stt.lastStartAt) > 45000
            ) {
              stt.refresh('chrome-idle-keepalive');
            }

            const alreadyLocked = !!(typeof LockScreen !== 'undefined' && LockScreen.locked);
            if (alreadyLocked || AppState.archiving || AppState.convState !== 'idle') return;
            const lastAct = Math.max(AppState.lastActivityAt || 0, AppState.lastTurnAt || 0);
            if (!lastAct) return;

            if (Math.floor((Date.now() - lastAct) / 1000) >= 600) {
              AppState.lastActivityAt = Date.now();
              (async function () {
                try {
                  if (AppState.settings && AppState.settings.alwaysListen) await self.applyAlwaysListen(false, false);
                  if (typeof stt !== 'undefined' && stt && stt.stop) stt.stop();
                  if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel();
                } catch (_) {}
                if (typeof LockScreen !== 'undefined' && typeof LockScreen.lock === 'function') {
                  LockScreen.lock('idle_timeout');
                }
              })();
            }
          }, 1000);
        }

      };
