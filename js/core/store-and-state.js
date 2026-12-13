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
            if (merged.theme !== 'dark' && merged.theme !== 'light' && merged.theme !== 'mono') merged.theme = 'mono';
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
          if (active.meta && active.meta.noKeyRequired) return true;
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
        _memoriesCache: [],
        _taskStateCache: { running: null, runningList: [], queue: [], completed: [], activityLog: [], unreadCount: 0 },
        _idbReady: false,

        initIDB: async function () {
          if (typeof AynIDB === 'undefined' || !AynIDB.open) {
            throw new Error('INDEXEDDB_MODULE_MISSING');
          }
          await AynIDB.open(2500);

          const migratedKey = 'ayn_idb_migrated_v1';
          if (safeGetItem(migratedKey) !== '1') {
            let legacyMems = [];
            try {
              const rawM = safeGetItem(STORAGE_KEYS.MEMORIES);
              const parsedM = rawM ? JSON.parse(rawM) : [];
              if (Array.isArray(parsedM)) legacyMems = parsedM.filter(function (x) { return x && x.id; });
            } catch (_) {}
            const existingMems = await AynIDB.getAll('memories');
            if (!existingMems.length && legacyMems.length) {
              await AynIDB.replaceAll('memories', legacyMems);
            }

            let legacyTasks = null;
            try {
              const rawT = safeGetItem(STORAGE_KEYS.TASKS);
              const parsedT = rawT ? JSON.parse(rawT) : null;
              if (parsedT && typeof parsedT === 'object') legacyTasks = parsedT;
            } catch (_) {}
            const existingTaskRec = await AynIDB.get('tasks', 'task_state');
            if ((!existingTaskRec || !existingTaskRec.data) && legacyTasks) {
              await AynIDB.put('tasks', { id: 'task_state', data: legacyTasks, updatedAt: Date.now() });
            }

            const mergedDrafts = [];
            const seenDraftIds = {};
            ['ayn_minimal_md_drafts_v2', 'ayn_writer_drafts_v1'].forEach(function (k) {
              try {
                const rawD = safeGetItem(k);
                const arrD = rawD ? JSON.parse(rawD) : [];
                if (Array.isArray(arrD)) {
                  arrD.forEach(function (d) {
                    if (!d || typeof d !== 'object') return;
                    const id = String(d.id || ('draft_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)));
                    if (seenDraftIds[id]) return;
                    seenDraftIds[id] = true;
                    mergedDrafts.push({
                      id: id,
                      type: 'write',
                      title: String(d.title || '').slice(0, 160),
                      content: String(d.content || ''),
                      images: Array.isArray(d.images) ? d.images.slice(0, 24) : [],
                      status: d.status === 'archived' ? 'archived' : 'draft',
                      archivedAt: Number(d.archivedAt) || 0,
                      updatedAt: Number(d.updatedAt) || Date.now(),
                      scrollTop: Number(d.scrollTop) || 0
                    });
                  });
                }
              } catch (_) {}
            });
            const existingDrafts = await AynIDB.getAll('drafts');
            if (!existingDrafts.length && mergedDrafts.length) {
              await AynIDB.replaceAll('drafts', mergedDrafts);
            }

            safeSetItem(migratedKey, '1');
            try {
              if (typeof window !== 'undefined' && window.localStorage) {
                window.localStorage.removeItem(STORAGE_KEYS.MEMORIES);
                window.localStorage.removeItem(STORAGE_KEYS.TASKS);
                window.localStorage.removeItem('ayn_minimal_md_drafts_v2');
                window.localStorage.removeItem('ayn_writer_drafts_v1');
              }
            } catch (_) {}
          }

          const mems = await AynIDB.getAll('memories');
          this._memoriesCache = Array.isArray(mems)
            ? mems.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); })
            : [];

          const taskRec = await AynIDB.get('tasks', 'task_state');
          const parsedT = (taskRec && taskRec.data && typeof taskRec.data === 'object') ? taskRec.data : null;
          this._taskStateCache = parsedT ? {
            running: parsedT.running || null,
            runningList: Array.isArray(parsedT.runningList) ? parsedT.runningList : [],
            queue: Array.isArray(parsedT.queue) ? parsedT.queue : [],
            completed: Array.isArray(parsedT.completed) ? parsedT.completed : [],
            activityLog: Array.isArray(parsedT.activityLog) ? parsedT.activityLog : [],
            unreadCount: Number(parsedT.unreadCount) || 0
          } : { running: null, runningList: [], queue: [], completed: [], activityLog: [], unreadCount: 0 };

          const drafts = await AynIDB.getAll('drafts');
          if (typeof WriterDraftStore !== 'undefined' && WriterDraftStore._hydrateFromIDB) {
            WriterDraftStore._hydrateFromIDB(drafts);
          }

          this._idbReady = true;
          return true;
        },

        getMemories: function () {
          return Array.isArray(this._memoriesCache)
            ? this._memoriesCache.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); })
            : [];
        },
        saveMemories: function (cards) {
          const sorted = (Array.isArray(cards) ? cards : []).slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
          this._memoriesCache = sorted;
          if (typeof AynIDB !== 'undefined' && AynIDB.ready) {
            AynIDB.replaceAll('memories', sorted).catch(function (err) {
              if (typeof console !== 'undefined') console.error('[AynIDB] saveMemories failed:', err);
            });
          }
          return sorted;
        },
        getTaskState: function () {
          const parsed = this._taskStateCache;
          if (parsed && typeof parsed === 'object') {
            return {
              running: parsed.running || null,
              runningList: Array.isArray(parsed.runningList) ? parsed.runningList.slice() : [],
              queue: Array.isArray(parsed.queue) ? parsed.queue.slice() : [],
              completed: Array.isArray(parsed.completed) ? parsed.completed.slice() : [],
              activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog.slice() : [],
              unreadCount: Number(parsed.unreadCount) || 0
            };
          }
          return { running: null, runningList: [], queue: [], completed: [], activityLog: [], unreadCount: 0 };
        },
        saveTaskState: function (state) {
          const payload = {
            running: state.running || null,
            runningList: Array.isArray(state.runningList) ? state.runningList.slice(0, 10) : [],
            queue: (state.queue || []).slice(0, 50),
            completed: (state.completed || []).slice(0, 200),
            activityLog: Array.isArray(state.activityLog) ? state.activityLog.slice(0, 200) : [],
            unreadCount: Number(state.unreadCount) || 0
          };
          this._taskStateCache = payload;
          if (typeof AynIDB !== 'undefined' && AynIDB.ready) {
            AynIDB.put('tasks', { id: 'task_state', data: payload, updatedAt: Date.now() }).catch(function (err) {
              if (typeof console !== 'undefined') console.error('[AynIDB] saveTaskState failed:', err);
            });
          }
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
       * 6.2 日程待办与周期性定时任务存储 + 后台守护调度器 (ScheduleStore / ScheduleDaemon)
       * ============================================================================ */
      const ScheduleStore = {
        KEY: 'ayn_schedules_v1',
        cache: null,

        getAll: function () {
          if (Array.isArray(this.cache)) return this.cache;
          try {
            const raw = safeGetItem(this.KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            this.cache = Array.isArray(parsed) ? parsed : [];
          } catch (e) {
            this.cache = [];
          }
          return this.cache;
        },

        save: function (list) {
          const clean = Array.isArray(list) ? list.slice(0, 120) : [];
          this.cache = clean;
          safeSetItem(this.KEY, JSON.stringify(clean));
          return clean;
        },

        add: function (item) {
          const now = Date.now();
          const entry = Object.assign({
            id: 'sched_' + now + '_' + Math.random().toString(36).slice(2, 6),
            kind: 'todo',         // 'todo' (one-shot date/time) | 'cron' (recurring automation)
            title: '新日程',
            dueAt: 0,             // epoch ms for one-shot todo
            recurrence: '',       // 'daily' | 'weekdays' | 'weekly' | 'interval'
            timeOfDay: '09:30',   // HH:MM
            intervalMin: 0,
            service: 'reminder',  // 'reminder' | 'stock' | 'weather' | 'fx' | 'crypto'
            payload: {},
            enabled: true,
            done: false,
            notifiedAt: 0,
            lastRunAt: 0,
            lastResult: '',
            createdAt: now
          }, item || {});
          const list = [entry].concat(this.getAll());
          this.save(list);
          return entry;
        },

        update: function (id, patch) {
          const list = this.getAll().slice();
          const idx = list.findIndex(function (x) { return x.id === id; });
          if (idx < 0) return null;
          list[idx] = Object.assign({}, list[idx], patch || {});
          this.save(list);
          return list[idx];
        },

        remove: function (id) {
          const next = this.getAll().filter(function (x) { return x.id !== id; });
          this.save(next);
          return next;
        },

        getActive: function () {
          return this.getAll().filter(function (s) { return s && s.status !== 'done' && !s.done; });
        },

        complete: function (id) {
          return this.update(id, { done: true, enabled: false, completedAt: Date.now() });
        },

        completeByIndex: function (oneBasedIdx) {
          const idx = parseInt(oneBasedIdx, 10) - 1;
          const active = this.getActive();
          if (isNaN(idx) || idx < 0 || idx >= active.length) return null;
          return this.complete(active[idx].id);
        },

        completeByKeyword: function (keyword) {
          const kw = String(keyword || '').trim().toLowerCase();
          if (!kw) return [];
          const tokens = kw.split(/[\s,，。；;、]+/).filter(Boolean);
          const active = this.getActive();
          const matched = active.filter(function (s) {
            const hay = (String(s.title || '') + ' ' + String(s.service || '')).toLowerCase();
            if (hay.indexOf(kw) >= 0) return true;
            return tokens.length > 0 && tokens.every(function (tk) { return hay.indexOf(tk) >= 0; });
          });
          const targets = matched.length ? matched : active.filter(function (s) {
            const hay = (String(s.title || '') + ' ' + String(s.service || '')).toLowerCase();
            return tokens.some(function (tk) { return tk.length >= 2 && hay.indexOf(tk) >= 0; });
          });
          const self = this;
          return targets.map(function (item) { return self.complete(item.id); }).filter(Boolean);
        },

        completeAll: function () {
          const active = this.getActive();
          const self = this;
          return active.map(function (item) { return self.complete(item.id); }).filter(Boolean);
        },

        removeByIndex: function (oneBasedIdx) {
          const idx = parseInt(oneBasedIdx, 10) - 1;
          const active = this.getActive();
          if (isNaN(idx) || idx < 0 || idx >= active.length) return null;
          const target = active[idx];
          this.remove(target.id);
          return target;
        },

        removeByKeyword: function (keyword) {
          const kw = String(keyword || '').trim().toLowerCase();
          if (!kw) return [];
          const tokens = kw.split(/[\s,，。；;、]+/).filter(Boolean);
          const active = this.getActive();
          const matched = active.filter(function (s) {
            const hay = (String(s.title || '') + ' ' + String(s.service || '')).toLowerCase();
            if (hay.indexOf(kw) >= 0) return true;
            return tokens.length > 0 && tokens.every(function (tk) { return hay.indexOf(tk) >= 0; });
          });
          const targets = matched.length ? matched : active.filter(function (s) {
            const hay = (String(s.title || '') + ' ' + String(s.service || '')).toLowerCase();
            return tokens.some(function (tk) { return tk.length >= 2 && hay.indexOf(tk) >= 0; });
          });
          const ids = new Set(targets.map(function (t) { return t.id; }));
          if (ids.size) {
            this.save(this.getAll().filter(function (x) { return !ids.has(x.id); }));
          }
          return targets;
        },

        parseNaturalCommand: function (rawText) {
          const text = String(rawText || '').trim();
          if (!text || text.length < 4) return null;

          // 1) Recurring automation: 每天 / 每个交易日 / 工作日 / 每周 / 每隔X分钟 + 查股价/天气/汇率/提醒
          const isRecurring = /(每(?:天|日|个?交易日|个?工作日|周)|每隔\s*\d+\s*(?:分钟|小时)|定时(?:查|查询|监控|提醒|播报))/.test(text);
          const isReminder = /(提醒我|待办|日程|别忘了|叫我|闹钟|schedule|remind me)/i.test(text);
          if (!isRecurring && !isReminder) return null;

          // Parse HH:MM
          let hour = 9, minute = 30;
          let hasExplicitTime = false;
          const timeMatch = text.match(/(?:(上午|早上|清晨|凌晨|中午|下午|晚上|今晚|明早|明晚)\s*)?(\d{1,2})\s*(?:[:：点时]\s*(\d{1,2})?|(半))/);
          if (timeMatch) {
            hasExplicitTime = true;
            const period = timeMatch[1] || '';
            hour = parseInt(timeMatch[2], 10);
            minute = timeMatch[4] ? 30 : (timeMatch[3] ? parseInt(timeMatch[3], 10) : 0);
            if (/下午|晚上|今晚|明晚/.test(period) && hour < 12) hour += 12;
            if (/中午/.test(period) && hour < 11) hour += 12;
            hour = Math.max(0, Math.min(23, hour));
            minute = Math.max(0, Math.min(59, minute));
          }
          const hhmm = String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');

          // Detect stock / weather / fx / crypto service
          let service = 'reminder';
          let payload = {};
          if (/(股价|股票|美股|行情|大盘|AAPL|NVDA|TSLA|MSFT|GOOG|META|AMZN|茅台|腾讯)/i.test(text)) {
            service = 'stock';
            const tickers = [];
            const codeMatches = text.match(/\b[A-Z]{2,5}\b/g) || [];
            codeMatches.forEach(function (c) {
              if (tickers.indexOf(c) < 0 && !/^(AM|PM|USD|CNY|RMB|API)$/i.test(c)) tickers.push(c);
            });
            const cnMap = { '苹果': 'AAPL', '英伟达': 'NVDA', '特斯拉': 'TSLA', '微软': 'MSFT', '谷歌': 'GOOG', '亚马逊': 'AMZN', '腾讯': '0700.HK', '茅台': '600519.SS' };
            Object.keys(cnMap).forEach(function (k) {
              if (text.indexOf(k) >= 0 && tickers.indexOf(cnMap[k]) < 0) tickers.push(cnMap[k]);
            });
            payload = { symbols: tickers.length ? tickers : ['AAPL', 'NVDA'] };
          } else if (/天气|气温|下雨/.test(text)) {
            service = 'weather';
            const cm = text.match(/(?:查(?:一下)?|看(?:一下)?|播报)?([\u4e00-\u9fa5A-Za-z]{2,12})(?:的)?天气/);
            payload = { city: (cm && cm[1] ? cm[1].replace(/今天|明天|每天|早上|上午/g, '') : '上海') || '上海', days: 1 };
          } else if (/汇率|美元|日元|欧元/.test(text)) {
            service = 'fx';
            payload = { from: 'USD', to: 'CNY', amount: 1 };
          } else if (/(比特币|以太坊|BTC|ETH|SOL|币价)/i.test(text)) {
            service = 'crypto';
            const coin = /以太|ETH/i.test(text) ? 'ethereum' : (/SOL/i.test(text) ? 'solana' : 'bitcoin');
            payload = { coin: coin, vs: 'usd' };
          }

          if (isRecurring) {
            let recurrence = 'daily';
            let intervalMin = 0;
            const ivm = text.match(/每隔\s*(\d+)\s*(分钟|小时)/);
            if (ivm) {
              recurrence = 'interval';
              intervalMin = parseInt(ivm[1], 10) * (ivm[2] === '小时' ? 60 : 1);
            } else if (/交易日|工作日/.test(text)) {
              recurrence = 'weekdays';
            } else if (/每周/.test(text)) {
              recurrence = 'weekly';
            }
            const title = service === 'stock'
              ? ('定时查股价 · ' + (payload.symbols || []).join(', '))
              : text.replace(/^(请|帮我|麻烦)/, '').trim().slice(0, 28);
            return {
              kind: 'cron',
              title: title,
              recurrence: recurrence,
              timeOfDay: hhmm,
              intervalMin: intervalMin,
              service: service,
              payload: payload
            };
          }

          // One-shot date/time todo
          const target = new Date();
          const inMin = text.match(/(\d+)\s*分钟后/);
          const inHr = text.match(/(\d+)\s*小时后/);
          if (inMin) {
            target.setTime(Date.now() + parseInt(inMin[1], 10) * 60000);
          } else if (inHr) {
            target.setTime(Date.now() + parseInt(inHr[1], 10) * 3600000);
          } else {
            if (/后天/.test(text)) target.setDate(target.getDate() + 2);
            else if (/明天|明早|明晚/.test(text)) target.setDate(target.getDate() + 1);
            const md = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/);
            if (md) {
              target.setMonth(parseInt(md[1], 10) - 1, parseInt(md[2], 10));
            }
            if (hasExplicitTime) {
              target.setHours(hour, minute, 0, 0);
            } else {
              target.setHours(target.getHours() + 1, 0, 0, 0);
            }
            if (target.getTime() <= Date.now()) {
              target.setDate(target.getDate() + 1);
            }
          }

          let cleanTitle = text
            .replace(/(?:今天|明天|后天|今晚|明早|明晚|\d{1,2}月\d{1,2}[日号]|\d+\s*(?:分钟|小时)后)/g, '')
            .replace(/(?:上午|早上|清晨|凌晨|中午|下午|晚上)?\s*\d{1,2}\s*(?:[:：点时]\s*\d{0,2}|半)?/g, '')
            .replace(/(?:请|帮我|记得|提醒我|安排待办|加个日程|待办|日程)/g, '')
            .replace(/^[，,：:\s]+|[，,。！!？?\s]+$/g, '')
            .trim();
          if (!cleanTitle) cleanTitle = text.slice(0, 26);

          return {
            kind: 'todo',
            title: cleanTitle.slice(0, 42),
            dueAt: target.getTime(),
            service: service,
            payload: payload
          };
        }
      };

      const ScheduleDaemon = {
        timerId: 0,
        start: function () {
          if (this.timerId) return;
          const self = this;
          this.timerId = setInterval(function () { self.tick(); }, 15000);
          setTimeout(function () { self.tick(); }, 2500);
        },

        runNow: async function (itemId) {
          const item = ScheduleStore.getAll().find(function (x) { return x.id === itemId; });
          if (!item) return null;
          let resultText = '';
          if (item.service && item.service !== 'reminder' && typeof RealtimeDataService !== 'undefined') {
            try {
              const res = await RealtimeDataService.executeQuery(Object.assign({ service: item.service }, item.payload || {}));
              resultText = res && res.ok ? (res.spokenText || res.contextLine) : ((res && res.spokenFallback) || '实时数据暂不可用');
            } catch (e) {
              resultText = '执行失败：' + (e && e.message ? e.message : String(e));
            }
          } else {
            resultText = '日程提醒：' + item.title;
          }
          const updated = ScheduleStore.update(item.id, {
            lastRunAt: Date.now(),
            lastResult: resultText,
            notifiedAt: Date.now()
          });
          if (typeof StageTaskSlot !== 'undefined' && StageTaskSlot.notifySchedule) {
            StageTaskSlot.notifySchedule(updated || item, 'triggered');
          }
          if (typeof UI !== 'undefined' && UI.renderScheduleTab) {
            UI.renderScheduleTab();
          }
          return updated;
        },

        tick: function () {
          const now = Date.now();
          const d = new Date(now);
          const day = d.getDay(); // 0 Sun .. 6 Sat
          const curHHMM = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
          const list = ScheduleStore.getAll();

          for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (!item || !item.enabled) continue;

            if (item.kind === 'todo' && !item.done && item.dueAt > 0) {
              const diff = item.dueAt - now;
              // Trigger 5 min before due or when due (once per 10 min)
              if (diff <= 5 * 60 * 1000 && diff >= -60 * 60 * 1000 && (!item.notifiedAt || now - item.notifiedAt > 10 * 60 * 1000)) {
                ScheduleStore.update(item.id, { notifiedAt: now });
                if (typeof StageTaskSlot !== 'undefined' && StageTaskSlot.notifySchedule) {
                  StageTaskSlot.notifySchedule(item, diff > 0 ? 'upcoming' : 'due');
                }
              }
            } else if (item.kind === 'cron') {
              let shouldFire = false;
              if (item.recurrence === 'interval' && item.intervalMin > 0) {
                if (!item.lastRunAt || (now - item.lastRunAt) >= item.intervalMin * 60000) {
                  shouldFire = true;
                }
              } else if (item.timeOfDay === curHHMM) {
                const dayOk = item.recurrence === 'weekdays' ? (day >= 1 && day <= 5) : true;
                const notRanThisMin = !item.lastRunAt || (now - item.lastRunAt) > 65000;
                if (dayOk && notRanThisMin) shouldFire = true;
              }
              if (shouldFire) {
                this.runNow(item.id);
              }
            }
          }
        }
      };

      /* ============================================================================
       * 6.2.5 极简备忘录本地存储 (MemoStore) — 纯聊天气泡交互，无弹窗
       * ============================================================================ */
      const MemoStore = (typeof window !== 'undefined' ? (window.MemoStore = {}) : {});
      Object.assign(MemoStore, {
        KEY: 'ayn_memos_v1',
        cache: null,

        getAll: function () {
          if (Array.isArray(this.cache)) return this.cache;
          try {
            const raw = safeGetItem(this.KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            this.cache = Array.isArray(parsed) ? parsed : [];
          } catch (_) {
            this.cache = [];
          }
          return this.cache;
        },

        save: function (list) {
          const clean = Array.isArray(list) ? list.slice(0, 200) : [];
          this.cache = clean;
          safeSetItem(this.KEY, JSON.stringify(clean));
          return clean;
        },

        add: function (content, tag) {
          const text = String(content || '').trim();
          if (!text) return null;
          const now = Date.now();
          const entry = {
            id: 'memo_' + now + '_' + Math.random().toString(36).slice(2, 6),
            content: text,
            tag: String(tag || '').trim() || '备忘',
            createdAt: now
          };
          const list = [entry].concat(this.getAll());
          this.save(list);
          return entry;
        },

        remove: function (id) {
          const next = this.getAll().filter(function (x) { return x.id !== id; });
          this.save(next);
          return next;
        },

        search: function (keyword) {
          const all = this.getAll();
          const kw = String(keyword || '').trim().toLowerCase();
          if (!kw) return all;
          const tokens = kw.split(/[\s,，。；;、]+/).filter(Boolean);
          return all.filter(function (m) {
            const hay = (String(m.content || '') + ' ' + String(m.tag || '')).toLowerCase();
            return tokens.some(function (tk) { return hay.indexOf(tk) >= 0; });
          });
        },

        removeByIndex: function (oneBasedIdx) {
          const idx = parseInt(oneBasedIdx, 10) - 1;
          const all = this.getAll();
          if (isNaN(idx) || idx < 0 || idx >= all.length) return null;
          const target = all[idx];
          this.remove(target.id);
          return target;
        },

        removeByKeyword: function (keyword) {
          const kw = String(keyword || '').trim().toLowerCase();
          if (!kw) return [];
          const tokens = kw.split(/[\s,，。；;、]+/).filter(Boolean);
          const all = this.getAll();
          const exact = all.filter(function (m) {
            const hay = (String(m.content || '') + ' ' + String(m.tag || '')).toLowerCase();
            if (hay.indexOf(kw) >= 0) return true;
            return tokens.length > 0 && tokens.every(function (tk) { return hay.indexOf(tk) >= 0; });
          });
          const targets = exact.length ? exact : all.filter(function (m) {
            const hay = (String(m.content || '') + ' ' + String(m.tag || '')).toLowerCase();
            return tokens.some(function (tk) { return tk.length >= 2 && hay.indexOf(tk) >= 0; });
          });
          const ids = new Set(targets.map(function (t) { return t.id; }));
          if (ids.size) {
            this.save(all.filter(function (x) { return !ids.has(x.id); }));
          }
          return targets;
        },

        clear: function () {
          const count = this.getAll().length;
          this.save([]);
          return count;
        }
      });

      /* ============================================================================
       * 6.3 独立「阅读与写作」文稿与图片附件本地存储 (WriterDraftStore)
       * ============================================================================ */
      const WriterDraftStore = {
        KEY: 'ayn_writer_drafts_v1',
        _cache: [],
        _normalize: function (d) {
          if (!d || typeof d !== 'object') return null;
          return {
            id: String(d.id || ('draft_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5))),
            type: 'write',
            title: String(d.title || '').slice(0, 160),
            content: String(d.content || ''),
            images: Array.isArray(d.images) ? d.images.slice(0, 24) : [],
            status: d.status === 'archived' ? 'archived' : 'draft',
            archivedAt: Number(d.archivedAt) || 0,
            updatedAt: Number(d.updatedAt) || Date.now(),
            scrollTop: Number(d.scrollTop) || 0
          };
        },
        _hydrateFromIDB: function (items) {
          const self = this;
          const arr = Array.isArray(items) ? items.map(function (d) { return self._normalize(d); }).filter(Boolean) : [];
          arr.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
          this._cache = arr;
          return this._cache;
        },
        getAll: function () {
          return Array.isArray(this._cache) ? this._cache.slice() : [];
        },
        saveAll: function (list) {
          const self = this;
          const clean = (Array.isArray(list) ? list : [])
            .map(function (d) { return self._normalize(d); })
            .filter(Boolean);
          this._cache = clean;
          if (typeof AynIDB !== 'undefined' && AynIDB.ready) {
            AynIDB.replaceAll('drafts', clean).catch(function (err) {
              if (typeof console !== 'undefined') console.error('[AynIDB] saveDrafts failed:', err);
            });
          }
          return clean;
        },
        getCurrent: function () {
          const all = this.getAll();
          const active = all.find(function (d) { return d.status !== 'archived'; });
          if (active) return active;
          return { id: 'draft_' + Date.now(), type: 'write', title: '', content: '', images: [], status: 'draft', archivedAt: 0, updatedAt: Date.now(), scrollTop: 0 };
        },
        saveCurrent: function (draft) {
          const all = this.getAll();
          const clean = this._normalize(Object.assign({}, draft, { updatedAt: Date.now() }));
          const idx = all.findIndex(function (d) { return d.id === clean.id; });
          if (idx >= 0) all[idx] = clean;
          else all.unshift(clean);
          this.saveAll(all);
          return clean;
        },
        archive: function (id) {
          const all = this.getAll();
          let target = null;
          for (let i = 0; i < all.length; i++) {
            if (all[i].id === id) {
              all[i] = Object.assign({}, all[i], { status: 'archived', archivedAt: Date.now(), updatedAt: Date.now() });
              target = all[i];
              break;
            }
          }
          if (target) this.saveAll(all);
          return target;
        },
        unarchive: function (id) {
          const all = this.getAll();
          let target = null;
          for (let i = 0; i < all.length; i++) {
            if (all[i].id === id) {
              all[i] = Object.assign({}, all[i], { status: 'draft', archivedAt: 0, updatedAt: Date.now() });
              target = all[i];
              break;
            }
          }
          if (target) this.saveAll(all);
          return target;
        },
        remove: function (id) {
          const next = this.getAll().filter(function (d) { return d.id !== id; });
          this.saveAll(next);
          return next;
        }
      };

      if (typeof window !== 'undefined') {
        window.addEventListener('DOMContentLoaded', function () {
          setTimeout(function () { ScheduleDaemon.start(); }, 1200);
        });
      }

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
