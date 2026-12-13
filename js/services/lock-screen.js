'use strict';

/* ============================================================================
       * 9.9 强制密码锁屏系统（引导必设密码、加盐 SHA-256 存储、锁屏保留 PersonaManager 后台调度）
       * ============================================================================ */
      const LockScreen = {
        MIN_LEN: 4,
        draftPwd: '',
        draftConfirm: '',
        locked: false,
        pendingLockAfterSummary: false,
        pendingLockReason: '',
        captionTimer: 0,

        loadRecord: function () {
          try {
            const raw = safeGetItem(STORAGE_KEYS.LOCK);
            const parsed = raw ? JSON.parse(raw) : null;
            if (parsed && typeof parsed === 'object' && parsed.hash && parsed.salt) {
              return {
                salt: String(parsed.salt),
                hash: String(parsed.hash),
                setAt: Number(parsed.setAt) || 0
              };
            }
          } catch (e) { /* 忽略 */ }
          return null;
        },

        hasPasswordConfigured: function () {
          return !!this.loadRecord();
        },

        hashPassword: async function (password, salt) {
          const enc = new TextEncoder();
          const data = enc.encode(String(salt) + ':' + String(password));
          if (window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
            const buf = await window.crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(buf)).map(function (b) {
              return b.toString(16).padStart(2, '0');
            }).join('');
          }
          let h1 = 0x811c9dc5;
          let h2 = 0x01000193;
          const str = String(salt) + ':' + String(password);
          for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
            h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
          }
          return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
        },

        setMandatoryPassword: async function (password) {
          const pwd = String(password || '');
          if (pwd.length < this.MIN_LEN) {
            return { ok: false, error: t('lockPwdMinLenErr', { n: this.MIN_LEN }) };
          }
          const salt = 'ayn_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
          const hash = await this.hashPassword(pwd, salt);
          safeSetItem(STORAGE_KEYS.LOCK, JSON.stringify({
            salt: salt,
            hash: hash,
            setAt: Date.now()
          }));
          this.draftPwd = '';
          this.draftConfirm = '';
          AppState.settings = Store.saveSettings({ lockPasswordRequired: true });
          Logger.info('lock', '引导阶段已设置强制锁屏密码');
          return { ok: true };
        },

        verifyPassword: async function (password) {
          const rec = this.loadRecord();
          if (!rec) return false;
          const candidate = await this.hashPassword(String(password || ''), rec.salt);
          return candidate === rec.hash;
        },

        showPersonaCaption: function (text, ttlMs) {
          const el = document.getElementById('lockPersonaBubble');
          if (!el) return;
          clearTimeout(this.captionTimer);
          const clean = String(text || '').trim();
          if (!clean) {
            el.classList.remove('show');
            return;
          }
          el.textContent = clean;
          el.onclick = function () { el.classList.remove('show'); };
          el.classList.add('show');
          if (lockOrb) lockOrb.burstFlash = 0.65;
          const ttl = ttlMs || Math.max(9000, clean.length * 260);
          this.captionTimer = setTimeout(function () {
            el.classList.remove('show');
          }, ttl);
        },

        requestLock: async function (reason) {
          if (!this.hasPasswordConfigured()) {
            UI.toast(t('lockNotConfigured'), 'warn');
            return false;
          }
          const hasRealDialog = (typeof Conversation !== 'undefined' && typeof Conversation.hasUserConversation === 'function')
            ? Conversation.hasUserConversation(AppState.turns)
            : (AppState.turns.length >= 2 && AppState.turns.some(function (x) { return x && x.role === 'user'; }));
          if (hasRealDialog) {
            if (typeof Conversation !== 'undefined') {
              await Conversation.applyAlwaysListen(false, false);
            }
            this.pendingLockAfterSummary = true;
            this.pendingLockReason = reason || 'manual';
            UI.openSessionSummaryModal(true);
            Logger.info('lock', '锁定前检测到未结束对话，已停止对话并交由用户决定是否整理入库');
            return false;
          }
          this.pendingLockAfterSummary = false;
          this.pendingLockReason = '';
          return this.lock(reason);
        },

        lock: function (reason) {
          if (!this.hasPasswordConfigured()) {
            UI.toast(t('lockNotConfigured'), 'warn');
            return false;
          }
          this.locked = true;
          // 锁屏时彻底执行类似结束倾听的操作：停止识别、麦克风、TTS 播报与待播队列，同时保留 PersonaManager 后台运行
          try {
            if (typeof Conversation !== 'undefined') {
              if (AppState.settings.alwaysListen) {
                Conversation.applyAlwaysListen(false, false);
              } else {
                Conversation.stopSpeaking(true);
                stt.stop();
                meter.stop();
                tts.cancel();
                AppState.reqId++;
                AppState.speakId++;
                AppState.pendingUserText = '';
                AppState.deferredUserText = '';
                AppState.currentSentence = '';
                AppState.currentAnnounce = '';
                AppState.lastSpokenReply = '';
                AppState.lastSpeakEndAt = 0;
                if (AppState.convState !== 'idle') Conversation.setState('idle');
                else if (typeof UI !== 'undefined' && UI.renderStateUI) UI.renderStateUI();
              }
            } else {
              tts.cancel();
            }
            if (typeof PersonaManager !== 'undefined') {
              PersonaManager.pending = [];
              PersonaManager.heldText = '';
              PersonaManager.holdUntil = 0;
            }
            if (typeof UI !== 'undefined' && UI.closeWorkspace) UI.closeWorkspace();
            const td = document.getElementById('taskDrawerBackdrop');
            if (td) td.classList.add('hidden');
            const sm = document.getElementById('sessionSummaryModal');
            if (sm) sm.classList.add('hidden');
            const bubble = document.getElementById('personaBubble');
            if (bubble) bubble.classList.remove('show');
          } catch (e) { /* 忽略 */ }

          const modal = document.getElementById('lockScreenModal');
          const input = document.getElementById('lockUnlockInput');
          const errEl = document.getElementById('lockUnlockError');
          if (errEl) errEl.textContent = '';
          if (input) input.value = '';
          if (modal) modal.classList.remove('hidden');
          if (lockOrb) {
            lockOrb.setMuted(false);
            lockOrb.setState('idle');
            lockOrb.resize();
            lockOrb.start();
          }
          if (input) setTimeout(function () { input.focus(); }, 50);
          Logger.info('lock', '屏幕已锁定，已停止倾听与播报', { reason: reason || 'manual' });
          return true;
        },

        unlock: async function (password) {
          const ok = await this.verifyPassword(password);
          const errEl = document.getElementById('lockUnlockError');
          const input = document.getElementById('lockUnlockInput');
          if (!ok) {
            if (errEl) errEl.textContent = t('lockWrongPwd');
            if (input) { input.select(); input.focus(); }
            Logger.warn('lock', '解锁密码校验失败');
            return false;
          }
          this.locked = false;
          this.showPersonaCaption('');
          if (lockOrb) lockOrb.stop();
          if (errEl) errEl.textContent = '';
          if (input) input.value = '';
          const modal = document.getElementById('lockScreenModal');
          if (modal) modal.classList.add('hidden');
          Logger.info('lock', '屏幕已解锁');
          if (typeof UI !== 'undefined' && UI.toast) {
            UI.toast(t('lockUnlockedToast'), 'success');
            if (!AppState.workMode) {
              setTimeout(function () {
                if (!LockScreen.locked && !AppState.workMode) {
                  // toast suppressed for cleaner UX
                }
              }, 750);
            }
          }
          return true;
        }
      };

      const LLM = {
        _traceSeq: 0,
        resolveOllamaUrl: function (baseUrl, endpointPath) {
          const raw = String(baseUrl || 'http://localhost:11434').trim().replace(/\/+$/, '');
          const root = raw
            .replace(/\/api\/chat$/i, '')
            .replace(/\/api\/tags$/i, '')
            .replace(/\/api$/i, '')
            .replace(/\/v1\/chat\/completions$/i, '')
            .replace(/\/v1$/i, '');
          return root + endpointPath;
        },

        fetchOllamaModels: async function (baseUrl, apiKey) {
          const url = this.resolveOllamaUrl(baseUrl, '/api/tags');
          const headers = {};
          if (apiKey && String(apiKey).trim()) {
            headers.Authorization = 'Bearer ' + String(apiKey).trim();
          }
          const res = await this.fetchWithTimeout(url, { method: 'GET', headers: headers }, 6000, 'ollama');
          if (!res.ok) throw new Error('Ollama ' + res.status + ': ' + (await res.text()).slice(0, 140));
          const data = await res.json();
          const list = Array.isArray(data && data.models) ? data.models : [];
          return list.map(function (m) { return String((m && (m.name || m.model)) || '').trim(); }).filter(Boolean);
        },
        extractJson: function (text) {
          const s = String(text || '').trim();
          try { return JSON.parse(s); } catch (e) { /* 继续提取 */ }
          const m = s.match(/\{[\s\S]*\}/);
          if (m) {
            try { return JSON.parse(m[0]); } catch (e) { /* 忽略 */ }
          }
          throw new Error('Invalid JSON response');
        },

        formatNetworkError: function (providerId, isTimeout, rawMsg) {
          const meta = PROVIDERS_META[providerId] || { shortName: providerId };
          if (isTimeout) {
            return t('netErrTimeout', { name: meta.shortName });
          }
          if (/failed to fetch|networkerror|load failed|fetch/i.test(String(rawMsg || ''))) {
            return t('netErrConnect', { name: meta.shortName });
          }
          return rawMsg || t('netErrGeneric');
        },

        fetchWithTimeout: async function (url, fetchOpts, timeoutMs, providerId) {
          const ms = Number(timeoutMs) || 15000;
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          let timer = null;
          let timedOut = false;
          if (controller) {
            timer = setTimeout(function () {
              timedOut = true;
              controller.abort();
            }, ms);
          }
          try {
            const optsWithSignal = controller ? Object.assign({}, fetchOpts, { signal: controller.signal }) : fetchOpts;
            return await fetch(url, optsWithSignal);
          } catch (err) {
            if (timedOut || (err && err.name === 'AbortError')) {
              throw new Error(this.formatNetworkError(providerId, true, 'timeout'));
            }
            throw new Error(this.formatNetworkError(providerId, false, err && err.message ? err.message : String(err)));
          } finally {
            if (timer) clearTimeout(timer);
          }
        },

        call: async function (opts) {
          const providerId = opts.providerId;
          const config = opts.config || {};
          const system = opts.system;
          const messages = opts.messages || [];
          const json = !!opts.json;
          const timeoutMs = opts.timeoutMs || (json ? 30000 : 18000);

          const meta = PROVIDERS_META[providerId];
          const apiKey = (config.apiKey || '').trim();
          if (!apiKey && !(meta && meta.noKeyRequired)) throw new Error(t('msgEnterApiKey'));
          const tier = opts.tier === 'slow' ? 'slow' : 'fast';
          const model = (tier === 'slow'
            ? (config.taskModel || meta.defaultTaskModel || config.model || meta.defaultModel)
            : (config.model || meta.defaultModel)).trim();
          const started = Date.now();
          const reqSeq = ++this._traceSeq;
          const brainLabel = tier === 'slow' ? '慢脑' : '快脑';
          const formatTraceMessages = function (msgs) {
            return (Array.isArray(msgs) ? msgs : []).map(function (m, idx) {
              const role = m && m.role ? m.role : 'user';
              const content = typeof (m && m.content) === 'string' ? m.content : JSON.stringify((m && m.content) || '');
              return '--- Message #' + (idx + 1) + ' [' + role + '] ---\n' + content;
            }).join('\n\n');
          };

          console.log(
            '\n[Ayn:LLM:OUT #' + reqSeq + '] [' + brainLabel + '] ' + providerId + '/' + model + ' | json=' + json + ' | timeout=' + timeoutMs + 'ms\n' +
            '=== SYSTEM PROMPT ===\n' + String(system || '') + '\n' +
            '=== MESSAGES (' + messages.length + ') ===\n' + formatTraceMessages(messages)
          );

          Logger.debug('llm', '发起模型请求', { providerId: providerId, model: model, turns: messages.length, json: json, timeoutMs: timeoutMs });

          let reply = '';
          if (providerId === 'gemini') {
            const base = (config.baseUrl || meta.defaultBaseUrl).replace(/\/+$/, '');
            const url = base + '/models/' + encodeURIComponent(model) + ':generateContent';
            const body = {
              systemInstruction: { parts: [{ text: system }] },
              contents: messages.map(function (m) {
                return {
                  role: m.role === 'assistant' ? 'model' : 'user',
                  parts: [{ text: m.content }]
                };
              }),
              generationConfig: json
                ? { responseMimeType: 'application/json', temperature: 0.2 }
                : { temperature: 0.75 }
            };
            const res = await this.fetchWithTimeout(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
              body: JSON.stringify(body)
            }, timeoutMs, providerId);
            if (!res.ok) throw new Error('Gemini ' + res.status + ': ' + (await res.text()).slice(0, 180));
            const data = await res.json();
            const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
            reply = parts.map(function (p) { return p.text || ''; }).join('').trim();
          } else if (providerId === 'anthropic') {
            const url = (config.baseUrl || meta.defaultBaseUrl).trim();
            const res = await this.fetchWithTimeout(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true'
              },
              body: JSON.stringify({
                model: model,
                max_tokens: opts.maxTokens || (json ? 1500 : 800),
                system: system,
                messages: messages.map(function (m) { return { role: m.role, content: m.content }; })
              })
            }, timeoutMs, providerId);
            if (!res.ok) throw new Error('Anthropic ' + res.status + ': ' + (await res.text()).slice(0, 180));
            const data = await res.json();
            reply = (data.content || []).map(function (c) { return c.text || ''; }).join('').trim();
          } else if (providerId === 'ollama') {
            const url = this.resolveOllamaUrl(config.baseUrl || meta.defaultBaseUrl, '/api/chat');
            const headers = { 'Content-Type': 'application/json' };
            if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
            const payload = {
              model: model,
              stream: false,
              messages: [{ role: 'system', content: system }].concat(messages),
              options: { temperature: json ? 0.2 : 0.75 }
            };
            if (json) payload.format = 'json';
            const res = await this.fetchWithTimeout(url, {
              method: 'POST',
              headers: headers,
              body: JSON.stringify(payload)
            }, timeoutMs, providerId);
            if (!res.ok) throw new Error('Ollama ' + res.status + ': ' + (await res.text()).slice(0, 180));
            const data = await res.json();
            reply = String((data && data.message && data.message.content) || data.response || '').trim();
          } else {
            const url = (config.baseUrl || meta.defaultBaseUrl).trim();
            const payload = {
              model: model,
              temperature: json ? 0.2 : 0.75,
              messages: [{ role: 'system', content: system }].concat(messages)
            };
            if (json && providerId !== 'deepseek') {
              payload.response_format = { type: 'json_object' };
            }
            const res = await this.fetchWithTimeout(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + apiKey
              },
              body: JSON.stringify(payload)
            }, timeoutMs, providerId);
            if (!res.ok) throw new Error(meta.shortName + ' ' + res.status + ': ' + (await res.text()).slice(0, 180));
            const data = await res.json();
            reply = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '').trim();
          }

          const elapsedMs = Date.now() - started;
          console.log(
            '\n[Ayn:LLM:IN #' + reqSeq + '] [' + brainLabel + '] ' + providerId + '/' + model + ' | 耗时: ' + elapsedMs + 'ms | json=' + json + ' | 字符数: ' + reply.length + '\n' +
            reply
          );
          console.log('[Ayn:NET:LLM] 非流式请求完成 [' + brainLabel + '] | ' + providerId + '/' + model + ' | 耗时: ' + elapsedMs + 'ms | json: ' + json + ' | 字符数: ' + reply.length);
          Logger.info('llm', '模型响应完成', { providerId: providerId, model: model, elapsedMs: elapsedMs, chars: reply.length });
          return reply;
        },

        verify: async function (opts) {
          const meta = PROVIDERS_META[opts.providerId] || {};
          const cfg = opts.config || {};
          const fastModel = (cfg.model || meta.defaultModel || '').trim();
          const slowModel = (cfg.taskModel || meta.defaultTaskModel || fastModel).trim();
          const self = this;

          async function ping(tier) {
            const t0 = performance.now();
            try {
              await self.call({
                providerId: opts.providerId,
                config: cfg,
                tier: tier,
                system: 'Reply only with ok',
                messages: [{ role: 'user', content: 'ping' }],
                timeoutMs: 12000
              });
              return { ok: true, ms: Math.round(performance.now() - t0) };
            } catch (e) {
              return { ok: false, ms: Math.round(performance.now() - t0), error: e && e.message ? e.message : String(e) };
            }
          }

          if (!slowModel || slowModel === fastModel) {
            const r = await ping('fast');
            return r.ok ? { ok: true, fastMs: r.ms, slowMs: r.ms } : { ok: false, error: r.error };
          }

          const pair = await Promise.all([ping('fast'), ping('slow')]);
          const rFast = pair[0];
          const rSlow = pair[1];
          if (rFast.ok && rSlow.ok) {
            return { ok: true, fastMs: rFast.ms, slowMs: rSlow.ms };
          }
          const errs = [];
          if (!rFast.ok) errs.push(t('verifyFastModelErr', { model: fastModel, err: rFast.error }));
          if (!rSlow.ok) errs.push(t('verifySlowModelErr', { model: slowModel, err: rSlow.error }));
          return { ok: false, error: errs.join(' / '), fastMs: rFast.ok ? rFast.ms : 0, slowMs: rSlow.ok ? rSlow.ms : 0 };
        },

        chat: async function (opts) {
          const persona = getPersonaMeta(opts.personaId);
          const replyLang = t('llmReplyLang');
          const runningTask = (typeof TaskBrain !== 'undefined' && TaskBrain.state && TaskBrain.state.running) ? TaskBrain.state.running : null;
          const taskContextLine = runningTask
            ? ('Current background task running: title="' + runningTask.title + '", instruction="' + runningTask.query + '"' + (runningTask.notes && runningTask.notes.length ? (', notes="' + runningTask.notes.join('; ') + '"') : '') + '.')
            : 'Current background task: none.';
          const memItems = ((typeof AppState !== 'undefined' && AppState.memories) ? AppState.memories : []).slice(0, 3).map(function (m) {
            return String(m.title || '') + ': ' + (Array.isArray(m.points) ? m.points.slice(0, 2).join('; ') : '');
          }).join(' | ').slice(0, 500);
          const memoryLine = memItems ? ('Earlier conversations you remember (use naturally and only if relevant, never recite them): ' + memItems) : '';
          const profileCtx = (typeof UserProfile !== 'undefined') ? UserProfile.getPromptContext() : '';
          const hasHeldTaskResult = (typeof PersonaManager !== 'undefined') && (!!PersonaManager.heldText || PersonaManager.holdUntil > Date.now());
          const heldResultLine = hasHeldTaskResult
            ? 'Pending held background task result: YES (if the user asks to hear it now, reply briefly and append [[RESUME_RESULT]]).'
            : 'Pending held background task result: none.';
          const isWorkMode = !!(typeof AppState !== 'undefined' && AppState.workMode);
          const workModeLine = isWorkMode
            ? 'WORK MODE ACTIVE: Be crisp, focused, structured, and concise. Minimize casual banter; lead with clear conclusions, key points, or concrete steps, and dispatch document/research/analysis work as background tasks when appropriate.'
            : '';
          const pdfReaderCtxLine = (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen() && WorkModePdfReader.currentDoc)
            ? (WorkModePdfReader.selectedText
                ? ('ACTIVE PDF READER SELECTION: The user is reading "' + WorkModePdfReader.currentDoc.fileName + '" and has currently highlighted this passage to understand/discuss: "' + WorkModePdfReader.selectedText.slice(0, 2500) + '". Focus on helping the user understand, summarize, or discuss this highlighted passage based on their question.')
                : ('ACTIVE PDF READER DOCUMENT: The user is reading "' + WorkModePdfReader.currentDoc.fileName + '". Excerpt: "' + String(WorkModePdfReader.currentDoc.text || '').slice(0, 2500) + '". Answer their question based on this document.'))
            : '';
          const nowDate = new Date();
          const localTimeLine = 'Current local device time: ' + nowDate.toLocaleString(getLangCode(), { weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '. Answer time/date/day-of-week questions directly from this when asked; do not bring it up unprompted.';
          const system = [
            'You are Ayn, a full-duplex voice companion living in the browser.',
            localTimeLine,
            persona.prompt,
            workModeLine,
            pdfReaderCtxLine,
            profileCtx,
            'Always respond naturally in ' + replyLang + ' (unless the user explicitly asks for another language).',
            'Your response will be read aloud via TTS: use natural spoken language, keep it concise (usually within 3 sentences), and never use Markdown, asterisks, bullet lists, emojis, or parenthetical stage directions.',
            'User input comes from browser speech recognition and may contain minor homophone typos; interpret naturally in context.',
            memoryLine,
            'Help the user grow and improve with warmth and zero fluff: skip empty praise, clichés, and preachy lectures, give the core point or practical next step right away, and ask at most ONE specific question only when needed for the next step.',
            'If your previous message ends with a note that you were interrupted, you did not finish it: do not repeat it all, pick it up only if the user\'s new message needs it.',
            taskContextLine,
            heldResultLine,
            'Background Task Dispatching (Delegated to Current LLM):',
            '- You only handle voice dispatch and conversation. Whenever the user asks you to execute or look up/draft/analyze/plan a task (including simple tasks), briefly confirm in spoken language that the task has been sent to the background (progress in top-right) and append an exact hidden token at the very end:',
            '  * For a NEW background task: [[TASK:{"action":"new","title":"short title","query":"full task instruction"}]]',
            '  * If a background task is currently running AND the user is adding a follow-up or supplement that belongs to that SAME running task (B belongs to A), append: [[TASK:{"action":"append","note":"the supplemental requirement","query":"supplemental instruction"}]]',
            '- For pure casual chat or simple back-and-forth banter that is not a task, do NOT output any [[TASK:...]] token.',
            '- Multi-turn Task Trigger Rule: If you previously asked a clarifying question for a task (e.g. asking for details/requirements) and the user just provided those details in the current turn, you MUST immediately dispatch the task by appending [[TASK:{"action":"new","title":"...","query":"<complete instruction combining previous turns + new details>"}]] at the very end. NEVER say "好的/正在处理/这就去画" without emitting the [[TASK:...]] token.',
            (function () {
              const curPid = (Store.getActiveProviderConfig() || {}).providerId || '';
              if (curPid === 'openai' || curPid === 'gemini') {
                return 'Image Generation: The current model provider (' + curPid + ') SUPPORTS image generation. Whenever the user asks to generate, draw, paint, or create an image—OR provides the image requirements after you asked for details—you MUST immediately acknowledge it briefly AND append [[TASK:{"action":"new","title":"生成图片","query":"Generate image: <detailed description combining full context>"}]] at the very end. Never promise to generate an image without outputting the [[TASK:...]] token.';
              }
              return 'Image Generation Restriction: The current model provider (' + curPid + ') DOES NOT support image generation. Only GPT (OpenAI) and Gemini support image generation. If the user asks to generate, draw, or create an image/picture, do NOT emit any [[TASK:...]] token; instead politely tell the user directly in your reply that image generation requires switching to GPT (OpenAI) or Gemini in Workspace -> Model & Keys.';
            })(),
            (function () {
              const idx = (typeof SkillStore !== 'undefined') ? SkillStore.getPromptIndex() : '';
              if (!idx) return '';
              return 'Available Custom Skills (Progressive Disclosure — dispatch to [[TASK:...]] when matched):\n' + idx + '\n- When the user request matches one of the skills above, dispatch a background task using [[TASK:{"action":"new","title":"<skill name>","query":"Use skill <skill-id>: <full user request>"}]] so the background agent loads the skill instructions and executes it.';
            })(),
            (function () {
              return (typeof ServiceRegistry !== 'undefined') ? ServiceRegistry.getPromptSpec() : '';
            })(),
            'Additional Semantic Action Tokens (append ONLY when clearly requested by the user):',
            (opts && opts.isSilentText
              ? '- When the user asks in text chat to add a URL/link to bookmarks (e.g. "帮我把这个链接加入书签 名称为 某某某，标签由模型自动整理"), acknowledge concisely and append [[BOOKMARK:{"url":"https://...","title":"bookmark title","tag":"auto-organized short tag","note":"brief note"}]]. Always organize a concise 1-level tag automatically unless user specifies one.'
              : '- Do NOT emit [[BOOKMARK:...]] in voice chat mode (adding bookmarks via chat is only supported in silent text input).'),
            '- If the user explicitly asks to change their nickname or how you should address them, acknowledge naturally and append [[NICKNAME:{"nickname":"new nickname"}]].',
            '- If the user asks to postpone/hold a background task result for later, acknowledge briefly and append [[HOLD_RESULT]].',
            '- If a held background task result exists and the user asks to hear it now, acknowledge briefly and append [[RESUME_RESULT]].',
            '- If the user clearly expresses intent to end or stop the entire conversation, give a brief warm farewell and append [[END_SESSION]].',
            'Never mention or explain any [[...]] tokens.'
          ].join('\n');

          const PROACTIVE_STALE_MS = 10 * 60 * 1000;
          const nowMs = Date.now();
          const rawSlice = (opts.history || []).slice(-14);
          // 过滤超时未接茬的末尾主动气泡，避免旧搭话污染新话题
          const filteredSlice = rawSlice.filter(function (turn, idx) {
            if (!turn || !String(turn.text || '').trim()) return false;
            const isTrailingUnansweredProactive = !!(turn.proactive && turn.role !== 'user' && idx === rawSlice.length - 1);
            if (isTrailingUnansweredProactive && turn.at && (nowMs - turn.at) > PROACTIVE_STALE_MS) {
              return false;
            }
            return true;
          });

          // 消息角色归一化：开头落单的 assistant 移入 system 上下文，相邻同角色消息合并，
          // 保证所有厂商（尤其是 Claude / Gemini）始终收到 user 开头且严格交替的合法消息序列
          const leadingAssistantNotes = [];
          const normalized = [];
          let seenUser = false;
          for (let i = 0; i < filteredSlice.length; i++) {
            const turn = filteredSlice[i];
            const role = turn.role === 'user' ? 'user' : 'assistant';
            const text = turn.interrupted
              ? (String(turn.text || '') + ' [you were interrupted by the user here and did not finish]')
              : String(turn.text || '');
            if (!text.trim()) continue;
            if (!seenUser && role === 'assistant') {
              leadingAssistantNotes.push(text.trim());
              continue;
            }
            if (role === 'user') seenUser = true;
            if (normalized.length && normalized[normalized.length - 1].role === role) {
              normalized[normalized.length - 1].content += '\n\n' + text;
            } else {
              normalized.push({ role: role, content: text });
            }
          }

          let effectiveSystem = system;
          if (leadingAssistantNotes.length) {
            effectiveSystem += '\n\nRecent message(s) you displayed to the user right before they spoke (treat naturally as your own preceding words if they reply to them):\n- ' + leadingAssistantNotes.join('\n- ');
          }

          const currentUserContent = String(opts.userText || '');
          if (normalized.length && normalized[normalized.length - 1].role === 'user') {
            normalized[normalized.length - 1].content += '\n\n' + currentUserContent;
          } else {
            normalized.push({ role: 'user', content: currentUserContent });
          }

          if (opts.onDelta) {
            return await this.callStream({ providerId: opts.providerId, config: opts.config, system: effectiveSystem, messages: normalized, maxTokens: 700 }, opts.onDelta, opts.shouldStop);
          }
          return await this.call({
            providerId: opts.providerId,
            config: opts.config,
            system: effectiveSystem,
            messages: normalized,
            json: false
          });
        },

        // 流式请求：边生成边回调 onDelta(delta, full)；shouldStop() 返回 true 时中止
        callStream: async function (opts, onDelta, shouldStop) {
          const providerId = opts.providerId;
          const config = opts.config || {};
          const meta = PROVIDERS_META[providerId];
          const apiKey = (config.apiKey || '').trim();
          if (!apiKey && !(meta && meta.noKeyRequired)) throw new Error(t('msgEnterApiKey'));
          const model = (config.model || meta.defaultModel).trim();
          let url, headers, body;
          if (providerId === 'gemini') {
            const base = (config.baseUrl || meta.defaultBaseUrl).replace(/\/+$/, '');
            url = base + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse';
            headers = { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };
            body = {
              systemInstruction: { parts: [{ text: opts.system }] },
              contents: opts.messages.map(function (m) { return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }; }),
              generationConfig: { temperature: 0.75 }
            };
          } else if (providerId === 'anthropic') {
            url = (config.baseUrl || meta.defaultBaseUrl).trim();
            headers = { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
            body = { model: model, max_tokens: opts.maxTokens || 600, system: opts.system, stream: true,
              messages: opts.messages.map(function (m) { return { role: m.role, content: m.content }; }) };
          } else if (providerId === 'ollama') {
            url = this.resolveOllamaUrl(config.baseUrl || meta.defaultBaseUrl, '/api/chat');
            headers = { 'Content-Type': 'application/json' };
            if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
            body = {
              model: model,
              stream: true,
              messages: [{ role: 'system', content: opts.system }].concat(opts.messages),
              options: { temperature: 0.75 }
            };
          } else {
            url = (config.baseUrl || meta.defaultBaseUrl).trim();
            headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey };
            body = { model: model, temperature: 0.75, stream: true, messages: [{ role: 'system', content: opts.system }].concat(opts.messages) };
          }
          const controller = new AbortController();
          let timedOut = false;
          let timer = setTimeout(function () { timedOut = true; controller.abort(); }, 20000);
          let full = '';
          const streamStart = performance.now();
          let headersMs = 0;
          let ttftMs = 0;
          try {
            const res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body), signal: controller.signal });
            headersMs = Math.round(performance.now() - streamStart);
            if (!res.ok) throw new Error(meta.shortName + ' ' + res.status + ': ' + (await res.text()).slice(0, 180));
            if (!res.body || !res.body.getReader) throw new Error('stream-unsupported');
            const reader = res.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buf = '';
            while (true) {
              clearTimeout(timer);
              timer = setTimeout(function () { timedOut = true; controller.abort(); }, 25000);
              const chunk = await reader.read();
              if (chunk.done) break;
              buf += decoder.decode(chunk.value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop();
              for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) continue;
                let payload = '';
                if (providerId === 'ollama') {
                  payload = line.indexOf('data:') === 0 ? line.slice(5).trim() : line;
                } else {
                  if (line.indexOf('data:') !== 0) continue;
                  payload = line.slice(5).trim();
                }
                if (!payload || payload === '[DONE]') continue;
                let j = null;
                try { j = JSON.parse(payload); } catch (e) { continue; }
                let delta = '';
                if (providerId === 'gemini') {
                  const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
                  delta = parts.map(function (p) { return p.text || ''; }).join('');
                } else if (providerId === 'anthropic') {
                  if (j.type === 'content_block_delta' && j.delta && j.delta.text) delta = j.delta.text;
                } else if (providerId === 'ollama') {
                  delta = (j.message && j.message.content) || j.response || '';
                } else {
                  delta = (j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content) || '';
                }
                if (delta) {
                  if (!ttftMs) {
                    ttftMs = Math.round(performance.now() - streamStart);
                    console.log('[Ayn:NET:Stream] 首字到达(TTFT) | ' + providerId + '/' + model + ' | 建连响应: ' + headersMs + 'ms | 首字耗时: ' + ttftMs + 'ms');
                  }
                  full += delta;
                  onDelta(delta, full);
                }
              }
              if (shouldStop && shouldStop()) { controller.abort(); break; }
            }
            console.log('[Ayn:NET:Stream] 流式完成 | ' + providerId + '/' + model + ' | 总耗时: ' + Math.round(performance.now() - streamStart) + 'ms | 首字: ' + ttftMs + 'ms | 字符数: ' + full.length);
          } catch (err) {
            if (shouldStop && shouldStop()) {
              console.log('[Ayn:NET:Stream] 流式中止 | ' + providerId + '/' + model + ' | 已耗时: ' + Math.round(performance.now() - streamStart) + 'ms | 已收字符: ' + full.length);
              return full;
            }
            console.warn('[Ayn:NET:Stream] 流式异常 | ' + providerId + '/' + model + ' | 耗时: ' + Math.round(performance.now() - streamStart) + 'ms | 错误:', err && err.message ? err.message : String(err));
            if (timedOut || (err && err.name === 'AbortError')) {
              if (full) return full;
              throw new Error(this.formatNetworkError(providerId, true, 'timeout'));
            }
            if (err && /^(Gemini|Anthropic|\S+) \d{3}:/.test(err.message || '')) throw err;
            throw new Error(this.formatNetworkError(providerId, false, err && err.message ? err.message : String(err)));
          } finally {
            clearTimeout(timer);
          }
          return full;
        },

        judgeChromeInterrupt: async function (opts) {
          const system =
            'Ayn is currently speaking aloud in a browser. The microphone captured some text, which may be speaker echo (including misheard/homophone fragments of what Ayn is saying), background noise, or a genuine user interruption. ' +
            'Decide whether the captured text clearly represents the user intentionally interrupting Ayn. ' +
            'If it looks like echo, fragments of Ayn\'s own speech, casual backchannels, or noise, return {"interrupt":false}. ' +
            'Only return {"interrupt":true} if the user is clearly trying to interrupt, stop Ayn, disagree, or start a new request. ' +
            'Output ONLY valid JSON: {"interrupt":true} or {"interrupt":false}.';

          try {
            const out = await this.call({
              providerId: opts.providerId,
              config: opts.config,
              system: system,
              json: true,
              timeoutMs: 6000,
              messages: [{ role: 'user', content: 'Ayn is speaking: ' + opts.speaking + '\nMicrophone captured: ' + opts.heard }]
            });
            return !!this.extractJson(out).interrupt;
          } catch (e) {
            Logger.warn('conv', 'Chrome 打断判定请求异常，默认忽略', { error: e && e.message ? e.message : String(e) });
            return false;
          }
        },

        evaluateBargeIn: async function (opts) {
          const mode = opts.bargeBias || opts.bargeIn || 'balanced';
          let biasRule;
          if (mode === 'immediate') {
            biasRule = 'Use [Direct Minimal Bias]: output ignore ONLY for speaker echo, ambient noise, or pure backchannels; for any substantive remark, question, correction, or new topic, output interrupt immediately.';
          } else if (mode === 'polite') {
            biasRule = 'Use [Structured Advisor Bias]: output ignore for speaker echo, ambient noise, or pure backchannels; prefer defer so Ayn finishes the current point before responding; output cancel/interrupt only if the user explicitly asks Ayn to stop, strongly disagrees, or gives an urgent new instruction.';
          } else if (mode === 'yield') {
            biasRule = 'Use [Soft Yield Bias]: output ignore for speaker echo, pure backchannels, or ambient noise; if the user expresses emotion, adds a new thought, or is in an ambiguous boundary, prefer interrupt (better to pause and listen than talk over them).';
          } else {
            biasRule = 'Use [Balanced Agile Bias]: output ignore for speaker echo, simple acknowledgments, laughter, or casual backchannels; output defer for minor non-urgent remarks; output interrupt when the user changes topic, disagrees, corrects, or asks a new question.';
          }

          const taskCtx =
            (opts.isAnnouncingTask ? 'Context: Ayn is currently announcing a background task result. ' : '') +
            (opts.hasHeldResult ? 'Context: There is a previously held background task result waiting to be read. ' : '') +
            (opts.isInterim ? 'Note: The user speech is still in progress (interim transcript). ' : '');

          const system =
            'Ayn is currently speaking aloud in a browser. The microphone captured some text, which may be speaker echo, noise, a casual backchannel, or a genuine user interjection. ' +
            taskCtx +
            'Classify the user intent into ONE decision and output ONLY valid JSON: {"decision":"ignore"|"defer"|"interrupt"|"cancel"|"hold"|"resume"}. ' +
            'Definitions: ' +
            '"ignore" = speaker echo, ambient noise, laughter, or pure backchannel/acknowledgment. ' +
            '"cancel" = user ONLY wants Ayn to stop talking / be quiet / never mind right now, with NO new question or request to answer. ' +
            '"hold" = user asks to hear the current background task result later (ONLY use if Ayn is announcing a task result). ' +
            '"resume" = user asks to hear a held background task result now (ONLY use if a held task result exists). ' +
            '"defer" = minor remark that can wait until Ayn finishes speaking. ' +
            '"interrupt" = user asks a new question, disagrees, corrects, changes topic, or gives a new instruction requiring an immediate response. ' +
            biasRule;

          const validDecisions = { ignore: 1, defer: 1, interrupt: 1, cancel: 1, hold: 1, resume: 1 };
          const bargeStart = performance.now();
          try {
            const out = await this.call({
              providerId: opts.providerId,
              config: opts.config,
              system: system,
              json: true,
              timeoutMs: 6000,
              messages: [{ role: 'user', content: 'Ayn is saying: ' + opts.speaking + '\nUser interjected: ' + opts.heard }]
            });
            const d = String((this.extractJson(out) || {}).decision || '').toLowerCase();
            const finalDec = validDecisions[d] ? d : (opts.isInterim ? 'ignore' : 'interrupt');
            console.log('[Ayn:NET:BargeIn] 语义判定完成' + (opts.isInterim ? '(Interim抢跑)' : '(Final)') + ' | 耗时: ' + Math.round(performance.now() - bargeStart) + 'ms | 模式: ' + mode + ' | 结果: ' + finalDec + ' | 听到:', opts.heard);
            return finalDec;
          } catch (e) {
            const fallbackDec = opts.isInterim ? 'ignore' : (mode === 'polite' ? 'defer' : 'interrupt');
            console.warn('[Ayn:NET:BargeIn] 语义判定异常 | 耗时: ' + Math.round(performance.now() - bargeStart) + 'ms | 回退: ' + fallbackDec + ' | 错误:', e && e.message ? e.message : String(e));
            return fallbackDec;
          }
        },

        cleanRawTopic: function (rawTopic) {
          return String(rawTopic || '')
            .replace(/^(主题|分类|标签|关于|话题)\s*[:：\-—/]\s*/i, '')
            .replace(/^[#\s·•\-—/【\[（(]+|[#\s·•\-—/】\]）)]+$/g, '')
            .trim();
        },

        normalizeTopic: function (rawTopic, existingTopics) {
          const clean = this.cleanRawTopic(rawTopic);
          if (!clean) return t('defaultTopic');
          const list = Array.isArray(existingTopics) ? existingTopics : [];
          for (let i = 0; i < list.length; i++) {
            const ex = this.cleanRawTopic(list[i]);
            if (!ex) continue;
            if (ex.toLowerCase() === clean.toLowerCase()) {
              return ex;
            }
          }
          // 优先匹配较短且语义重合/包含的已有主题，避免同义主题或过长主题分散
          let bestMatch = '';
          for (let i = 0; i < list.length; i++) {
            const ex = this.cleanRawTopic(list[i]);
            if (!ex || ex.length < 2 || clean.length < 2) continue;
            if (clean.toLowerCase().indexOf(ex.toLowerCase()) !== -1 || ex.toLowerCase().indexOf(clean.toLowerCase()) !== -1) {
              if (!bestMatch || ex.length <= bestMatch.length) {
                bestMatch = ex;
              }
            }
          }
          if (bestMatch) return bestMatch;
          return clean.slice(0, 8);
        },

        reconcileArchiveTopics: async function (opts) {
          const cards = Array.isArray(opts && opts.cards) ? opts.cards : [];
          const newTopic = this.cleanRawTopic(opts && opts.newTopic) || t('defaultTopic');
          if (!cards.length) {
            return { newTopic: this.normalizeTopic(newTopic, []), updatedCards: cards, mergedCount: 0 };
          }

          // 先做一层本地基础清洗与去噪统计
          const counts = new Map();
          cards.forEach(function (c) {
            const tp = LLM.cleanRawTopic(c && c.topic);
            if (tp) counts.set(tp, (counts.get(tp) || 0) + 1);
          });
          if (newTopic) {
            counts.set(newTopic, (counts.get(newTopic) || 0) + 1);
          }

          const allTopics = Array.from(counts.keys());
          // 仅当主题较多或存在过长/带符号碎片主题时，才顺手请慢脑做一次主题归并
          const hasFragment = allTopics.some(function (tp) {
            return tp.length > 7 || /[^\w一-龥\s·&/+-]/.test(tp);
          });
          if (allTopics.length <= 6 && !hasFragment) {
            const normNew = this.normalizeTopic(newTopic, allTopics);
            let localMerged = 0;
            const localCards = cards.map(function (c) {
              const cleaned = LLM.normalizeTopic(c.topic, allTopics);
              if (cleaned !== String(c.topic || '').trim()) {
                localMerged++;
                return Object.assign({}, c, { topic: cleaned });
              }
              return c;
            });
            return { newTopic: normNew, updatedCards: localCards, mergedCount: localMerged };
          }

          const replyLang = t('llmReplyLang');
          const topicListWithCounts = Array.from(counts.entries()).map(function (pair) {
            return { topic: pair[0], count: pair[1] };
          });
          const sampleCards = cards.slice(0, 60).map(function (c) {
            return {
              id: String(c.id || ''),
              topic: LLM.cleanRawTopic(c.topic) || t('defaultTopic'),
              title: String(c.title || '').slice(0, 28)
            };
          });

          const system = [
            'During session archiving, consolidate fragmented or synonymous memory topics in ' + replyLang + ' so browsing stays clean.',
            'Keep topics concise (2-6 chars/words, ideally around 5-8 clean themes total).',
            'Only output topic mappings; NEVER alter card titles, points, todos, or transcripts.',
            'Output ONLY valid JSON: {"newTopic":"theme for current session","topicMap":{"oldTopic":"canonicalTheme"},"cardMap":{"cardId":"canonicalTheme"}}.'
          ].join(' ');

          const raw = await this.call({
            providerId: opts.providerId,
            config: opts.config,
            tier: 'slow',
            system: system,
            json: true,
            messages: [{
              role: 'user',
              content: JSON.stringify({
                currentSessionTopic: newTopic,
                topics: topicListWithCounts,
                cards: sampleCards
              })
            }],
            timeoutMs: 24000
          });

          const parsed = this.extractJson(raw) || {};
          const rawTopicMap = (parsed.topicMap && typeof parsed.topicMap === 'object') ? parsed.topicMap : {};
          const rawCardMap = (parsed.cardMap && typeof parsed.cardMap === 'object') ? parsed.cardMap : {};
          const canonicalPool = [];

          Object.keys(rawTopicMap).forEach(function (k) {
            const target = LLM.cleanRawTopic(rawTopicMap[k]);
            if (target && canonicalPool.indexOf(target) === -1) canonicalPool.push(target);
          });
          Object.keys(rawCardMap).forEach(function (idKey) {
            const target = LLM.cleanRawTopic(rawCardMap[idKey]);
            if (target && canonicalPool.indexOf(target) === -1) canonicalPool.push(target);
          });
          allTopics.forEach(function (tp) {
            if (tp.length <= 7 && canonicalPool.indexOf(tp) === -1) canonicalPool.push(tp);
          });

          const finalNewTopic = this.normalizeTopic(parsed.newTopic || newTopic, canonicalPool);
          if (canonicalPool.indexOf(finalNewTopic) === -1) canonicalPool.push(finalNewTopic);

          let mergedCount = 0;
          const updatedCards = cards.map(function (c) {
            const cid = String(c.id || '');
            const curTp = LLM.cleanRawTopic(c.topic) || t('defaultTopic');
            let mapped = '';
            if (Object.prototype.hasOwnProperty.call(rawCardMap, cid)) {
              mapped = LLM.cleanRawTopic(rawCardMap[cid]);
            } else if (Object.prototype.hasOwnProperty.call(rawTopicMap, curTp)) {
              mapped = LLM.cleanRawTopic(rawTopicMap[curTp]);
            } else {
              // 大小写不敏感匹配 topicMap
              const hitKey = Object.keys(rawTopicMap).find(function (k) {
                return LLM.cleanRawTopic(k).toLowerCase() === curTp.toLowerCase();
              });
              if (hitKey) mapped = LLM.cleanRawTopic(rawTopicMap[hitKey]);
            }
            const nextTp = LLM.normalizeTopic(mapped || curTp, canonicalPool);
            if (nextTp !== String(c.topic || '').trim()) {
              mergedCount++;
              return Object.assign({}, c, { topic: nextTp });
            }
            return c;
          });

          return { newTopic: finalNewTopic, updatedCards: updatedCards, mergedCount: mergedCount };
        },

        summarize: async function (opts) {
          const replyLang = t('llmReplyLang');
          const transcript = (opts.turns || []).map(function (turn) {
            return (turn.role === 'user' ? t('roleMe') : 'Ayn') + ': ' + turn.text;
          }).join('\n');
          const existingTopics = Array.isArray(opts.existingTopics)
            ? opts.existingTopics.map(function (x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 20)
            : [];
          const existingHint = existingTopics.length
            ? ('Existing topics in Memory Vault: [' + existingTopics.join(', ') + ']. Strongly prefer reusing an existing topic when the conversation fits or overlaps it; only create a new concise topic (2-5 chars/words) if it clearly belongs to a distinct subject not covered above.')
            : 'Keep "topic" broad, clean, and concise (2-5 chars/words, like a folder/theme rather than a narrow sub-detail) so similar sessions group together.';

          const system =
            'Summarize the following conversation with Ayn into a structured memory card in ' + replyLang + '. ' +
            existingHint + ' ' +
            'Output ONLY valid JSON: {"title":"concise title","topic":"short theme name","points":["2 to 5 key takeaways"],"todos":["action items, or empty array if none"]}. Do not output any extra text.';

          const out = await this.call({
            providerId: opts.providerId,
            config: opts.config,
            tier: 'slow',
            system: system,
            json: true,
            messages: [{ role: 'user', content: transcript }]
          });
          const j = this.extractJson(out);
          return {
            title: String(j.title || t('defaultMemoryTitle')).slice(0, 36),
            topic: this.normalizeTopic(j.topic, existingTopics),
            points: Array.isArray(j.points) && j.points.length ? j.points.map(String).slice(0, 6) : [t('defaultSummaryPoint')],
            todos: Array.isArray(j.todos) ? j.todos.map(String).filter(Boolean) : []
          };
        },

        fallbackSummarize: function (turns) {
          const firstUser = turns.find(function (turn) { return turn.role === 'user'; });
          const title = firstUser ? firstUser.text.slice(0, 24) : t('defaultVoiceTitle');
          const points = turns
            .filter(function (turn) { return turn.role === 'user'; })
            .slice(0, 4)
            .map(function (turn) { return turn.text.slice(0, 80); });
          const todoRe = t('llmTodoRegex');
          const todos = turns
            .filter(function (turn) { return turn.role === 'user' && todoRe instanceof RegExp && todoRe.test(turn.text); })
            .slice(0, 3)
            .map(function (turn) { return turn.text.slice(0, 60); });
          return {
            title: title,
            topic: t('defaultDailyTopic'),
            points: points.length ? points : [t('defaultSummaryPoint')],
            todos: todos
          };
        }
      };
