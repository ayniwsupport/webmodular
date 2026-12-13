'use strict';

/* ============================================================================
       * 13. 应用安全启动入口
       * ============================================================================ */
      /* ================= 个性管理器 PersonaManager =================
       * 独立常驻的调度器：随页面（引导完成后）启动，离开页面终止，自带 1 秒节拍的事件循环，不阻塞对话流程。
       * 保持常驻运行，全程仅以页面文字（气泡）呈现个性化内容，不占用主对话语音播报通道。
       * 说什么、什么时候说，全部由大模型根据状态快照决定；没有配置 API Key 时不产生任何个性化内容。 */
      const PM_FREQ = {
        low: { hb: 150000, min: 15000, cap: 20, nMin: 60, nMax: 300 },
        normal: { hb: 75000, min: 8000, cap: 50, nMin: 30, nMax: 150 },
        high: { hb: 35000, min: 5000, cap: 120, nMin: 15, nMax: 80 }
      };
      const PM_FREQ_TEXT = {
        'zh-CN': { label: 'Ayn 互动频率', low: '安静', normal: '适中', high: '活跃' },
        'zh-TW': { label: 'Ayn 互動頻率', low: '安靜', normal: '適中', high: '活躍' },
        'en-US': { label: 'Ayn interaction level', low: 'Quiet', normal: 'Balanced', high: 'Lively' },
        'ja-JP': { label: 'Ayn の話しかけ頻度', low: '控えめ', normal: '標準', high: '積極的' },
        'ko-KR': { label: 'Ayn 상호작용 빈도', low: '조용히', normal: '보통', high: '활발히' },
        'fr-FR': { label: 'Fréquence d’interaction d’Ayn', low: 'Discret', normal: 'Équilibré', high: 'Vivant' },
        'es-ES': { label: 'Frecuencia de interacción de Ayn', low: 'Callado', normal: 'Equilibrado', high: 'Animado' }
      };
      const UNIFIED_TRIGGER_BY_FREQ = {
        high: {
          weights: { idle: 0.25, stale: 0.25, ctx: 0.25, rot: 0.25 },
          silentThreshold: 0.45,
          expressThreshold: 0.56,
          minExpressGapSec: 22,
          minSilentCooldownSec: 120,
          heartbeatSec: 25,
          maxClues: 4,
          ttlMs: 30 * 60 * 1000,
          allowExternal: true,
          busyTypingPenalty: 0.35,
          recentTurnPenalty: 0.22
        },
        normal: {
          weights: { idle: 0.32, stale: 0.25, ctx: 0.23, rot: 0.20 },
          silentThreshold: 0.58,
          expressThreshold: 0.72,
          minExpressGapSec: 55,
          minSilentCooldownSec: 240,
          heartbeatSec: 60,
          maxClues: 3,
          ttlMs: 30 * 60 * 1000,
          allowExternal: true,
          busyTypingPenalty: 0.38,
          recentTurnPenalty: 0.25
        },
        low: {
          weights: { idle: 0.42, stale: 0.22, ctx: 0.20, rot: 0.16 },
          silentThreshold: 0.76,
          expressThreshold: 0.88,
          minExpressGapSec: 150,
          minSilentCooldownSec: 480,
          heartbeatSec: 140,
          maxClues: 2,
          ttlMs: 45 * 60 * 1000,
          allowExternal: false,
          busyTypingPenalty: 0.42,
          recentTurnPenalty: 0.30
        }
      };

      const SILENT_TRIGGER_CONFIG = {
        idleStartSec: 60,
        idleFullSec: 300,
        recentTurnGraceSec: 25,
        sourceCooldownMs: {
          vault_todos: 600 * 1000,
          bookmarks: 1800 * 1000,
          services: 900 * 1000,
          external_clue: 1800 * 1000
        }
      };

      const LocalSilentTaskScheduler = {
        running: null,
        lastFinishedAt: 0,
        lastEvalAt: 0,
        lastSourceAt: {
          vault_todos: 0,
          bookmarks: 0,
          services: 0,
          external_clue: 0
        },
        bookmarkCursor: 0,
        clues: [],
        lastContextSig: '',
        lastContextChangedAt: 0,

        getFreqKey: function () {
          const fk = (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.personaFreq) || 'high';
          return UNIFIED_TRIGGER_BY_FREQ[fk] ? fk : 'high';
        },

        getProfile: function () {
          return UNIFIED_TRIGGER_BY_FREQ[this.getFreqKey()] || UNIFIED_TRIGGER_BY_FREQ.high;
        },

        getWeights: function () {
          return this.getProfile().weights;
        },

        pruneExpired: function (now) {
          const tNow = now || Date.now();
          this.clues = (this.clues || []).filter(function (c) {
            return c && !c.consumed && (tNow - (c.createdAt || 0)) < (c.ttlMs || 1800000);
          });
          return this.clues;
        },

        getFreshClues: function (limit) {
          const fresh = this.pruneExpired(Date.now());
          return fresh.slice(-(limit || 4));
        },

        consumeClue: function (clueId) {
          if (!clueId) return;
          for (let i = 0; i < this.clues.length; i++) {
            if (this.clues[i].id === clueId) {
              this.clues[i].consumed = true;
              break;
            }
          }
          this.pruneExpired(Date.now());
        },

        addClue: function (source, title, summary, ttlMs) {
          const cleanSummary = String(summary || '').replace(/\s+/g, ' ').trim().slice(0, 140);
          if (!cleanSummary) return null;
          const prof = this.getProfile();
          const now = Date.now();
          this.pruneExpired(now);
          const item = {
            id: 'sclue_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 6),
            source: source,
            title: String(title || source).slice(0, 48),
            summary: cleanSummary,
            createdAt: now,
            ttlMs: ttlMs || prof.ttlMs,
            consumed: false
          };
          this.clues.push(item);
          while (this.clues.length > prof.maxClues) {
            this.clues.shift();
          }
          return item;
        },

        trackContextChange: function (now) {
          const docOpen = !!(typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen && WorkModePdfReader.isOpen());
          const bmCount = (typeof BookmarkStore !== 'undefined' && BookmarkStore.getEnabled) ? BookmarkStore.getEnabled().length : 0;
          const sig = [
            AppState.workMode ? '1' : '0',
            docOpen ? '1' : '0',
            AppState.sessionInputMode || 'none',
            String(bmCount)
          ].join('|');
          if (sig !== this.lastContextSig) {
            this.lastContextSig = sig;
            this.lastContextChangedAt = now;
            return true;
          }
          return false;
        },

        canPassBaseGates: function (now) {
          if (!Store.hasActiveApiKey()) return false;
          if (AppState.archiving) return false;
          if (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking') return false;
          const locked = !!(typeof LockScreen !== 'undefined' && LockScreen.locked);
          const obEl = document.getElementById('onboardingModal');
          const obOpen = !!(obEl && !obEl.classList.contains('hidden'));
          const wsEl = document.getElementById('workspaceModal');
          const wsOpen = !!(wsEl && !wsEl.classList.contains('hidden'));
          if (locked || obOpen || wsOpen) return false;
          return true;
        },

        canPassSilentHardGates: function (now) {
          if (!this.canPassBaseGates(now)) return false;
          if (this.running) return false;
          const prof = this.getProfile();
          if (this.lastFinishedAt > 0 && (now - this.lastFinishedAt) < prof.minSilentCooldownSec * 1000) {
            return false;
          }
          this.pruneExpired(now);
          if (this.clues.length >= prof.maxClues) {
            return false;
          }
          return true;
        },

        computeUnifiedScore: function (now) {
          const prof = this.getProfile();
          const w = prof.weights;
          const freqKey = this.getFreqKey();

          // 1. 空闲与时间推进因子 fIdle (60s 起步，300s 满 1.0；活跃档在首次开场/初始空闲时保留基础陪伴度)
          const lastAct = Math.max(AppState.lastTurnAt || 0, AppState.lastSpeakEndAt || 0, PersonaManager.openedAt || now);
          const idleSec = Math.max(0, (now - lastAct) / 1000);
          const span = Math.max(1, SILENT_TRIGGER_CONFIG.idleFullSec - SILENT_TRIGGER_CONFIG.idleStartSec);
          let fIdle = Math.max(0, Math.min(1, (idleSec - SILENT_TRIGGER_CONFIG.idleStartSec) / span));
          if (freqKey === 'high' && fIdle < 0.35) fIdle = 0.35;
          else if (freqKey === 'normal' && fIdle < 0.15) fIdle = 0.15;

          // 2. 线索缺口与新鲜度因子 fStale
          this.pruneExpired(now);
          let fStale = 1.0;
          if (this.clues.length > 0) {
            const fillRatio = Math.min(1, this.clues.length / Math.max(1, prof.maxClues));
            const oldestAgeMin = (now - Math.min.apply(null, this.clues.map(function (c) { return c.createdAt || now; }))) / 60000;
            const ageBoost = Math.min(0.45, Math.max(0, oldestAgeMin / 30) * 0.45);
            fStale = Math.max(0.15, Math.min(1, (1 - fillRatio * 0.75) + ageBoost));
          }

          // 3. 语境变化因子 cCtx
          this.trackContextChange(now);
          const ctxRecent = this.lastContextChangedAt > 0 && (now - this.lastContextChangedAt) <= 90000;
          let cCtx = 0.35;
          if (ctxRecent) {
            cCtx = 0.88;
          } else if (AppState.workMode) {
            cCtx = 0.60;
          } else if (freqKey === 'high') {
            cCtx = 0.55;
          } else if (!AppState.turns || AppState.turns.length < 2) {
            cCtx = 0.25;
          }

          // 4. 轮转与表达间隔因子 rRot
          const srcKeys = Object.keys(SILENT_TRIGGER_CONFIG.sourceCooldownMs);
          let maxRot = 0;
          for (let i = 0; i < srcKeys.length; i++) {
            const sk = srcKeys[i];
            if (sk === 'external_clue' && !prof.allowExternal) continue;
            const cd = SILENT_TRIGGER_CONFIG.sourceCooldownMs[sk];
            const prev = this.lastSourceAt[sk] || 0;
            const ratio = prev > 0 ? Math.min(1, (now - prev) / cd) : 0.85;
            if (ratio > maxRot) maxRot = ratio;
          }
          const lastSaidAt = (PersonaManager.said && PersonaManager.said.length)
            ? (PersonaManager.said[PersonaManager.said.length - 1].at || 0)
            : 0;
          const gapRatio = lastSaidAt > 0
            ? Math.min(1, Math.max(0, ((now - lastSaidAt) / 1000) / Math.max(1, prof.minExpressGapSec * 2)))
            : 0.80;
          const rRot = Math.max(maxRot, gapRatio);

          // 5. 防扰惩罚 pBusy
          let pBusy = 0;
          const tInp = document.getElementById('textSessionInput');
          const pdfInp = document.getElementById('pdfFsTextInput') || document.getElementById('pdfTextSelectionInput');
          const hasDraftText = !!((tInp && String(tInp.value || '').trim()) || (pdfInp && String(pdfInp.value || '').trim()));
          if (hasDraftText) {
            pBusy += prof.busyTypingPenalty;
          }
          if (AppState.lastTurnAt > 0 && ((now - AppState.lastTurnAt) / 1000) < SILENT_TRIGGER_CONFIG.recentTurnGraceSec) {
            pBusy += prof.recentTurnPenalty;
          }
          if (lastSaidAt > 0 && ((now - lastSaidAt) / 1000) < prof.minExpressGapSec) {
            pBusy += 0.30;
          }

          const score = w.idle * fIdle + w.stale * fStale + w.ctx * cCtx + w.rot * rRot - pBusy;
          return {
            freqKey: freqKey,
            weights: w,
            score: Number(score.toFixed(4)),
            silentThreshold: prof.silentThreshold,
            expressThreshold: prof.expressThreshold,
            breakdown: {
              fIdle: Number(fIdle.toFixed(3)),
              fStale: Number(fStale.toFixed(3)),
              cCtx: Number(cCtx.toFixed(3)),
              rRot: Number(rRot.toFixed(3)),
              pBusy: Number(pBusy.toFixed(3))
            }
          };
        },

        pickBestSource: function (now) {
          const prof = this.getProfile();
          const scd = SILENT_TRIGGER_CONFIG.sourceCooldownMs;
          const candidates = [];

          const mems = Array.isArray(AppState.memories) ? AppState.memories : [];
          let openTodoCount = 0;
          for (let i = 0; i < Math.min(mems.length, 6); i++) {
            const todos = Array.isArray(mems[i].todos) ? mems[i].todos : [];
            openTodoCount += todos.filter(function (td) { return td && !td.done; }).length;
          }
          const memElapsed = now - (this.lastSourceAt.vault_todos || 0);
          if ((mems.length > 0 || openTodoCount > 0) && memElapsed >= scd.vault_todos * 0.5) {
            let sMem = 0.55;
            if (openTodoCount > 0) sMem += 0.25;
            if (memElapsed >= scd.vault_todos) sMem += 0.20;
            candidates.push({ source: 'vault_todos', score: sMem, openTodoCount: openTodoCount });
          }

          const bms = (typeof BookmarkStore !== 'undefined' && BookmarkStore.getEnabled) ? BookmarkStore.getEnabled() : [];
          const bmElapsed = now - (this.lastSourceAt.bookmarks || 0);
          if (bms.length > 0 && bmElapsed >= scd.bookmarks * 0.5) {
            let sBm = 0.50;
            if (bmElapsed >= scd.bookmarks) sBm += 0.30;
            candidates.push({ source: 'bookmarks', score: sBm, bookmarks: bms });
          }

          const enabledSrvs = (typeof ServiceRegistry !== 'undefined' && ServiceRegistry.getEnabled) ? ServiceRegistry.getEnabled() : [];
          const srvElapsed = now - (this.lastSourceAt.services || 0);
          if (enabledSrvs.length > 0 && srvElapsed >= scd.services * 0.5) {
            let sSrv = 0.40;
            if (srvElapsed >= scd.services) sSrv += 0.25;
            candidates.push({ source: 'services', score: sSrv, services: enabledSrvs });
          }

          const extElapsed = now - (this.lastSourceAt.external_clue || 0);
          if (prof.allowExternal && this.clues.length <= 1 && extElapsed >= scd.external_clue) {
            const profData = (typeof UserProfile !== 'undefined' && UserProfile.load) ? UserProfile.load() : null;
            const focusList = (profData && Array.isArray(profData.focusTopics)) ? profData.focusTopics : [];
            if (focusList.length > 0 || bms.length > 0) {
              candidates.push({
                source: 'external_clue',
                score: 0.50,
                focusText: focusList.slice(0, 2).map(function (x) { return x.text; }).join('、')
              });
            }
          }

          if (!candidates.length) return null;
          candidates.sort(function (a, b) { return b.score - a.score; });
          return candidates[0];
        },

        runSilentSource: async function (cand, now) {
          const srcName = cand.source;
          this.lastSourceAt[srcName] = now;

          if (srcName === 'vault_todos') {
            const mems = Array.isArray(AppState.memories) ? AppState.memories : [];
            const todoLines = [];
            const titleLines = [];
            for (let i = 0; i < Math.min(mems.length, 4); i++) {
              const m = mems[i];
              if (m && m.title) titleLines.push(String(m.title).slice(0, 28));
              const todos = Array.isArray(m && m.todos) ? m.todos : [];
              for (let j = 0; j < todos.length && todoLines.length < 2; j++) {
                if (todos[j] && !todos[j].done && todos[j].text) {
                  todoLines.push(String(todos[j].text).slice(0, 48));
                }
              }
            }
            if (todoLines.length) {
              return this.addClue('vault_todos', '待办线索', '待办提醒：' + todoLines.join('；'));
            }
            if (titleLines.length) {
              return this.addClue('vault_todos', '记忆线索', '近期记忆主题：' + titleLines.slice(0, 2).join('、'));
            }
            return null;
          }

          if (srcName === 'bookmarks') {
            const bms = cand.bookmarks || [];
            if (!bms.length || typeof fetch !== 'function') return null;
            const idx = this.bookmarkCursor % bms.length;
            this.bookmarkCursor = (idx + 1) % bms.length;
            const bm = bms[idx];
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(function () { controller.abort(); }, 7000) : null;
            try {
              const fetched = await WebFetcher.fetchReadableUrl(bm.url, { signal: controller ? controller.signal : undefined, timeoutMs: 7000 });
              if (!fetched || !fetched.ok) return null;
              const rawTxt = fetched.text;
              const snippet = String(rawTxt || '')
                .replace(/^Title:.*$/gim, '')
                .replace(/^URL Source:.*$/gim, '')
                .replace(/https?:\/\/\S+/g, '')
                .replace(/\[[^\]]*\]\([^)]*\)/g, '')
                .replace(/[#>*`\-_=]+/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 110);
              if (snippet.length < 12) return null;
              return this.addClue('bookmarks', bm.title, '书签[' + bm.tag + '] ' + bm.title + '：' + snippet);
            } catch (_) {
              return null;
            } finally {
              if (timer) clearTimeout(timer);
            }
          }

          if (srcName === 'services') {
            const srvs = cand.services || [];
            const picked = srvs[0];
            if (!picked || typeof RealtimeDataService === 'undefined') return null;
            if (picked.id === 'fx') {
              const fxRes = await RealtimeDataService.executeQuery({ service: 'fx', from: 'USD', to: 'CNY', amount: 1 });
              if (fxRes && fxRes.ok && fxRes.contextLine) {
                return this.addClue('services', '汇率参考', String(fxRes.contextLine).slice(0, 110), 20 * 60 * 1000);
              }
            } else if (picked.id === 'crypto') {
              const cRes = await RealtimeDataService.executeQuery({ service: 'crypto', coin: 'bitcoin', vs: 'usd' });
              if (cRes && cRes.ok && cRes.contextLine) {
                return this.addClue('services', '行情参考', String(cRes.contextLine).slice(0, 110), 15 * 60 * 1000);
              }
            }
            return null;
          }

          if (srcName === 'external_clue') {
            const q = String(cand.focusText || '').trim();
            if (!q || typeof fetch !== 'function') return null;
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(function () { controller.abort(); }, 7500) : null;
            try {
              const fetched = await WebFetcher.fetchReadableUrl('http://duckduckgo.com/html/?q=' + encodeURIComponent(q), { signal: controller ? controller.signal : undefined, timeoutMs: 7500 });
              if (!fetched || !fetched.ok) return null;
              const rawTxt = fetched.text;
              const line = String(rawTxt || '')
                .split('\n')
                .map(function (s) { return s.replace(/\[[^\]]*\]\([^)]*\)/g, '').replace(/[#>*`]+/g, '').trim(); })
                .find(function (s) { return s.length >= 16 && s.length <= 120 && !/^https?:\/\//i.test(s); });
              if (!line) return null;
              return this.addClue('external_clue', q, '关注线索(' + q + ')：' + line);
            } catch (_) {
              return null;
            } finally {
              if (timer) clearTimeout(timer);
            }
          }

          return null;
        },

        triggerSilentIfNeeded: function (now, evalRes) {
          const tNow = now || Date.now();
          if (tNow - this.lastEvalAt < 15000) return false;
          this.lastEvalAt = tNow;
          if (!this.canPassSilentHardGates(tNow)) return false;

          const res = evalRes || this.computeUnifiedScore(tNow);
          if (res.score < res.silentThreshold) return false;

          const cand = this.pickBestSource(tNow);
          if (!cand) return false;

          const self = this;
          this.running = { source: cand.source, startedAt: tNow };
          Logger.debug('persona.silent', '本地统一算法触发静默任务', {
            freq: res.freqKey,
            weights: res.weights,
            source: cand.source,
            score: res.score,
            silentThreshold: res.silentThreshold,
            breakdown: res.breakdown
          });

          (async function () {
            try {
              const added = await self.runSilentSource(cand, Date.now());
              if (added) {
                Logger.info('persona.silent', '静默线索已存入池', {
                  id: added.id,
                  source: added.source,
                  cluesCount: self.clues.length
                });
              }
            } catch (e) {
              Logger.warn('persona.silent', '静默任务执行异常（已静默忽略）', {
                source: cand.source,
                error: e && e.message ? e.message : String(e)
              });
            } finally {
              self.running = null;
              self.lastFinishedAt = Date.now();
            }
          })();
          return true;
        },

        maybeEvaluateAndTrigger: function (now) {
          return this.triggerSilentIfNeeded(now, null);
        }
      };

      const PersonaManager = {
        started: false, timer: 0, busy: false, queue: [], nextCheckAt: 0, lastCallAt: 0, callLog: [],
        said: [], holdUntil: 0, heldText: '', openedAt: 0, listenStartedAt: 0, quiet: 0,
        mineAt: 0, lastProgressAt: 0, hiddenAt: 0, pending: [],
        URGENT: { task_done: 1, task_failed: 1, user_hold: 1 },

        cfg: function () {
          const fk = (typeof LocalSilentTaskScheduler !== 'undefined')
            ? LocalSilentTaskScheduler.getFreqKey()
            : ((AppState.settings && AppState.settings.personaFreq) || 'high');
          const p = UNIFIED_TRIGGER_BY_FREQ[fk] || UNIFIED_TRIGGER_BY_FREQ.high;
          return {
            hb: p.heartbeatSec * 1000,
            min: p.minExpressGapSec * 1000,
            cap: fk === 'high' ? 120 : (fk === 'normal' ? 50 : 20),
            nMin: Math.max(15, Math.round(p.heartbeatSec * 0.6)),
            nMax: Math.max(60, p.heartbeatSec * 2)
          };
        },
        applyFreq: function () { this.nextCheckAt = Date.now() + this.cfg().hb; },

        start: function () {
          if (this.started || !AppState.settings.onboarded) return;
          this.started = true;
          this.openedAt = Date.now();
          this.applyFreq();
          const self = this;
          this.timer = setInterval(function () { self.tick(); }, 1000);
          document.addEventListener('visibilitychange', function () {
            if (document.hidden) { self.hiddenAt = Date.now(); return; }
            const away = self.hiddenAt ? Math.round((Date.now() - self.hiddenAt) / 1000) : 0;
            self.hiddenAt = 0;
            if (away >= 60) self.emit('user_returned', { awaySec: away });
          });
          Logger.info('persona', '个性管理器已启动（本地统一触发）');
          this.emit('app_open', {});
        },
        stop: function () {
          clearInterval(this.timer);
          this.started = false;
        },
        emit: function (type, data) {
          if (type === 'listening_started') this.listenStartedAt = Date.now();
          if (type === 'listening_stopped') this.listenStartedAt = 0;
          this.queue.push({ type: type, data: data || {}, at: Date.now() });
          if (this.queue.length > 12) {
            const urgent = this.queue.filter(function (e) { return PersonaManager.URGENT[e.type]; });
            const rest = this.queue.filter(function (e) { return !PersonaManager.URGENT[e.type]; }).slice(-4);
            this.queue = urgent.concat(rest);
          }
          this.kick();
        },
        kick: function () {
          const self = this;
          setTimeout(function () { self.process(); }, 0);
        },
        // 对话回复播完后：若用户仍沉默几秒，给个性管理器一次“补一句”的机会；管理器自己的播报不再触发
        afterSpeak: function () {
          const mine = this.mineAt && Date.now() - this.mineAt < 120000;
          this.mineAt = 0;
          if (!mine && this.started) {
            const turnAt = AppState.lastTurnAt;
            const self = this;
            setTimeout(function () {
              if (AppState.convState === 'idle' && AppState.lastTurnAt === turnAt) self.emit('after_reply_pause', {});
            }, 6000);
          }
          this.kick();
        },
        onListenStopped: function () {
          AppState.currentAnnounce = '';
          this.pending = [];
          this.emit('listening_stopped', {});
        },
        holdResult: function () {
          if (AppState.convState === 'speaking' && AppState.currentAnnounce) {
            this.heldText = AppState.currentAnnounce;
            AppState.currentAnnounce = '';
            Conversation.stopSpeaking();
            Conversation.setState('idle');
          } else if (!this.queue.some(function (e) { return PersonaManager.URGENT[e.type] && e.type !== 'user_hold'; })) {
            return false;
          }
          this.holdUntil = Date.now() + 90000;
          this.emit('user_hold', {});
          return true;
        },
        resumeResult: function () {
          if (!this.heldText && this.holdUntil <= Date.now()) return false;
          this.holdUntil = 0;
          if (this.heldText) {
            const h = this.heldText;
            this.heldText = '';
            this.speak(h, true);
          }
          this.kick();
          return true;
        },
        underHourlyCap: function () {
          const now = Date.now();
          this.callLog = this.callLog.filter(function (x) { return now - x < 3600000; });
          return this.callLog.length < this.cfg().cap;
        },
        snapshot: function (ev, listening) {
          const now = Date.now();
          const T = TaskBrain.state || {};
          const persona = getPersonaMeta();
          const r = T.running;
          const d = new Date();
          return {
            trigger: { type: ev.type, data: ev.data, agoSec: Math.round((now - ev.at) / 1000) },
            state: {
              listening: listening,
              convState: AppState.convState,
              proactivity: AppState.settings.personaFreq || 'high',
              targetLanguage: t('llmReplyLang'),
              localTime: d.toLocaleTimeString(),
              localHour: d.getHours(),
              weekday: d.getDay(),
              sinceAppOpenSec: Math.round((now - (this.openedAt || now)) / 1000),
              listeningSec: this.listenStartedAt ? Math.round((now - this.listenStartedAt) / 1000) : 0,
              turnsThisSession: AppState.turns.length,
              secondsSinceLastTurn: AppState.lastTurnAt ? Math.round((now - AppState.lastTurnAt) / 1000) : null,
              quietHeartbeatsInRow: this.quiet
            },
            work: (function () {
              const isToday = function (ts) {
                if (!ts) return false;
                const td = new Date(ts);
                return td.getFullYear() === d.getFullYear() &&
                  td.getMonth() === d.getMonth() &&
                  td.getDate() === d.getDate();
              };
              const rToday = r && isToday(r.runStartedAt || r.createdAt || now) ? r : null;
              const qToday = (T.queue || []).filter(function (q) {
                return isToday((q && (q.createdAt || q.runStartedAt)) || now);
              });
              const doneToday = (T.completed || []).filter(function (x) {
                return isToday((x && (x.finishedAt || x.createdAt)) || now);
              }).slice(0, 2).map(function (x) {
                return { title: x.title, status: x.status, agoSec: Math.round((now - (x.finishedAt || now)) / 1000) };
              });
              return {
                running: rToday ? { title: rToday.title, stage: rToday.stage, elapsedSec: Math.round((now - (rToday.runStartedAt || rToday.createdAt || now)) / 1000) } : null,
                queued: qToday.length,
                recentDone: doneToday,
                unread: doneToday.length ? (T.unreadCount || 0) : 0
              };
            })(),
            persona: persona.label,
            userProfile: (typeof UserProfile !== 'undefined') ? UserProfile.getPromptContext() : '',
            memories: (AppState.memories || []).slice(0, 3).map(function (m) {
              return { title: String(m.title || '').slice(0, 30), points: (Array.isArray(m.points) ? m.points : []).slice(0, 2).map(function (p) { return String(p).slice(0, 40); }) };
            }),
            silentClues: (typeof LocalSilentTaskScheduler !== 'undefined')
              ? LocalSilentTaskScheduler.getFreshClues(3).map(function (c) {
                  return { id: c.id, source: c.source, title: c.title, summary: c.summary, ageSec: Math.round((now - c.createdAt) / 1000) };
                })
              : [],
            recentTurns: AppState.turns.slice(-6).map(function (x) { return { role: x.role, text: String(x.text || '').slice(0, 70) }; }),
            said: this.said.slice(-6).map(function (x) { return { text: x.text, agoSec: Math.round((now - x.at) / 1000) }; })
          };
        },
        askModel: async function (ev, listening) {
          const active = Store.getActiveProviderConfig();
          const persona = getPersonaMeta();
          const system = [
            'You are the Persona Manager of Ayn, a voice companion that should feel alive, attentive and personal, like a companion who is genuinely with the user. You never answer the user\'s questions. From the JSON state you receive, you craft a natural, brief companion remark or caption.',
            'Persona (Ayn must sound exactly like this, in word choice, rhythm and attitude): ' + persona.prompt,
            'STRICT LANGUAGE RULE: You MUST write "text" strictly in ' + t('llmReplyLang') + ' ONLY, even if memories, userProfile, recentTurns, silentClues, or state.said contain Chinese or other languages. Never mix languages.',
            'Use natural spoken style in ' + t('llmReplyLang') + ', no Markdown, no emoji, no stage directions.',
            'Output ONLY JSON: {"action":"caption","text":"..."}.',
            '"caption" = shown on the page as text only (never spoken aloud via TTS).',
            'Trigger types: app_open (page just opened: greet naturally for the hour and weekday, may mention recent chat, memories, silentClues or unread results); listening_started; listening_stopped (a short parting or "I\'ll be here" in persona); task_started; task_progress (a task has been running a while: a light progress remark with data.elapsedSec); task_done (data.summary is the factual result: present it in your persona voice, keep every key number and name, 2-4 sentences, never add facts); task_failed (briefly explain in persona, no technical details); user_hold (the user asked to hear a result later: acknowledge in one short phrase); user_returned (the user came back after data.awaySec seconds away); after_reply_pause (a few seconds after Ayn finished answering and the user stayed silent: a short natural follow-up, reaction or gentle question, only if it adds something); heartbeat (periodic check).',
            'Personalize: use specifics from recentTurns, memories, silentClues, work, the local hour, weekday and how long the user has been here. A light question, a small observation, a gentle nudge, a tiny joke or a thought tied to what the user talked about all work; adapt the kind of remark to the persona. Vary the form, never reuse wording or topics from state.said, never be generic.',
            'Stay short: at most 60 characters unless trigger is task_done or task_failed. Always prefer concise text captions that feel like small thoughts, observations, or gentle notes rather than interrupting voice flow.'
          ].join('\n');
          const out = await LLM.call({
            providerId: active.providerId,
            config: active.config,
            system: system,
            messages: [{ role: 'user', content: JSON.stringify(this.snapshot(ev, listening)) }],
            json: true,
            timeoutMs: 12000
          });
          return LLM.extractJson(out);
        },
        process: async function () {
          if (this.busy || !this.queue.length) return;
          const now = Date.now();
          const hasKey = Store.hasActiveApiKey();
          const isLocked = (typeof LockScreen !== 'undefined' && LockScreen.locked);
          const listening = !isLocked && !!AppState.settings.alwaysListen && hasKey;
          let idx = this.queue.findIndex(function (e) { return PersonaManager.URGENT[e.type]; });
          if (idx < 0) idx = 0;
          const ev = this.queue[idx];
          const urgent = !!this.URGENT[ev.type];
          if (urgent && listening && ev.type !== 'user_hold' &&
              (AppState.convState !== 'idle' || this.holdUntil > now) && now - ev.at < 60000) return;

          if (!urgent) {
            const activeBubbleEl = document.getElementById('personaBubble');
            const bubbleVisible = !!(activeBubbleEl && activeBubbleEl.classList.contains('show'));
            if (bubbleVisible || !hasKey || AppState.archiving || isLocked || AppState.convState !== 'idle') {
              this.queue.splice(idx, 1);
              return;
            }
            const sched = (typeof LocalSilentTaskScheduler !== 'undefined') ? LocalSilentTaskScheduler : null;
            const evalRes = sched ? sched.computeUnifiedScore(now) : { score: 1, expressThreshold: 0.5 };
            const isHighFreq = sched && sched.getFreqKey && sched.getFreqKey() === 'high';
            const bypassForEvent = (ev.type === 'app_open' && isHighFreq) || ev.type === 'user_returned' || ev.type === 'after_reply_pause';
            if (!bypassForEvent && evalRes.score < evalRes.expressThreshold) {
              this.queue.splice(idx, 1);
              return;
            }
            if (now - this.lastCallAt < this.cfg().min || !this.underHourlyCap()) {
              this.queue.splice(idx, 1);
              return;
            }
          }

          this.queue.splice(idx, 1);
          if (!hasKey) { this.deliver(ev, null, listening); return; }
          this.busy = true;
          this.lastCallAt = now;
          this.callLog.push(now);
          let out = null;
          try {
            out = await this.askModel(ev, listening);
          } catch (e) {
            Logger.warn('persona', '个性管理器请求失败', { type: ev.type, error: e && e.message ? e.message : String(e) });
          }
          this.busy = false;
          const lockedNow = (typeof LockScreen !== 'undefined' && LockScreen.locked);
          this.deliver(ev, out, !lockedNow && !!AppState.settings.alwaysListen && Store.hasActiveApiKey());
          if (this.queue.length) this.kick();
        },
        fallbackText: function (ev) {
          if (ev.type === 'task_done') return String(ev.data.summary || '');
          if (ev.type === 'task_failed') return t('taskStageError') + ': ' + (ev.data.title || '');
          return '';
        },
        deliver: function (ev, out, listening) {
          const isTask = ev.type === 'task_done' || ev.type === 'task_failed';
          let action = out && out.action ? String(out.action) : 'caption';
          let text = String((out && out.text) || '').replace(/[*#`]/g, '').trim();
          const c = this.cfg();
          this.nextCheckAt = Date.now() + c.hb;
          if (isTask && (!text || action === 'none')) {
            text = this.fallbackText(ev);
            action = (listening && !AppState.workMode) ? 'speak' : 'caption';
          }
          if (!text || action === 'none') {
            if (!isTask && ev.type === 'heartbeat') this.quiet++;
            return;
          }
          this.quiet = 0;
          text = TaskBrain.trimToSentences(text, isTask ? 280 : 100);
          action = (listening && !AppState.workMode) ? 'speak' : 'caption';
          Logger.info('persona', '个性管理器输出（本地统一裁决）', { type: ev.type, action: action, chars: text.length });
          if (isTask) {
            Conversation.appendSystemAssistantTurn(text, { taskId: ev.data.taskId, taskTitle: ev.data.title });
          }
          if (typeof LocalSilentTaskScheduler !== 'undefined' && Array.isArray(LocalSilentTaskScheduler.clues) && LocalSilentTaskScheduler.clues.length) {
            const topClue = LocalSilentTaskScheduler.clues[LocalSilentTaskScheduler.clues.length - 1];
            if (topClue && !topClue.consumed) {
              LocalSilentTaskScheduler.consumeClue(topClue.id);
            }
          }
          this.said.push({ text: text, at: Date.now() });
          if (this.said.length > 10) this.said.shift();
          if (typeof LockScreen !== 'undefined' && LockScreen.locked) {
            LockScreen.showPersonaCaption(text);
          } else {
            const curBubble = document.getElementById('personaBubble');
            if (!curBubble || !curBubble.classList.contains('show')) {
              UI.setPersonaCaption(text, 0, { textReply: true });
              if (!isTask && typeof Conversation !== 'undefined' && typeof Conversation.appendProactiveTurn === 'function') {
                Conversation.appendProactiveTurn(text);
              }
            }
          }
        },
        speak: function (text, isTask) {
          const clean = String(text || '').trim();
          if (!clean) return;
          if (AppState.workMode || (typeof LockScreen !== 'undefined' && LockScreen.locked) || !AppState.settings.alwaysListen || !Store.hasActiveApiKey()) {
            if (typeof LockScreen !== 'undefined' && LockScreen.locked) {
              LockScreen.showPersonaCaption(clean);
            } else {
              UI.setPersonaCaption(clean);
            }
            return;
          }
          AppState.currentAnnounce = isTask ? clean : '';
          this.mineAt = Date.now();
          UI.setPersonaCaption('');
          Conversation.speakReply(clean);
        },
        tick: function () {
          if (!this.started) return;
          const now = Date.now();
          if (this.queue.length) this.kick();
          if (this.heldText && this.holdUntil && now > this.holdUntil) {
            const h = this.heldText;
            this.heldText = '';
            this.holdUntil = 0;
            this.speak(h, true);
          }
          if (this.pending.length && this.holdUntil <= now) {
            const p = this.pending.shift();
            if (now - p.at <= (p.isTask ? 180000 : 45000)) this.speak(p.text, p.isTask);
          }
          const r = TaskBrain.state && TaskBrain.state.running;
          if (r && !document.hidden && now - (r.runStartedAt || now) > 20000 && now - this.lastProgressAt > 35000) {
            this.lastProgressAt = now;
            this.emit('task_progress', { title: r.title, elapsedSec: Math.round((now - r.runStartedAt) / 1000) });
          }
          if (document.hidden) return;

          const sched = (typeof LocalSilentTaskScheduler !== 'undefined') ? LocalSilentTaskScheduler : null;
          if (sched && sched.canPassBaseGates(now)) {
            const evalRes = sched.computeUnifiedScore(now);
            sched.triggerSilentIfNeeded(now, evalRes);
            if (!this.busy && !this.queue.length && now >= this.nextCheckAt && evalRes.score >= evalRes.expressThreshold) {
              this.nextCheckAt = now + this.cfg().hb;
              this.emit('heartbeat', { unifiedScore: evalRes.score, freq: evalRes.freqKey });
            }
          }
        }
      };
      window.addEventListener('pagehide', function () {
        PersonaManager.stop();
        try { tts.cancel(); stt.stop(); meter.stop(); } catch (e) { /* 忽略 */ }
      });
