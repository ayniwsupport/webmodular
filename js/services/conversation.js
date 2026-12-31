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
          const prev = AppState.convState;
          if (prev !== next) {
            Logger.debug('conv', '状态切换', { from: prev, to: next });
          }
          AppState.convState = next;
          if (orb) orb.setState(next);
          if (pdfReaderOrb) pdfReaderOrb.setState(next);
          if (typeof UI !== 'undefined') {
            if (next === 'thinking' && typeof UI.showPersonaTyping === 'function') {
              UI.showPersonaTyping();
            } else if (prev === 'thinking' && next !== 'thinking' && typeof UI.clearPersonaTypingIfStillTyping === 'function') {
              UI.clearPersonaTypingIfStillTyping();
            }
            if (typeof UI.syncSummaryModalTyping === 'function') {
              UI.syncSummaryModalTyping();
            }
            UI.renderStateUI();
          }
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

        abortCurrentTurn: function () {
          const sess = AppState.activeSess;
          AppState.reqId++;
          AppState.speakId++;
          AppState.pendingUserText = '';
          AppState.deferredUserText = '';
          AppState.currentSentence = '';
          try { tts.cancel(); } catch (_) {}
          if (sess && !sess.finished) {
            sess.discard = true;
            sess.interrupted = true;
            sess.doneStream = true;
            sess.finished = true;
            clearTimeout(sess.fillerTimer);
            if (sess.wake) { const w = sess.wake; sess.wake = null; w(); }
            const partial = (typeof UI !== 'undefined' && UI._stageStreaming && UI._stageStreaming.rawText)
              ? String(UI._stageStreaming.rawText).trim()
              : '';
            if (partial && !sess.committed) {
              this.commitTurn(sess, partial + '…', true);
            }
          }
          if (typeof UI !== 'undefined' && typeof UI.endStageStreamingTurn === 'function') {
            UI.endStageStreamingTurn();
          }
          this.setState('idle');
          if (typeof UI !== 'undefined' && UI.updateIdleArchivePrompt) UI.updateIdleArchivePrompt();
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

        commitTurn: function (sess, text, interrupted, extraMeta) {
          if (sess.committed) return;
          sess.committed = true;
          const now = Date.now();
          const turn = { role: 'assistant', text: text || '…', at: now };
          if (interrupted) turn.interrupted = true;
          if (extraMeta && extraMeta.block) {
            turn.block = extraMeta.block;
            if (extraMeta.hasOwnText === false) turn.blockOnlyFallbackText = true;
          }
          sess.turnRef = turn;
          this.markTrailingProactiveAnswered();
          AppState.turns = AppState.turns.concat([{ role: 'user', text: sess.userText, at: now }, turn]);
          Store.saveTurns(AppState.turns);
          AppState.lastTurnAt = now;
          if (typeof UI !== 'undefined' && typeof UI.endStageStreamingTurn === 'function') {
            UI.endStageStreamingTurn({ preserveHeadOfLast: true, skipBadgeRerender: true });
          }
          UI.updateIdleArchivePrompt();
          if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge({ skipStreamRender: true });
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

          const myReqId = ++AppState.reqId;
          AppState.pendingUserText = userText;
          if (typeof UI !== 'undefined' && typeof UI.beginStageStreamingTurn === 'function') {
            UI.beginStageStreamingTurn(userText);
          }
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
            if (typeof UI !== 'undefined' && typeof UI.updateStageStreamingReply === 'function') {
              const cleanedRaw = stripReplyTags(raw);
              const hasOpenUiBlock = /```(?:ayn-ui|ayuni-ui|ui:block|ayn-sandbox|ayuni-sandbox)\b/i.test(cleanedRaw) ||
                /```json\s*\n?\s*\{\s*"type"\s*:\s*"(?:choice|form|confirm|metric|checklist|table|simulator|steps|tabs|visual|diff|flashcard|quiz|sandbox)"/i.test(cleanedRaw);
              const streamVis = cleanedRaw
                .replace(/```(?:ayn-ui|ayuni-ui|ui:block|ayn-sandbox|ayuni-sandbox)[^\n]*\n?[\s\S]*$/gi, '')
                .replace(/```json\s*\n?\s*\{\s*"type"\s*:\s*"(?:choice|form|confirm|metric|checklist|table|simulator|steps|tabs|visual|diff|flashcard|quiz|sandbox)"[\s\S]*$/gi, '')
                .trim();
              UI.updateStageStreamingReply(streamVis, { pendingBlock: hasOpenUiBlock });
            }
            const voiceVis = !isSilentText
              ? stripReplyTags(raw).replace(/```(?:ayn-ui|ayuni-ui|ui:block|ayn-sandbox|ayuni-sandbox)[^\n]*\n?[\s\S]*?(?:```|$)/gi, '')
              : '';
            const ck = !isSilentText ? nextSpeakChunk(voiceVis, emitted, !firstChunkDone) : null;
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
            ? ('[User explicitly requested this as a background task — call dispatch_task]\n' + userText)
            : userText;

          let turnRes = null;
          try {
            turnRes = await LLM.chatWithTools({
              providerId: active.providerId,
              config: active.config,
              personaId: AppState.settings.persona,
              history: AppState.turns,
              userText: effectiveUserText,
              isSilentText: isSilentText,
              onDelta: onDelta,
              shouldStop: shouldStop
            });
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
            if (typeof UI !== 'undefined' && typeof UI.endStageStreamingTurn === 'function') {
              UI.endStageStreamingTurn();
            }
            this.setState('idle');
            AppState.providerStatus = 'error';
            AppState.providerError = e && e.message ? e.message : String(e);
            UI.renderStatusPills();
            Logger.error('conv', '对话请求失败', { error: AppState.providerError });
            UI.toast(t('toastRequestFailed', { err: AppState.providerError }), 'error');
            return;
          }

          clearTimeout(sess.fillerTimer);
          if (sess.discard) {
            sess.doneStream = true; sess.finished = true; wake();
            return;
          }
          if (myReqId !== AppState.reqId) {
            // 若播报中被打断，仍保留已触发的后台任务派发
            if (sess.interrupted && turnRes && Array.isArray(turnRes.toolCalls)) {
              for (let ic = 0; ic < turnRes.toolCalls.length; ic++) {
                if (turnRes.toolCalls[ic].name === 'dispatch_task' && typeof ToolProtocol !== 'undefined') {
                  try { await ToolProtocol.executeToolCall(turnRes.toolCalls[ic], { userText: userText, isSilentText: isSilentText }); } catch (_) {}
                }
              }
            }
            sess.doneStream = true; sess.finished = true; wake();
            return;
          }

          // ── 通用工具协议调度循环（支持 direct / async / loopback 与单轮多工具并行） ──
          let currentMessages = (turnRes.messages || []).slice();
          let currentSystem = turnRes.system || '';
          let activeTools = turnRes.tools || [];
          let modelReply = stripReplyTags(turnRes.text || raw || '').trim();
          let directBubbleParts = [];
          let directSpokenParts = [];
          let asyncAckParts = [];
          let authGatePayload = null;
          let controlFlags = { holdResult: false, resumeResult: false, endSession: false };
          let uiBlockEntry = null;

          const MAX_LOOPBACK_ROUNDS = 2;
          let roundIdx = 0;
          let pendingCalls = Array.isArray(turnRes.toolCalls) ? turnRes.toolCalls : [];
          let lastAssistantMsg = turnRes.assistantMessage || { role: 'assistant', content: turnRes.text || '', toolCalls: pendingCalls };

          while (pendingCalls.length > 0 && typeof ToolProtocol !== 'undefined') {
            const toolCtx = { userText: userText, isSilentText: isSilentText };
            const execResults = await Promise.all(pendingCalls.map(function (call) {
              return ToolProtocol.executeToolCall(call, toolCtx);
            }));

            if (myReqId !== AppState.reqId || sess.discard) {
              sess.doneStream = true; sess.finished = true; wake();
              return;
            }

            const loopbackBatch = [];
            for (let ei = 0; ei < execResults.length; ei++) {
              const r = execResults[ei];
              if (!r) continue;
              if (r.flags) {
                if (r.flags.holdResult) controlFlags.holdResult = true;
                if (r.flags.resumeResult) controlFlags.resumeResult = true;
                if (r.flags.endSession) controlFlags.endSession = true;
              }
              if (r.name === 'ask_ui' || r.name === 'show_ui') {
                if (r.ok && r.spec && typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.buildTurnAttachment) {
                  uiBlockEntry = AyuniBlocksBridge.buildTurnAttachment(pendingCalls[ei], r);
                }
                continue;
              }
              if (r.mode === 'loopback') {
                loopbackBatch.push({
                  id: r.id,
                  name: r.name,
                  content: String(r.resultForModel || r.text || r.spokenFallback || '')
                });
              } else if (r.mode === 'async') {
                if (r.authGate && r.pendingPayload) authGatePayload = r.pendingPayload;
                if (r.text) asyncAckParts.push(r.text);
              } else {
                // direct local tool (schedule / memo / bookmark / session)
                if (r.text && !r.silentDirect) directBubbleParts.push(r.text);
                if (r.spoken && !r.silentDirect) directSpokenParts.push(r.spoken);
                if (r.silentDirect && r.text && !modelReply) directBubbleParts.push(r.text);
              }
            }

            // 存在 loopback 工具结果且未超过上限：将真实数据回传模型，流式生成最终回答
            if (loopbackBatch.length > 0 && roundIdx < MAX_LOOPBACK_ROUNDS) {
              roundIdx++;
              currentMessages.push(lastAssistantMsg);
              currentMessages.push({ role: 'tool_results', results: loopbackBatch });

              // 重置流式增量状态，防止把前一轮零散草稿和最终回答拼串
              raw = '';
              emitted = 0;
              firstChunkDone = false;
              try {
                const followRes = await LLM.callStreamWithTools(
                  {
                    providerId: active.providerId,
                    config: active.config,
                    system: currentSystem,
                    messages: currentMessages,
                    tools: activeTools,
                    toolChoice: roundIdx < MAX_LOOPBACK_ROUNDS ? 'auto' : 'none',
                    maxTokens: 4096
                  },
                  onDelta,
                  shouldStop
                );
                if (myReqId !== AppState.reqId || sess.discard) {
                  sess.doneStream = true; sess.finished = true; wake();
                  return;
                }
                modelReply = stripReplyTags(followRes.text || raw || '').trim();
                pendingCalls = Array.isArray(followRes.toolCalls) ? followRes.toolCalls : [];
                lastAssistantMsg = followRes.assistantMessage || { role: 'assistant', content: followRes.text || '', toolCalls: pendingCalls };
              } catch (lbErr) {
                Logger.warn('protocol', '工具回环生成回复失败，使用工具摘要兜底', { error: lbErr && lbErr.message ? lbErr.message : String(lbErr) });
                modelReply = loopbackBatch.map(function (x) { return x.content; }).filter(Boolean).join('\n\n').slice(0, 600);
                pendingCalls = [];
              }
            } else {
              pendingCalls = [];
            }
          }

          AppState.pendingUserText = '';

          // 显式告别短句兜底（即使模型未主动调 control_session）
          const explicitEndIntent = /^(?:结束对话|停止对话|结束本次对话|先聊到这|聊到这吧|今天就聊到这|拜拜|再见|end session|stop conversation|goodbye)\s*[。.!！?？~～]*$/i.test(String(userText || '').trim());
          const shouldEndSession = controlFlags.endSession || explicitEndIntent;

          // ── 防重复输出策略：本地结构化直出（日程/备忘/书签）优先于模型客套文本 ──
          let finalReply = '';
          if (authGatePayload && asyncAckParts.length > 0) {
            finalReply = asyncAckParts.join('\n\n').trim();
          } else if (directBubbleParts.length > 0) {
            const combinedParts = directBubbleParts.slice();
            if (asyncAckParts.length > 0) {
              combinedParts.push(asyncAckParts.join('\n\n'));
            } else if (modelReply && roundIdx > 0) {
              combinedParts.push(modelReply);
            }
            finalReply = combinedParts.join('\n\n').trim();
          } else if (modelReply) {
            finalReply = modelReply;
          } else if (asyncAckParts.length > 0) {
            finalReply = asyncAckParts.join('\n\n').trim();
          }

          let uiIntroText = finalReply || '';
          let uiOutroText = '';
          if (!uiBlockEntry && finalReply && typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.extractFencedBlock) {
            const fenced = AyuniBlocksBridge.extractFencedBlock(finalReply);
            if (fenced && fenced.blockEntry) {
              uiBlockEntry = fenced.blockEntry;
              uiIntroText = fenced.beforeText || '';
              uiOutroText = fenced.afterText || '';
              finalReply = fenced.cleanedText;
            }
          }
          const blockMdFallback = (uiBlockEntry && uiBlockEntry.spec && typeof AyuniBlocks !== 'undefined' && AyuniBlocks.toMarkdownSummary)
            ? AyuniBlocks.toMarkdownSummary(uiBlockEntry.spec)
            : '';
          const turnTextToSave = finalReply || blockMdFallback || '…';
          const blockMeta = uiBlockEntry ? { block: uiBlockEntry, hasOwnText: !!String(finalReply || '').trim() } : null;
          if (!sess.committed) this.commitTurn(sess, turnTextToSave, false, blockMeta);

          if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen()) {
            const pdfReplyText = String(finalReply || '').trim();
            if (pdfReplyText) {
              const rBox = document.getElementById('pdfSelectionResultBox');
              if (rBox) rBox.textContent = pdfReplyText;
              if (WorkModePdfReader.isFullscreen && typeof WorkModePdfReader.showFullscreenReplyBubble === 'function') {
                WorkModePdfReader.showFullscreenReplyBubble(pdfReplyText);
              }
            }
          }

          let ok = true;
          if (isSilentText) {
            sess.doneStream = true;
            sess.finished = true;
            wake();
            AppState.currentSentence = '';
            AppState.currentAnnounce = '';
            AppState.lastTurnAt = Date.now();
            this.setState('idle');
            UI.updateIdleArchivePrompt();
            if (uiBlockEntry && typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.renderIntoPersonaBubble) {
              AyuniBlocksBridge.renderIntoPersonaBubble(uiBlockEntry, { introText: uiIntroText, outroText: uiOutroText });
            } else if (finalReply && typeof UI !== 'undefined' && UI.setPersonaCaption) {
              UI.setPersonaCaption(finalReply, 0, { textReply: true });
            }
            if (typeof UI !== 'undefined' && UI.renderStateUI) {
              UI.renderStateUI();
            }
          } else {
            // 语音模式：若模型未出口语文本（如 direct 工具直出），则播报本地精简确认语
            if (!sess.interrupted) {
              if (directBubbleParts.length > 0 && !emitted) {
                const spokenDirect = (directSpokenParts.join(' ') || finalReply.replace(/[#*`_\[\]()]/g, '')).trim();
                if (spokenDirect) push(spokenDirect, false);
              } else if (uiBlockEntry && typeof AyuniBlocks !== 'undefined' && AyuniBlocks.getVoiceSummary) {
                const spokenUi = AyuniBlocks.getVoiceSummary(uiBlockEntry.spec, finalReply || '');
                const restUi = spokenUi.slice(emitted).trim();
                if (restUi) push(restUi, false);
              } else {
                const rest = (modelReply || finalReply).slice(emitted).trim();
                if (rest) push(rest, false);
              }
              if (uiBlockEntry && typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.renderIntoPersonaBubble) {
                AyuniBlocksBridge.renderIntoPersonaBubble(uiBlockEntry, { introText: uiIntroText, outroText: uiOutroText });
              }
            }
            sess.doneStream = true;
            wake();
            ok = await loopP;
            sess.finished = true;
            if (ok) this.afterSpeakDone();
          }

          if (authGatePayload && typeof LinuxSandboxAPI !== 'undefined' && LinuxSandboxAPI.mountGateCard) {
            const gatePayloadCopy = authGatePayload;
            const isEnGate = !!(typeof AppState !== 'undefined' && AppState.settings && /^en/i.test(String(AppState.settings.lang || AppState.settings.language || '')));
            setTimeout(function () {
              LinuxSandboxAPI.mountGateCard(gatePayloadCopy, { isEn: isEnGate });
            }, 80);
          }

          if (controlFlags.holdResult && typeof PersonaManager !== 'undefined') {
            PersonaManager.holdResult();
          }
          if (controlFlags.resumeResult && ok && typeof PersonaManager !== 'undefined') {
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
          if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.archiveAndClearCurrentSession) ArchivedDocStore.archiveAndClearCurrentSession();
          else if (typeof SessionDocStore !== 'undefined' && SessionDocStore.clear) SessionDocStore.clear();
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
          if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.archiveAndClearCurrentSession) ArchivedDocStore.archiveAndClearCurrentSession();
          else if (typeof SessionDocStore !== 'undefined' && SessionDocStore.clear) SessionDocStore.clear();
          UI.updateIdleArchivePrompt();
          if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();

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

      if (typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.attachHandlers) {
        AyuniBlocksBridge.attachHandlers({
          onSubmitAskUi: function (evt) {
            try {
              if (typeof AppState !== 'undefined' && Array.isArray(AppState.turns) && evt && evt.toolCallId) {
                for (let ti = AppState.turns.length - 1; ti >= 0; ti--) {
                  const trn = AppState.turns[ti];
                  if (trn && trn.block && trn.block.toolCallId === evt.toolCallId) {
                    trn.block.resolved = evt.payload;
                    if (typeof Store !== 'undefined' && Store.saveTurns) Store.saveTurns(AppState.turns);
                    break;
                  }
                }
              }
            } catch (_) {}
            const p = (evt && evt.payload) || {};
            let userMsg = '';
            if (p.type === 'choice') {
              const picked = Array.isArray(p.selected_labels) && p.selected_labels.length ? p.selected_labels.join('、') : (Array.isArray(p.selected_ids) ? p.selected_ids.join(', ') : '');
              userMsg = '已选择：' + (picked || '（未选项）') + (p.custom_note ? ('；补充：' + p.custom_note) : '');
            } else if (p.type === 'form') {
              const vals = p.values || {};
              const pairs = Object.keys(vals).map(function (k) { return k + '=' + vals[k]; }).join('，');
              userMsg = '已提交表单：' + pairs;
            } else if (p.type === 'confirm') {
              userMsg = p.confirmed
                ? ('已确认执行：' + ((evt.spec && evt.spec.title) || p.action || '操作'))
                : ('已取消：' + ((evt.spec && evt.spec.title) || p.action || '操作'));
            } else {
              userMsg = '交互提交：' + JSON.stringify(p);
            }
            if (typeof Conversation !== 'undefined' && typeof Conversation.runTurn === 'function') {
              Conversation.runTurn(userMsg);
            }
          },
          onFollowup: function (promptText) {
            if (promptText && typeof Conversation !== 'undefined' && typeof Conversation.runTurn === 'function') {
              Conversation.runTurn(String(promptText));
            }
          },
          onDiffAccept: function (diffData) {
            const txt = (diffData && diffData.after) ? String(diffData.after) : '';
            if (txt && navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(txt).catch(function () {});
            }
            if (typeof UI !== 'undefined' && UI.toast) {
              UI.toast('已采纳并复制修改稿', 'success');
            }
          }
        });
      }
