'use strict';

/* ============================================================================
       * 10.7 Help 全屏阅读与循序渐进对话引导（支持中英双语 + GitHub 实时 MD 链接）
       * ============================================================================ */
      const HelpReader = {
        GITHUB_URLS: {
          zh: 'https://raw.githubusercontent.com/ayniw/ayn-help/main/help-zh.md',
          en: 'https://raw.githubusercontent.com/ayniw/ayn-help/main/help-en.md'
        },
        FALLBACK_MD: {
          zh: [
            '# Ayn 使用手册（循序渐进指南）',
            '',
            '> 本手册支持**中英双语**切换；当你把最新文档推送到 GitHub 仓库后，点击**刷新文档**即可实时拉取更新。',
            '',
            '## 第一步：准备好你的 API Key',
            '1. 打开右上角 **工作台 → 模型与密钥**。',
            '2. 选择你拥有的服务商（如 Gemini、Anthropic、GPT、Qwen、DeepSeek），填入自己的 **API Key**。',
            '3. 建议分别配置**对话模型（快脑）**与**任务模型（慢脑）**，点击**保存并测试连通**。',
            '',
            '## 第二步：选择对话方式与模式',
            '- **语音聊天**：开启后直接开口说话，停顿后 Ayn 会自然回应；再次点击可暂停闲聊。',
            '- **文字静音**：全程静默文字交流，不触发语音播报，适合安静环境。',
            '- **阅读和工作**：长按约 2 秒进入或退出专注阅读与工作状态，可上传 PDF / Word / 表格 / TXT 进行阅读与划词探讨。',
            '',
            '## 第三步：后台任务与记忆资料库',
            '- **后台任务**：遇到复杂调研、网页抓取或技能调用时，任务会在后台队列中执行，右上角任务胶囊会提示进度与完成状态。',
            '- **记忆资料库**：结束对话并勾选整理入库后，会自动提炼要点与待办；新归档时主题会自动向已有主题收敛，保持资料库清爽。'
          ].join('\n'),
          en: [
            '# Ayn User Guide (Step-by-Step Handbook)',
            '',
            '> Supports **Bilingual (ZH / EN)** switching and live Markdown updates from your GitHub repository.',
            '',
            '## Step 1: Connect Your Own API Key (BYOK)',
            '1. Open **Workspace → Model & Keys** in the top bar.',
            '2. Pick a provider (Gemini, Anthropic, GPT, Qwen, or DeepSeek) and enter your **API Key**.',
            '3. Configure your **Chat Model (Fast)** and **Task Model (Slow)**, then click **Save & Test Connection**.',
            '',
            '## Step 2: Choose Interaction & Work Modes',
            '- **Voice Chat**: Speak naturally after configuring your API key; Ayn replies after a short pause.',
            '- **Silent Text**: Text-only interaction without spoken audio output.',
            '- **Reading & Work**: Hold for ~2 seconds to enter or exit focused document reading, upload PDF/DOCX/sheets/TXT, and ask about highlighted passages.',
            '',
            '## Step 3: Background Tasks & Memory Vault',
            '- **Background Tasks**: Multi-step research, web search, and URL reading run in the background queue with status updates at the top right.',
            '- **Memory Vault**: Archiving a session saves structured highlights and action items while consolidating topics cleanly over time.'
          ].join('\n')
        },
        lang: 'zh',
        messages: [],
        bound: false,
        stepIndex: 0,
        currentMdText: '',

        detectLang: function () {
          const cur = (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.language) || 'zh-CN';
          return /^en/i.test(cur) ? 'en' : 'zh';
        },

        getActiveUrl: function () {
          return this.lang === 'en' ? this.GITHUB_URLS.en : this.GITHUB_URLS.zh;
        },

        isOpen: function () {
          const m = document.getElementById('helpReaderModal');
          return !!(m && !m.classList.contains('hidden'));
        },

        open: async function () {
          this.lang = this.detectLang();
          this.bindEvents();
          const modal = document.getElementById('helpReaderModal');
          if (!modal) return;
          try { if (typeof tts !== 'undefined' && tts && tts.cancel) tts.cancel(); } catch (_) {}
          try {
            if (typeof Conversation !== 'undefined' && AppState.settings && AppState.settings.alwaysListen) {
              await Conversation.applyAlwaysListen(false, false);
            }
          } catch (_) {}
          modal.classList.remove('hidden');
          this.syncHeaderAndChips();
          if (!this.messages.length) {
            this.resetConversation();
          } else {
            this.renderChat();
          }
          await this.loadMarkdown(false);
          const inp = document.getElementById('helpChatInput');
          if (inp) setTimeout(function () { inp.focus(); }, 60);
        },

        close: function () {
          const modal = document.getElementById('helpReaderModal');
          if (modal) modal.classList.add('hidden');
        },

        syncHeaderAndChips: function () {
          const isEn = this.lang === 'en';
          const titleEl = document.getElementById('helpModalTitle');
          const rawLinkEl = document.getElementById('helpRawMdLink');
          const refreshBtn = document.getElementById('helpRefreshBtn');
          const closeBtn = document.getElementById('closeHelpReaderBtn');
          const urlLabel = document.getElementById('helpDocUrlLabel');
          const copyBtn = document.getElementById('helpCopyLinkBtn');
          const chatTitle = document.getElementById('helpGuideChatTitle');
          const howToBtn = document.getElementById('helpQuickHowToBtn');
          const chipsEl = document.getElementById('helpQuickChips');
          const inp = document.getElementById('helpChatInput');
          const sendBtn = document.getElementById('helpChatSendBtn');
          const url = this.getActiveUrl();

          if (titleEl) titleEl.textContent = isEn ? 'User Guide · Help' : '使用指南 · Help';
          if (rawLinkEl) {
            rawLinkEl.href = url;
            rawLinkEl.textContent = isEn ? 'GitHub MD Link' : 'GitHub MD 链接';
          }
          if (refreshBtn) refreshBtn.textContent = isEn ? 'Refresh MD' : '刷新文档';
          if (closeBtn) closeBtn.textContent = isEn ? 'Back to Home' : '返回首页';
          if (urlLabel) urlLabel.textContent = (isEn ? 'Live Markdown URL: ' : '实时 Markdown 链接：') + url;
          if (copyBtn) copyBtn.textContent = isEn ? 'Copy Link' : '复制 MD 链接';
          if (chatTitle) chatTitle.textContent = isEn ? 'Step-by-Step Guided Chat' : '循序渐进引导对话';
          if (howToBtn) howToBtn.textContent = isEn ? 'How do I use Ayn?' : '我该如何使用 Ayn？';
          if (inp) inp.placeholder = isEn ? 'Ask: How do I use Ayn?' : '提问：我该如何使用 Ayn？';
          if (sendBtn) sendBtn.textContent = isEn ? 'Send' : '发送';

          if (chipsEl) {
            const prompts = isEn
              ? [
                  { label: '1. API Key Setup', q: 'How do I set up my API key?' },
                  { label: '2. Voice & Text', q: 'How do voice chat and silent text mode work?' },
                  { label: '3. Reading & Work', q: 'How do I use Reading & Work mode with files?' },
                  { label: '4. Tasks & Vault', q: 'How do background tasks and Memory Vault work?' }
                ]
              : [
                  { label: '1. 配置密钥', q: '第一步怎么配置 API 密钥？' },
                  { label: '2. 语音与文字', q: '语音聊天和文字静音有什么区别？' },
                  { label: '3. 阅读和工作', q: '怎么用阅读和工作模式读文档？' },
                  { label: '4. 任务与资料库', q: '后台任务和记忆资料库怎么用？' }
                ];
            const self = this;
            chipsEl.innerHTML = prompts.map(function (p) {
              return '<button type="button" class="btn-ghost" style="padding:3px 9px;font-size:11px;" data-help-q="' + UI.escapeHtml(p.q) + '">' + UI.escapeHtml(p.label) + '</button>';
            }).join('');
            chipsEl.querySelectorAll('[data-help-q]').forEach(function (b) {
              b.addEventListener('click', function () {
                self.askQuestion(b.getAttribute('data-help-q') || '');
              });
            });
          }
        },

        loadMarkdown: async function (forceToast) {
          const bodyEl = document.getElementById('helpMarkdownBody');
          const badgeEl = document.getElementById('helpSourceBadge');
          if (!bodyEl) return;
          const isEn = this.lang === 'en';
          const url = this.getActiveUrl();
          bodyEl.innerHTML = '<div style="color:var(--text-secondary);font-size:12.5px;">' +
            (isEn ? 'Loading Markdown guide from GitHub…' : '正在从 GitHub 拉取最新 Markdown 文档…') + '</div>';

          let mdText = '';
          let fromRemote = false;
          try {
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(function () { controller.abort(); }, 6000) : null;
            try {
              const resp = await fetch(url + (url.indexOf('?') === -1 ? ('?_=' + Date.now()) : ''), controller ? { signal: controller.signal, cache: 'no-store' } : { cache: 'no-store' });
              if (resp && resp.ok) {
                const txt = await resp.text();
                if (txt && txt.trim().length > 20) {
                  mdText = txt;
                  fromRemote = true;
                }
              }
            } finally {
              if (timer) clearTimeout(timer);
            }
          } catch (_) {}

          if (!mdText) {
            mdText = isEn ? this.FALLBACK_MD.en : this.FALLBACK_MD.zh;
          }
          mdText = String(mdText || '').replace(/\r\n/g, '\n').replace(/\\n/g, '\n').trim();
          this.currentMdText = mdText;
          if (badgeEl) {
            badgeEl.textContent = fromRemote
              ? (isEn ? 'GitHub MD · Live' : 'GitHub MD · 已同步')
              : (isEn ? 'Built-in MD · Bilingual' : '内置 MD · 中英双语');
          }
          bodyEl.innerHTML = (typeof UI !== 'undefined' && UI.renderMarkdown)
            ? UI.renderMarkdown(mdText)
            : ('<pre style="white-space:pre-wrap;">' + UI.escapeHtml(mdText) + '</pre>');
          if (forceToast && typeof UI !== 'undefined' && UI.toast) {
            UI.toast(fromRemote ? (isEn ? 'Synced latest Markdown from GitHub' : '已同步 GitHub 最新文档') : (isEn ? 'Showing built-in Markdown guide' : '当前展示内置双语文档'), 'success');
          }
        },

        resetConversation: function () {
          const isEn = this.lang === 'en';
          this.stepIndex = 0;
          this.messages = [
            {
              role: 'assistant',
              text: isEn
                ? 'Welcome to Ayn. If you ask "How do I use Ayn?", we can go step by step:\n1) Add your API key in Workspace -> Model & Keys.\n2) Choose Voice Chat or Silent Text.\n3) Use Reading & Work for documents, or Background Tasks & Memory Vault for deeper work.\n\nWhich step would you like to try first?'
                : '欢迎来到 Ayn。如果你问“我该如何使用 Ayn？”，我们可以一步步来：\n第 1 步：去「工作台 → 模型与密钥」填入你的 API Key。\n第 2 步：选择「语音聊天」或「文字静音」开始交流。\n第 3 步：需要看文档就进「阅读和工作」，需要深度调研或沉淀就用「后台任务」与「记忆资料库」。\n\n你想先从哪一步开始？'
            }
          ];
          this.renderChat();
        },

        buildGuidedReply: function (userText) {
          const q = String(userText || '').trim().toLowerCase();
          const isEn = this.lang === 'en';
          if (!q || /how.*use|怎么使用|如何使用|开始|入门|start|guide/.test(q)) {
            const stepsZh = [
              '我们先走**第 1 步（配密钥）**：点击顶部「工作台 → 模型与密钥」，选一个服务商填入自己的 API Key 并点「保存并测试连通」。完成后告诉我“好了”，我带你进入第 2 步。',
              '很好，接着看**第 2 步（选模式）**：主页有「语音聊天」和「文字静音」两种方式；不想出声时选「文字静音」，想自然聊时选「语音聊天」。准备好了就问我第 3 步。',
              '最后是**第 3 步（进阶用法）**：长按约 2 秒可进出「阅读和工作」读文档/表格；复杂调研会走「后台任务」；结束对话勾选归档可存入「记忆资料库」。你目前最想先试哪一项？'
            ];
            const stepsEn = [
              'Let us start with **Step 1 (API Key)**: Open **Workspace -> Model & Keys**, select a provider, enter your API Key, and click **Save & Test Connection**. Tell me when you are ready for Step 2.',
              'Next is **Step 2 (Modes)**: Choose **Voice Chat** for spoken conversation or **Silent Text** for quiet text-only turns. Ask for Step 3 whenever you want.',
              'Finally **Step 3 (Workflows)**: Hold ~2s to toggle **Reading & Work** for documents/sheets, use **Background Tasks** for multi-step research, and archive sessions into **Memory Vault**. Which one do you want to try first?'
            ];
            const list = isEn ? stepsEn : stepsZh;
            const reply = list[this.stepIndex % list.length];
            this.stepIndex++;
            return reply;
          }
          if (/key|api|密钥|模型|model/.test(q)) {
            return isEn
              ? 'Open **Workspace -> Model & Keys**, enter your provider API Key (stored locally in your browser), pick fast/slow models if needed, and test connection. Next: choose Voice Chat or Silent Text.'
              : '打开顶部「工作台 → 模型与密钥」，填入对应厂商的 API Key（仅存本机浏览器），可分别选快脑/慢脑模型并点测试连通。下一步就可以去首页选「语音聊天」或「文字静音」。';
          }
          if (/work|pdf|doc|读|文档|工作|静音|text|voice|语音/.test(q)) {
            return isEn
              ? 'Use **Voice Chat** for spoken replies or **Silent Text** for silent text replies. Long-press (~2s) to toggle **Reading & Work**, then upload PDF/DOCX/sheets/TXT to read and ask about highlighted passages.'
              : '「语音聊天」支持语音播报与倾听，「文字静音」全程静默文字交流；长按约 2 秒可切换「阅读和工作」，上传 PDF/Word/表格/TXT 后可划选段落提问。';
          }
          return isEn
            ? 'You can follow the guide on the left step by step: 1) Configure API Key -> 2) Start Voice Chat or Silent Text -> 3) Use Reading & Work, Tasks, and Memory Vault.'
            : '你可以按左侧手册一步步来：1）先在「模型与密钥」配好 Key → 2）再在首页选「语音聊天」或「文字静音」→ 3）需要时用「阅读和工作」、后台任务或记忆资料库。';
        },

        askQuestion: async function (rawText) {
          const text = String(rawText || '').trim();
          if (!text) return;
          this.messages.push({ role: 'user', text: text });
          this.renderChat();

          let replyText = '';
          if (typeof Store !== 'undefined' && Store.hasActiveApiKey && Store.hasActiveApiKey() && typeof LLM !== 'undefined' && typeof LLM.call === 'function') {
            try {
              const active = Store.getActiveProviderConfig();
              const sysPrompt = (this.lang === 'en'
                ? 'You are Ayn step-by-step onboarding guide. Answer concisely in English based on the Help Markdown below, guiding the user one step at a time:\n\n'
                : '你是 Ayn 的循序渐进使用引导助手。请结合下方 Help 手册内容，用清晰、分步、不啰嗦的中文回答用户并引导下一步：\n\n') + String(this.currentMdText || '').slice(0, 5000);
              const recent = this.messages.slice(-6).map(function (m) {
                return { role: m.role, content: m.text };
              });
              replyText = await LLM.call({
                providerId: active.providerId,
                config: active.config,
                tier: 'fast',
                system: sysPrompt,
                messages: recent,
                timeoutMs: 18000
              });
            } catch (_) {
              replyText = '';
            }
          }

          if (!String(replyText || '').trim()) {
            replyText = this.buildGuidedReply(text);
          }

          this.messages.push({ role: 'assistant', text: String(replyText).trim() });
          this.renderChat();
        },

        renderChat: function () {
          const logEl = document.getElementById('helpChatLog');
          if (!logEl) return;
          const isEn = this.lang === 'en';
          logEl.innerHTML = this.messages.map(function (m) {
            const isUser = m.role === 'user';
            const who = isUser ? (isEn ? 'You' : '我') : 'Ayn';
            const bg = isUser
              ? 'background:var(--accent-soft);border:1px solid var(--accent-border);color:var(--text-primary);align-self:flex-end;'
              : 'background:var(--control-bg);border:1px solid var(--control-border);color:var(--text-primary);align-self:flex-start;';
            const bodyHtml = (!isUser && typeof UI !== 'undefined' && UI.renderMarkdown)
              ? UI.renderMarkdown(m.text)
              : ('<span style="white-space:pre-wrap;">' + UI.escapeHtml(m.text) + '</span>');
            return (
              '<div style="max-width:92%;padding:8px 11px;border-radius:12px;font-size:12.5px;line-height:1.6;' + bg + '">' +
              '<div style="font-size:10.5px;color:var(--text-muted);margin-bottom:3px;">' + UI.escapeHtml(who) + '</div>' +
              '<div class="md-content">' + bodyHtml + '</div>' +
              '</div>'
            );
          }).join('');
          if (typeof UI !== 'undefined' && UI.bindBubbleMediaEvents) UI.bindBubbleMediaEvents(logEl);
          logEl.scrollTop = logEl.scrollHeight;
        },

        bindEvents: function () {
          if (this.bound) return;
          this.bound = true;
          const self = this;

          const closeBtn = document.getElementById('closeHelpReaderBtn');
          if (closeBtn) closeBtn.addEventListener('click', function () { self.close(); });

          const refreshBtn = document.getElementById('helpRefreshBtn');
          if (refreshBtn) refreshBtn.addEventListener('click', function () { self.loadMarkdown(true); });

          const switchBtn = document.getElementById('helpLangSwitchBtn');
          if (switchBtn) {
            switchBtn.addEventListener('click', async function () {
              self.lang = (self.lang === 'zh') ? 'en' : 'zh';
              self.syncHeaderAndChips();
              self.resetConversation();
              await self.loadMarkdown(false);
            });
          }

          const copyBtn = document.getElementById('helpCopyLinkBtn');
          if (copyBtn) {
            copyBtn.addEventListener('click', function () {
              const url = self.getActiveUrl();
              const isEn = self.lang === 'en';
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(url).then(function () {
                  if (typeof UI !== 'undefined') UI.toast(isEn ? 'Copied GitHub MD link' : '已复制 GitHub MD 链接', 'success');
                }).catch(function () {});
              }
            });
          }

          const howToBtn = document.getElementById('helpQuickHowToBtn');
          if (howToBtn) {
            howToBtn.addEventListener('click', function () {
              self.askQuestion(self.lang === 'en' ? 'How do I use Ayn?' : '我该如何使用 Ayn？');
            });
          }

          const inputEl = document.getElementById('helpChatInput');
          const sendBtn = document.getElementById('helpChatSendBtn');
          const submitMsg = function () {
            if (!inputEl) return;
            const q = String(inputEl.value || '').trim();
            if (!q) return;
            inputEl.value = '';
            self.askQuestion(q);
          };
          if (sendBtn) sendBtn.addEventListener('click', submitMsg);
          if (inputEl) {
            inputEl.addEventListener('keydown', function (e) {
              if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(e) : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process'))) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitMsg();
              }
            });
          }

          window.addEventListener('keydown', function (e) {
            if (!self.isOpen()) return;
            const tag = (document.activeElement && document.activeElement.tagName) || '';
            if (e.key === 'Escape' && !/INPUT|TEXTAREA|SELECT/.test(tag)) {
              e.preventDefault();
              self.close();
            }
          });
        }
      };

      function renderIDBBlockedOverlay(err) {
        try {
          const existing = document.getElementById('aynIdbBlockedOverlay');
          if (existing) existing.remove();
          const esc = (typeof UI !== 'undefined' && UI.escapeHtml)
            ? UI.escapeHtml.bind(UI)
            : function (s) { return String(s || '').replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
          const tr = function (k, fb) {
            if (typeof t === 'function') {
              const v = t(k);
              if (v && v !== k) return v;
            }
            return fb;
          };
          const ov = document.createElement('div');
          ov.id = 'aynIdbBlockedOverlay';
          ov.className = 'fixed inset-0 z-[99999] flex items-center justify-center p-6 bg-[var(--ayn-idb-bg)] backdrop-blur-[18px]';
          ov.setAttribute('role', 'alertdialog');
          ov.setAttribute('aria-modal', 'true');
          ov.innerHTML =
            '<div class="glass-panel w-full max-w-[440px] px-[26px] py-[28px] rounded-[20px] text-center flex flex-col items-center gap-3">' +
              '<div class="w-11 h-11 rounded-full flex items-center justify-center text-[20px] font-bold text-[var(--text-amber,#f59e0b)] bg-amber-500/15 border border-amber-500/35" aria-hidden="true">!</div>' +
              '<h2 class="m-0 text-[18px] font-bold text-[var(--text-primary)]">' + esc(tr('idbBlockedTitle', '无法使用本地存储')) + '</h2>' +
              '<p class="m-0 text-[13.5px] leading-[1.65] text-[var(--text-secondary)]">' + esc(tr('idbBlockedDesc', '当前浏览器处于无痕/隐私模式，或已禁用 IndexedDB 本地存储。Ayn 需要本地存储以安全保存你的文章、记忆与任务记录，当前环境无法继续使用。')) + '</p>' +
              '<p class="m-0 text-[12.5px] leading-[1.55] text-[var(--text-muted)]">' + esc(tr('idbBlockedHint', '请退出无痕模式或开启浏览器站点存储权限（建议使用普通模式下的 Chrome / Edge）后刷新页面。')) + '</p>' +
              '<button type="button" id="aynIdbRetryBtn" class="btn-primary mt-1.5 min-w-[140px]">' + esc(tr('idbBlockedRetry', '刷新重试')) + '</button>' +
            '</div>';
          document.body.appendChild(ov);
          const btn = document.getElementById('aynIdbRetryBtn');
          if (btn) btn.addEventListener('click', function () { window.location.reload(); });
          const splash = document.getElementById('aynBootSplash');
          if (splash) splash.remove();
          if (typeof console !== 'undefined') console.error('[Ayn IDB Gate Blocked]', err);
        } catch (e) {
          if (typeof console !== 'undefined') console.error('[Ayn IDB Gate Overlay Error]', e);
        }
      }

      function maybeShowSafariStorageHint() {
        try {
          if (typeof navigator === 'undefined' || typeof window === 'undefined') return;
          const ua = String(navigator.userAgent || '');
          const isSafari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(ua);
          if (!isSafari) return;
          const isStandalone = !!(
            (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            window.navigator.standalone === true
          );
          if (isStandalone) return;

          const HINT_KEY = 'ayn_safari_storage_hint_at_v1';
          const lastAt = parseInt(safeGetItem(HINT_KEY) || '0', 10) || 0;
          const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
          if (lastAt && (Date.now() - lastAt) < sevenDaysMs) return;

          const showNow = function () {
            if (typeof LockScreen !== 'undefined' && LockScreen.locked) return false;
            const ws = document.getElementById('welcomeScreen');
            if (ws && !ws.classList.contains('hidden')) return false;
            const ob = document.getElementById('onboardingModal');
            if (ob && !ob.classList.contains('hidden')) return false;
            if (typeof UI !== 'undefined' && typeof UI.setPersonaCaption === 'function') {
              const msg = (typeof t === 'function' && t('safariStorageHintBubble') !== 'safariStorageHintBubble')
                ? t('safariStorageHintBubble')
                : '提醒一下：检测到你正在使用 Safari 浏览器。Safari 可能会在连续 7 天未访问时自动清理本机存储的文章与记忆数据，建议改用 Chrome，或将本页添加到主屏幕 / 程序坞以长期保留数据。';
              UI.setPersonaCaption(msg, 0, { textReply: true });
              safeSetItem(HINT_KEY, String(Date.now()));
              return true;
            }
            return false;
          };

          setTimeout(function () {
            if (!showNow()) {
              let tries = 0;
              const iv = setInterval(function () {
                tries++;
                if (showNow() || tries >= 20) clearInterval(iv);
              }, 3000);
            }
          }, 1600);
        } catch (_) {}
      }

      async function bootstrap() {
        try {
          mountBrandLogosAndMeta();
          AppState.settings = Store.getSettings();
          applyThemeSkin(AppState.settings.theme);

          try {
            await Store.initIDB();
          } catch (idbErr) {
            renderIDBBlockedOverlay(idbErr);
            return;
          }

          Logger.load();

          // 先预读取语言设置以保证加载提示语种一致，再执行版本同步
          AppState.settings = Store.getSettings();
          await StorageMigration.runIfNeeded();

          AppState.settings = Store.getSettings();
          AppState.providers = Store.getProviders();
          AppState.turns = Store.getTurns();
          AppState.memories = Store.getMemories();
          AppState.profile = UserProfile.load();
          AppState.providerStatus = Store.hasActiveApiKey() ? 'unknown' : 'unconfigured';

          orb = new AynOrbRenderer(document.getElementById('mainOrbCanvas'), function () { return AppState.micLevel; });
          welcomeOrb = new AynOrbRenderer(document.getElementById('welcomeOrbCanvas'), function () { return 0.14; });
          lockOrb = new AynOrbRenderer(document.getElementById('lockOrbCanvas'), function () { return 0.12; });
          pdfReaderOrb = new AynOrbRenderer(document.getElementById('pdfReaderOrbCanvas'), function () { return AppState.micLevel; });
        pdfReaderOrb.forceWorkMode = true;

          const activePersona = getPersonaMeta();
          Logger.info('app', 'Ayn 纯语音网页版已启动', {
            debugMode: DEBUG_MODE,
            language: AppState.settings.language,
            onboarded: AppState.settings.onboarded,
            persona: activePersona.id,
            bargeIn: activePersona.bargeIn,
            bargeBias: activePersona.bargeBias,
            patienceMs: activePersona.patienceMs,
            provider: AppState.settings.activeProvider,
            hasApiKey: Store.hasActiveApiKey(),
            sttSupported: stt.supported,
            memories: AppState.memories.length
          });

          orb.setMuted(!AppState.settings.alwaysListen || !Store.hasActiveApiKey());
          orb.start();
          UI.init();
          UI.renderWorkModeUI();
          TaskBrain.init();
          Conversation.startIdleMonitor();

          if (!AppState.settings.onboarded) {
            UI.openWelcome();
          } else {
            const ws = document.getElementById('welcomeScreen');
            if (ws) ws.classList.add('hidden');
            // 进入页面不主动启动麦克风与语音识别，等待用户主动点击开启倾听
            if (AppState.settings.alwaysListen) {
              AppState.settings = Store.saveSettings({ alwaysListen: false });
            }
            Conversation.enforceApiKeyGate();
            PersonaManager.start();
            if (typeof LockScreen !== 'undefined') {
              if (LockScreen.hasPasswordConfigured()) {
                LockScreen.lock('startup');
              } else {
                AppState.onboardingStep = 3;
                UI.openOnboarding(false);
              }
            }
            maybeShowSafariStorageHint();
          }
        } catch (err) {
          console.error('[Ayn bootstrap error]', err);
        }
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap);
      } else {
        bootstrap();
      }
