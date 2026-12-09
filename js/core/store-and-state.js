'use strict';

/* ============================================================================
       * 5. 脱敏调试日志系统
       * ============================================================================ */
      function redactSensitive(val) {
        if (val == null) return val;
        if (typeof val === 'string') {
          return val
            .replace(/(AIza[0-9A-Za-z\-_]{12,})/g, 'AIza***REDACTED***')
            .replace(/(sk-[A-Za-z0-9\-_]{10,})/g, 'sk-***REDACTED***')
            .replace(/(Bearer\s+[A-Za-z0-9\-_.]{8,})/gi, 'Bearer ***REDACTED***');
        }
        if (Array.isArray(val)) return val.map(redactSensitive);
        if (typeof val === 'object') {
          const out = {};
          const entries = Object.entries(val);
          for (let i = 0; i < entries.length; i++) {
            const k = entries[i][0];
            const v = entries[i][1];
            if (/key|token|secret|authorization|password/i.test(k) && typeof v === 'string' && v.trim()) {
              out[k] = '***(' + v.trim().length + ')';
            } else {
              out[k] = redactSensitive(v);
            }
          }
          return out;
        }
        return val;
      }

      const Logger = {
        entries: [],
        load: function () {
          try {
            const raw = safeGetItem(STORAGE_KEYS.LOGS);
            const parsed = raw ? JSON.parse(raw) : [];
            this.entries = Array.isArray(parsed) ? parsed : [];
          } catch (e) {
            this.entries = [];
          }
        },
        persist: function () {
          try {
            safeSetItem(STORAGE_KEYS.LOGS, JSON.stringify(this.entries.slice(-MAX_LOGS)));
          } catch (e) {
            /* 忽略 */
          }
        },
        add: function (level, scope, message, meta) {
          const entry = {
            at: new Date().toISOString(),
            level: level,
            scope: scope,
            message: redactSensitive(String(message)),
            meta: meta === undefined ? undefined : redactSensitive(meta)
          };
          this.entries.push(entry);
          if (this.entries.length > MAX_LOGS) {
            this.entries = this.entries.slice(-MAX_LOGS);
          }
          this.persist();
          if (DEBUG_MODE && typeof UI !== 'undefined' && UI.renderLogsIfOpen) {
            UI.renderLogsIfOpen();
          }
        },
        debug: function (scope, msg, meta) { this.add('DEBUG', scope, msg, meta); },
        info: function (scope, msg, meta) { this.add('INFO', scope, msg, meta); },
        warn: function (scope, msg, meta) { this.add('WARN', scope, msg, meta); },
        error: function (scope, msg, meta) { this.add('ERROR', scope, msg, meta); },
        clear: function () {
          this.entries = [];
          this.persist();
        }
      };

      /* ============================================================================
       * 6. 本地存储（localStorage）与 API Key 门禁检查
       * ============================================================================ */
      const Store = {
        buildDefaultProviders: function () {
          const out = {};
          const keys = Object.keys(PROVIDERS_META);
          for (let i = 0; i < keys.length; i++) {
            const id = keys[i];
            out[id] = {
              apiKey: '',
              model: PROVIDERS_META[id].defaultModel,
              taskModel: PROVIDERS_META[id].defaultTaskModel || PROVIDERS_META[id].defaultModel,
              baseUrl: '',
            };
          }
          return out;
        },
        getSettings: function () {
          try {
            const raw = safeGetItem(STORAGE_KEYS.SETTINGS);
            const parsed = raw ? JSON.parse(raw) : {};
            const merged = Object.assign({}, DEFAULT_SETTINGS, parsed);
            delete merged.bargeIn;
            if (!PERSONAS_BASE[merged.persona]) merged.persona = 'friendly_concise';
            if (!PROVIDERS_META[merged.activeProvider]) merged.activeProvider = 'gemini';
            if (!I18N[merged.language]) merged.language = 'zh-CN';
            if (merged.theme !== 'dark' && merged.theme !== 'light' && merged.theme !== 'auto') merged.theme = 'dark';
            return merged;
          } catch (e) {
            return Object.assign({}, DEFAULT_SETTINGS);
          }
        },
        saveSettings: function (patch) {
          const cleanPatch = Object.assign({}, patch || {});
          delete cleanPatch.bargeIn;
          const next = Object.assign({}, this.getSettings(), cleanPatch);
          delete next.bargeIn;
          safeSetItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
          return next;
        },
        getProviders: function () {
          const base = this.buildDefaultProviders();
          try {
            const raw = safeGetItem(STORAGE_KEYS.PROVIDERS);
            const saved = raw ? JSON.parse(raw) : {};
            const ids = Object.keys(base);
            for (let i = 0; i < ids.length; i++) {
              const id = ids[i];
              if (saved[id] && typeof saved[id] === 'object') {
                base[id] = {
                  apiKey: String(saved[id].apiKey || ''),
                  model: String(saved[id].model || base[id].model),
                  taskModel: String(saved[id].taskModel || base[id].taskModel || base[id].model),
                  baseUrl: String(saved[id].baseUrl || '')
                };
              }
            }
          } catch (e) {
            /* 使用默认值 */
          }
          return base;
        },
        saveProviderConfig: function (providerId, patch) {
          const all = this.getProviders();
          if (!all[providerId]) return all;
          all[providerId] = Object.assign({}, all[providerId], patch);
          safeSetItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(all));
          return all;
        },
        getActiveProviderConfig: function (settings) {
          const s = settings || AppState.settings;
          const id = PROVIDERS_META[s.activeProvider] ? s.activeProvider : 'gemini';
          const all = this.getProviders();
          return { providerId: id, meta: PROVIDERS_META[id], config: all[id] };
        },
        hasActiveApiKey: function (settings) {
          const active = this.getActiveProviderConfig(settings);
          return !!(active.config && typeof active.config.apiKey === 'string' && active.config.apiKey.trim().length > 0);
        },
        getTurns: function () {
          try {
            const raw = safeGetItem(STORAGE_KEYS.TURNS);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
          } catch (e) {
            return [];
          }
        },
        saveTurns: function (turns) {
          safeSetItem(STORAGE_KEYS.TURNS, JSON.stringify(turns));
        },
        getMemories: function () {
          try {
            const raw = safeGetItem(STORAGE_KEYS.MEMORIES);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr.sort(function (a, b) { return b.createdAt - a.createdAt; }) : [];
          } catch (e) {
            return [];
          }
        },
        saveMemories: function (cards) {
          const sorted = cards.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
          safeSetItem(STORAGE_KEYS.MEMORIES, JSON.stringify(sorted));
          return sorted;
        },
        getTaskState: function () {
          try {
            const raw = safeGetItem(STORAGE_KEYS.TASKS);
            const parsed = raw ? JSON.parse(raw) : null;
            if (parsed && typeof parsed === 'object') {
              return {
                running: parsed.running || null,
                queue: Array.isArray(parsed.queue) ? parsed.queue : [],
                completed: Array.isArray(parsed.completed) ? parsed.completed : [],
                unreadCount: Number(parsed.unreadCount) || 0
              };
            }
          } catch (e) { /* ignore */ }
          return { running: null, queue: [], completed: [], unreadCount: 0 };
        },
        saveTaskState: function (state) {
          safeSetItem(STORAGE_KEYS.TASKS, JSON.stringify({
            running: state.running || null,
            queue: (state.queue || []).slice(0, 30),
            completed: (state.completed || []).slice(0, 40),
            unreadCount: Number(state.unreadCount) || 0
          }));
        }
      };


      /* ============================================================================
       * 6.0 轻量级 Skill 技能库（本地独立存储，渐进式按需加载，零外部脚本依赖）
       * ============================================================================ */
      const DEFAULT_SKILLS = [
        {
          id: 'weekly-report',
          name: 'Weekly Report',
          description: 'Synthesize recent memory cards, action items, or the currently open document into a structured weekly report (Deliverables / Risks & Blockers / Next Week Plan).',
          instructions: [
            '# Weekly Report SOP',
            '1. Call `search_vault` (with an empty query) to retrieve recently archived memory cards and action items; if a document or spreadsheet is currently open, also call `read_current_doc`.',
            '2. Combine with any additional context provided by the user and output the following four sections in clean Markdown (respond in the user\'s language):',
            '   - **## Key Deliverables**: Group by project or theme, start each bullet with an action verb, highlight quantifiable outcomes, and eliminate fluff.',
            '   - **## Risks & Blockers**: List blockers, dependencies, or items needing alignment (state "None" if there are no notable blockers).',
            '   - **## Next Week\'s Priorities**: List 3–5 concrete, actionable items.',
            '   - **## Action Items Tracker**: Summarize open tasks in a Markdown table (`Item | Status | Notes`).',
            '3. Keep the tone crisp and pragmatic. Output the report directly without filler or pleasantries.'
          ].join('\n'),
          enabled: true,
          updatedAt: 1700000001000
        },
        {
          id: 'doc-deep-dive',
          name: 'Document Deep Dive',
          description: 'Perform a structured deep dive on the PDF, Word, spreadsheet, or TXT document currently open in the reader, extracting core takeaways and next steps.',
          instructions: [
            '# Document Deep Dive SOP',
            '1. Call `read_current_doc` to load the content of the currently open document or spreadsheet.',
            '2. Output a structured analysis report in Markdown (respond in the user\'s language) following these exact sections:',
            '   - **## Executive Summary**: Capture the essence of the document in 1–2 concise sentences.',
            '   - **## Key Insights & Data**: Extract the most important arguments, metrics, or table trends as bullet points.',
            '   - **## Blind Spots & Risks**: Identify unstated assumptions, logical gaps, or risks worth watching.',
            '   - **## Actionable Next Steps**: Provide 3 specific, practical follow-up actions.'
          ].join('\n'),
          enabled: true,
          updatedAt: 1700000002000
        },
        {
          id: 'meeting-minutes',
          name: 'Meeting Minutes',
          description: 'Distill scattered discussion notes or voice transcripts into formal meeting minutes (Decisions / Open Points / Action Items table).',
          instructions: [
            '# Meeting Minutes SOP',
            '1. If the user has not provided the full notes, call `search_vault` or `read_current_doc` first to retrieve relevant discussion context.',
            '2. Organize the output in clean Markdown (respond in the user\'s language) with the following sections:',
            '   - **## Topic & Key Decisions**',
            '   - **## Key Discussions & Open Disagreements**',
            '   - **## Action Items**: Use a Markdown table (`Task | Owner | Due Date | Priority`), marking any unspecified fields as "TBD".',
            '3. Stay strictly factual and never invent names, owners, or dates that were not mentioned.'
          ].join('\n'),
          enabled: true,
          updatedAt: 1700000003000
        }
      ];

      const SkillStore = {
        MAX_ENABLED_SKILLS: 3,
        cache: null,

        isEnabledFull: function () {
          return this.getEnabled().length >= this.MAX_ENABLED_SKILLS;
        },

        slugifyId: function (raw) {
          const base = String(raw || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 40);
          return base || ('skill-' + Date.now().toString(36));
        },

        normalize: function (item) {
          if (!item || typeof item !== 'object') return null;
          const name = String(item.name || item.title || item.id || '').trim();
          if (!name) return null;
          const id = this.slugifyId(item.id || name);
          return {
            id: id,
            name: name.slice(0, 60),
            description: String(item.description || '').trim().slice(0, 260),
            instructions: String(item.instructions || item.content || '').trim(),
            enabled: item.enabled !== false,
            updatedAt: Number(item.updatedAt) || Date.now()
          };
        },

        getAll: function () {
          if (Array.isArray(this.cache)) return this.cache;
          try {
            const raw = safeGetItem(STORAGE_KEYS.SKILLS);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                this.cache = parsed.map(this.normalize.bind(this)).filter(Boolean);
                return this.cache;
              }
            }
          } catch (e) { /* fallback to defaults */ }
          this.cache = DEFAULT_SKILLS.map(function (s) { return Object.assign({}, s); });
          this.save(this.cache);
          return this.cache;
        },

        save: function (list) {
          let enabledSeen = 0;
          const maxEnabled = this.MAX_ENABLED_SKILLS;
          const clean = (Array.isArray(list) ? list : [])
            .map(this.normalize.bind(this))
            .filter(Boolean)
            .map(function (item) {
              if (item.enabled !== false) {
                if (enabledSeen < maxEnabled) {
                  enabledSeen++;
                } else {
                  item.enabled = false;
                }
              }
              return item;
            });
          this.cache = clean;
          safeSetItem(STORAGE_KEYS.SKILLS, JSON.stringify(clean));
          return clean;
        },

        getEnabled: function () {
          return this.getAll().filter(function (s) { return s.enabled !== false; });
        },

        getById: function (idOrName) {
          const needle = String(idOrName || '').trim().toLowerCase();
          if (!needle) return null;
          const list = this.getAll();
          return list.find(function (s) {
            return s.id.toLowerCase() === needle || s.name.toLowerCase() === needle;
          }) || null;
        },

        upsert: function (skillObj, originalId) {
          const norm = this.normalize(skillObj);
          if (!norm) return null;
          const list = this.getAll().slice();
          const matchId = String(originalId || norm.id).toLowerCase();
          let targetIdx = list.findIndex(function (s) { return s.id.toLowerCase() === matchId; });
          if (targetIdx < 0) {
            targetIdx = list.findIndex(function (s) { return s.id.toLowerCase() === norm.id.toLowerCase(); });
          }
          const otherEnabled = list.reduce(function (cnt, s, i) {
            return cnt + (i !== targetIdx && s.enabled !== false ? 1 : 0);
          }, 0);
          if (norm.enabled !== false && otherEnabled >= this.MAX_ENABLED_SKILLS) {
            norm.enabled = false;
          }
          norm.updatedAt = Date.now();
          if (targetIdx >= 0) {
            list[targetIdx] = norm;
          } else {
            list.unshift(norm);
          }
          this.save(list);
          return norm;
        },

        remove: function (id) {
          const needle = String(id || '').toLowerCase();
          const next = this.getAll().filter(function (s) { return s.id.toLowerCase() !== needle; });
          this.save(next);
          return next;
        },

        toggle: function (id, enabled) {
          const list = this.getAll().slice();
          const hit = list.find(function (s) { return s.id === id; });
          if (!hit) return { ok: false, reason: 'not_found' };
          const nextEnabled = !!enabled;
          if (nextEnabled && hit.enabled === false) {
            const curEnabledCount = list.filter(function (s) { return s.enabled !== false; }).length;
            if (curEnabledCount >= this.MAX_ENABLED_SKILLS) {
              return { ok: false, reason: 'limit', skill: hit };
            }
          }
          hit.enabled = nextEnabled;
          hit.updatedAt = Date.now();
          this.save(list);
          return { ok: true, skill: hit };
        },

        matchSlashCommand: function (text) {
          const raw = String(text || '').trim();
          if (!raw.startsWith('/')) return null;
          const m = raw.match(/^\/([^\s]+)(?:\s+([\s\S]*))?$/);
          if (!m) return null;
          const token = m[1].trim().toLowerCase();
          const rest = String(m[2] || '').trim();
          const enabled = this.getEnabled();
          const hit = enabled.find(function (s) {
            return s.id.toLowerCase() === token || s.name.toLowerCase() === token;
          });
          return hit ? { skill: hit, rest: rest } : null;
        },

        getPromptIndex: function () {
          const enabled = this.getEnabled();
          if (!enabled.length) return '';
          return enabled.map(function (s) {
            return '- ' + s.id + ' (' + s.name + '): ' + (s.description || 'Custom SOP skill');
          }).join('\n');
        },

        toMarkdown: function (skill) {
          if (!skill) return '';
          const escYaml = function (v) { return String(v || '').replace(/\r?\n/g, ' ').replace(/"/g, '\\"'); };
          return [
            '---',
            'id: "' + escYaml(skill.id) + '"',
            'name: "' + escYaml(skill.name) + '"',
            'description: "' + escYaml(skill.description) + '"',
            '---',
            '',
            String(skill.instructions || '')
          ].join('\n');
        },

        parseMarkdown: function (rawText, fileName) {
          const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
          if (!text) return null;
          let id = '';
          let name = '';
          let description = '';
          let body = text;
          const fmMatch = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
          if (fmMatch) {
            const fm = fmMatch[1];
            body = fmMatch[2].trim();
            const getField = function (key) {
              const m = fm.match(new RegExp('^' + key + '\\s*:\\s*(.+)$', 'mi'));
              if (!m) return '';
              return m[1].trim().replace(/^["']|["']$/g, '');
            };
            id = getField('id');
            name = getField('name');
            description = getField('description');
          }
          if (!name) {
            const h1 = body.match(/^#\s+(.+)$/m);
            name = h1 ? h1[1].trim() : String(fileName || 'custom-skill').replace(/\.(md|markdown|txt)$/i, '');
          }
          if (!description) {
            description = body.replace(/^#.*$/gm, '').replace(/\s+/g, ' ').trim().slice(0, 120);
          }
          return this.normalize({
            id: id || name,
            name: name,
            description: description,
            instructions: body,
            enabled: true
          });
        }
      };

      /* ============================================================================
       * 6.0b 书签管理（仅文字聊天添加 · 不可编辑 · 强制启用 · 支持删除）
       * ============================================================================ */
      const BookmarkStore = {
        MAX_BOOKMARKS: 40,
        MAX_PRIORITY_FETCH: 5,
        cache: null,

        normalizeUrl: function (raw) {
          const u = String(raw || '').trim();
          if (!u) return '';
          if (/^https?:\/\//i.test(u)) return u;
          if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(u)) return 'https://' + u;
          return '';
        },

        normalizeTag: function (raw) {
          const t = String(raw || '').trim().replace(/^#+/, '').slice(0, 24);
          return t || '默认';
        },

        normalize: function (item) {
          if (!item || typeof item !== 'object') return null;
          const url = this.normalizeUrl(item.url);
          if (!url) return null;
          const host = url.replace(/^https?:\/\//i, '').split('/')[0];
          const title = String(item.title || host || '书签').trim().slice(0, 80);
          return {
            id: String(item.id || ('bm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6))),
            title: title,
            url: url,
            tag: this.normalizeTag(item.tag),
            note: String(item.note || item.description || '').trim().slice(0, 200),
            enabled: true,
            createdAt: Number(item.createdAt) || Number(item.updatedAt) || Date.now()
          };
        },

        getAll: function () {
          if (Array.isArray(this.cache)) return this.cache;
          try {
            const raw = safeGetItem(STORAGE_KEYS.BOOKMARKS);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                this.cache = parsed.map(this.normalize.bind(this)).filter(Boolean).slice(0, this.MAX_BOOKMARKS);
                return this.cache;
              }
            }
          } catch (e) { /* ignore */ }
          this.cache = [];
          return this.cache;
        },

        save: function (list) {
          const clean = (Array.isArray(list) ? list : [])
            .map(this.normalize.bind(this))
            .filter(Boolean)
            .slice(0, this.MAX_BOOKMARKS);
          this.cache = clean;
          safeSetItem(STORAGE_KEYS.BOOKMARKS, JSON.stringify(clean));
          return clean;
        },

        getEnabled: function () {
          return this.getAll();
        },

        getTags: function () {
          const set = new Set();
          this.getAll().forEach(function (b) {
            if (b.tag) set.add(b.tag);
          });
          return Array.from(set);
        },

        addFromChat: function (item) {
          const norm = this.normalize(Object.assign({}, item || {}, { enabled: true }));
          if (!norm) return null;
          const list = this.getAll().slice();
          const dupIdx = list.findIndex(function (b) { return b.url === norm.url; });
          if (dupIdx >= 0) {
            list[dupIdx] = Object.assign({}, list[dupIdx], {
              title: norm.title || list[dupIdx].title,
              tag: norm.tag || list[dupIdx].tag,
              note: norm.note || list[dupIdx].note,
              enabled: true
            });
            this.save(list);
            return list[dupIdx];
          }
          list.unshift(norm);
          this.save(list);
          return norm;
        },

        remove: function (id) {
          const next = this.getAll().filter(function (b) { return b.id !== id; });
          this.save(next);
          return next;
        },

        inferTagFromText: async function (payload) {
          const url = String((payload && payload.url) || '').trim();
          const title = String((payload && payload.title) || '').trim();
          const note = String((payload && payload.note) || '').trim();
          const rawMsg = String((payload && payload.rawText) || '').trim();
          const existingTags = this.getTags();
          const fallbackTag = function () {
            const hay = (title + ' ' + note + ' ' + rawMsg + ' ' + url).toLowerCase();
            if (/周报|日报|月报|报告|研报|纪要/.test(hay)) return '报告';
            if (/文档|手册|api|doc|docs|教程|指南|wiki|github|npm|mdn/.test(hay)) return '文档';
            if (/新闻|资讯|快讯|动态|头条|news|blog/.test(hay)) return '资讯';
            if (/研究|论文|arxiv|调研|分析|数据|统计/.test(hay)) return '研究';
            if (/工具|效率|ai|模型|prompt|软件/.test(hay)) return '工具';
            return existingTags[0] || '默认';
          };
          if (typeof Store === 'undefined' || !Store.hasActiveApiKey || !Store.hasActiveApiKey() || typeof LLM === 'undefined' || typeof LLM.call !== 'function') {
            return fallbackTag();
          }
          try {
            const active = Store.getActiveProviderConfig();
            const sys = [
              'You classify a bookmarked webpage into a concise 1-level Chinese tag (2-4 characters, no "#" or punctuation).',
              'If one of the existing tags fits well, reuse it; otherwise output a clean short category tag.',
              'Output ONLY the tag text.'
            ].join('\n');
            const msg = [
              'Existing tags: ' + (existingTags.join(', ') || 'none'),
              'Title: ' + title,
              'URL: ' + url,
              'Note: ' + note,
              'User input: ' + rawMsg
            ].join('\n');
            const out = await LLM.call({
              providerId: active.providerId,
              config: active.config,
              tier: 'fast',
              system: sys,
              messages: [{ role: 'user', content: msg }],
              json: false,
              timeoutMs: 8000
            });
            const cleaned = String(out || '').trim().replace(/^["'#*`【\[]+|["'#*`】\]]+$/g, '').split(/[\s,，。；;、/]+/)[0];
            if (cleaned && cleaned.length >= 1 && cleaned.length <= 12) {
              return this.normalizeTag(cleaned);
            }
          } catch (e) {
            Logger.warn('bookmark', '自动整理书签标签失败，使用规则兜底', { error: e && e.message ? e.message : String(e) });
          }
          return fallbackTag();
        }
      };

      /* ============================================================================
       * 6.1 本地数据版本迁移（静默增量演进，异常自动回滚，绝不丢失用户数据）
       * ============================================================================ */
      const StorageMigration = {
        getVersion: function () {
          const raw = safeGetItem(STORAGE_KEYS.SCHEMA_VERSION);
          const n = parseInt(raw, 10);
          return (isFinite(n) && n >= 0) ? n : 0;
        },

        setVersion: function (v) {
          safeSetItem(STORAGE_KEYS.SCHEMA_VERSION, String(v));
        },

        hasAnyExistingData: function () {
          const keys = [
            STORAGE_KEYS.SETTINGS,
            STORAGE_KEYS.PROVIDERS,
            STORAGE_KEYS.TURNS,
            STORAGE_KEYS.MEMORIES,
            STORAGE_KEYS.PROFILE,
            STORAGE_KEYS.TASKS
          ];
          for (let i = 0; i < keys.length; i++) {
            if (safeGetItem(keys[i]) !== null) return true;
          }
          return false;
        },

        takeSnapshot: function () {
          const snap = {};
          const keys = [
            STORAGE_KEYS.SCHEMA_VERSION,
            STORAGE_KEYS.SETTINGS,
            STORAGE_KEYS.PROVIDERS,
            STORAGE_KEYS.TURNS,
            STORAGE_KEYS.MEMORIES,
            STORAGE_KEYS.PROFILE,
            STORAGE_KEYS.TASKS
          ];
          for (let i = 0; i < keys.length; i++) {
            snap[keys[i]] = safeGetItem(keys[i]);
          }
          return snap;
        },

        restoreSnapshot: function (snap) {
          if (!snap || typeof snap !== 'object') return;
          const keys = Object.keys(snap);
          for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            if (snap[k] !== null && snap[k] !== undefined) {
              safeSetItem(k, snap[k]);
            }
          }
        },

        steps: [
          {
            to: 1,
            name: 'normalize-core-records',
            run: function () {
              // 清理旧版残留字段并规范核心结构，保留所有用户记忆/画像/密钥
              const rawSettings = safeGetItem(STORAGE_KEYS.SETTINGS);
              if (rawSettings) {
                const s = JSON.parse(rawSettings);
                if (s && typeof s === 'object') {
                  delete s.bargeIn;
                  if (!PERSONAS_BASE[s.persona]) s.persona = 'friendly_concise';
                  if (!PROVIDERS_META[s.activeProvider]) s.activeProvider = 'gemini';
                  if (!I18N[s.language]) s.language = 'zh-CN';
                  safeSetItem(STORAGE_KEYS.SETTINGS, JSON.stringify(s));
                }
              }
            }
          },
          {
            to: 2,
            name: 'dual-brain-and-fast-defaults',
            run: function () {
              // 升级至快慢双脑配置：为旧配置补齐 taskModel，并平滑升级旧版偏慢的默认对话模型
              const rawProviders = safeGetItem(STORAGE_KEYS.PROVIDERS);
              if (!rawProviders) return;
              const saved = JSON.parse(rawProviders);
              if (!saved || typeof saved !== 'object') return;
              const ids = Object.keys(PROVIDERS_META);
              let changed = false;
              for (let i = 0; i < ids.length; i++) {
                const id = ids[i];
                const meta = PROVIDERS_META[id];
                if (!saved[id] || typeof saved[id] !== 'object') continue;
                const entry = saved[id];
                const hadTaskModel = !!(entry.taskModel && String(entry.taskModel).trim());
                if (!hadTaskModel) {
                  // 旧版本仅单模型时，若命中上一代默认慢模型，则自动拆分至快慢双槽
                  if (id === 'gemini' && entry.model === 'gemini-4-hydrogen') {
                    entry.model = meta.defaultModel;
                    entry.taskModel = meta.defaultTaskModel;
                  } else if (id === 'anthropic' && entry.model === 'claude-sonnet-5-5') {
                    entry.model = meta.defaultModel;
                    entry.taskModel = meta.defaultTaskModel;
                  } else if (id === 'openai' && entry.model === 'gpt-6.1-sol') {
                    entry.model = meta.defaultModel;
                    entry.taskModel = meta.defaultTaskModel;
                  } else {
                    entry.taskModel = meta.defaultTaskModel || entry.model || meta.defaultModel;
                  }
                  changed = true;
                }
              }
              if (changed) {
                safeSetItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(saved));
              }
            }
          }
        ],

        runIfNeeded: async function () {
          const curVer = this.getVersion();
          if (curVer >= CURRENT_SCHEMA_VERSION) return false;

          // 全新用户无历史数据，直接写入当前版本号，不弹出加载遮罩
          if (curVer === 0 && !this.hasAnyExistingData()) {
            this.setVersion(CURRENT_SCHEMA_VERSION);
            return false;
          }

          const startedAt = Date.now();
          if (typeof UI !== 'undefined' && UI.showLoading) {
            UI.showLoading(t('loadingApp'), t('loadingAppSub'));
          }

          // 让出一帧确保加载遮罩完成首绘
          await new Promise(function (resolve) {
            if (typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(function () { setTimeout(resolve, 16); });
            } else {
              setTimeout(resolve, 16);
            }
          });

          let workingVer = curVer;
          try {
            for (let i = 0; i < this.steps.length; i++) {
              const step = this.steps[i];
              if (step.to <= workingVer) continue;
              const snap = this.takeSnapshot();
              try {
                step.run();
                workingVer = step.to;
                this.setVersion(workingVer);
                Logger.info('storage', '数据版本同步完成', { to: step.to, step: step.name });
              } catch (stepErr) {
                this.restoreSnapshot(snap);
                Logger.error('storage', '数据版本同步异常，已安全回滚', {
                  to: step.to,
                  step: step.name,
                  error: stepErr && stepErr.message ? stepErr.message : String(stepErr)
                });
                break;
              }
            }
          } finally {
            const elapsed = Date.now() - startedAt;
            if (elapsed < 280) {
              await new Promise(function (resolve) { setTimeout(resolve, 280 - elapsed); });
            }
            if (typeof UI !== 'undefined' && UI.hideLoading) {
              UI.hideLoading();
            }
          }
          return true;
        }
      };

      /* ============================================================================
       * 7. 全局运行态
       * ============================================================================ */
      const AppState = {
        settings: Object.assign({}, DEFAULT_SETTINGS),
        providers: Store.buildDefaultProviders(),
        turns: [],
        memories: [],
        profile: null,
        convState: 'idle',
        providerStatus: 'unconfigured',
        providerError: '',
        reqId: 0,
        speakId: 0,
        pendingUserText: '',
        deferredUserText: '',
        bargeEvalCount: 0,
        pendingTaskAnnouncement: '',
        currentSentence: '',
        lastSpokenReply: '',
        lastSpeakEndAt: 0,
        lastTurnAt: 0,
        archiving: false,
        idleTimerId: null,
        workMode: false,
        sessionInputMode: '',
        textMode: false,
        selectedMemoryId: '',
        activeWorkspaceTab: 'vault',
        onboardingStep: 0,
        onboardingProviderId: 'gemini',
        confirmResolver: null,
        voices: [],
        micLevel: 0
      };

      function getPersonaMeta() {
        const base = PERSONAS_BASE.friendly_concise;
        const pack = I18N[getLangCode()] || I18N['zh-CN'];
        const localized = (pack.personas && pack.personas.friendly_concise) || I18N['zh-CN'].personas.friendly_concise;
        return Object.assign({}, base, localized);
      }

      function getLocalizedProviderInfo(providerId) {
        const meta = PROVIDERS_META[providerId];
        const pack = I18N[getLangCode()] || I18N['zh-CN'];
        const loc = (pack.providers && pack.providers[providerId]) || I18N['zh-CN'].providers[providerId];
        return {
          meta: meta,
          desc: loc.desc,
          presets: meta.presets.map(function (id, idx) {
            return { id: id, tag: loc.tags[idx] || '' };
          })
        };
      }
