'use strict';

/* ============================================================================
 * Ayn Native Tool Calling Protocol Registry (js/services/tool-protocol.js)
 * 声明式能力词典：本地只声明「有哪些私有数据与工具 + 调用结构 + 灵动岛记账策略」
 * 意图理解与步骤规划 100% 交由大模型通过原生 Tool Calling 自主完成
 * ============================================================================ */
(function initToolProtocol(globalScope) {
  function isEnLang() {
    try {
      const lc = (typeof getLangCode === 'function') ? String(getLangCode() || '') : '';
      return lc.toLowerCase().indexOf('en') === 0;
    } catch (_) {
      return false;
    }
  }

  function safeStr(v, maxLen) {
    const s = String(v === undefined || v === null ? '' : v).trim();
    return maxLen ? s.slice(0, maxLen) : s;
  }

  function getEnabledRealtimeServices() {
    const allowed = ['weather', 'fx', 'crypto', 'stock'];
    if (typeof ServiceRegistry === 'undefined' || !ServiceRegistry.getEnabled) {
      return allowed.slice();
    }
    const enabled = ServiceRegistry.getEnabled().map(function (s) { return String(s.id || '').toLowerCase(); });
    return allowed.filter(function (id) { return enabled.indexOf(id) >= 0; });
  }

  function isWebSearchEnabled() {
    if (typeof ServiceRegistry === 'undefined' || !ServiceRegistry.getById) return true;
    const srv = ServiceRegistry.getById('web_search');
    return !srv || srv.enabled !== false;
  }

  function supportsImageGeneration() {
    try {
      const pid = (typeof Store !== 'undefined' && Store.getActiveProviderConfig)
        ? ((Store.getActiveProviderConfig() || {}).providerId || '')
        : '';
      return pid === 'openai' || pid === 'gemini';
    } catch (_) {
      return false;
    }
  }

  const TOOLS = [
    {
      name: 'manage_schedule',
      mode: 'direct',
      islandRecord: 'write_only',
      category: 'schedule',
      getSpec: function () {
        return {
          name: 'manage_schedule',
          description: 'Manage the user\'s local todos, one-shot reminders, and recurring scheduled automations (cron). Use op="add" to create a reminder/todo/recurring schedule, op="query" to view active todos/schedules, op="complete" to mark one/specific/all todos done, and op="delete" to remove/cancel specific reminders or todos. For relative times like "10 minutes later" or "tomorrow 3pm", compute exact local dueIso from the current local device time.',
          parameters: {
            type: 'object',
            properties: {
              op: {
                type: 'string',
                enum: ['add', 'query', 'complete', 'delete'],
                description: 'Operation to perform on local schedules/todos.'
              },
              kind: {
                type: 'string',
                enum: ['todo', 'cron'],
                description: 'For op="add": "todo" for one-shot date/time reminder, "cron" for recurring automation.'
              },
              title: {
                type: 'string',
                description: 'For op="add": concise self-contained title of the reminder/todo/task.'
              },
              dueIso: {
                type: 'string',
                description: 'For op="add" (kind="todo"): exact local ISO timestamp YYYY-MM-DDTHH:MM:SS computed from current local time.'
              },
              recurrence: {
                type: 'string',
                enum: ['', 'daily', 'weekdays', 'weekly', 'interval'],
                description: 'For op="add" (kind="cron"): recurrence pattern.'
              },
              timeOfDay: {
                type: 'string',
                description: 'For op="add" (kind="cron"): HH:MM 24-hour time (default "09:30").'
              },
              intervalMin: {
                type: 'number',
                description: 'For op="add" (recurrence="interval"): interval in minutes.'
              },
              service: {
                type: 'string',
                enum: ['reminder', 'stock', 'weather', 'fx', 'crypto'],
                description: 'For op="add": automation service type (default "reminder").'
              },
              keyword: {
                type: 'string',
                description: 'For op="complete" or op="delete": concise core search term matching the target todo title.'
              },
              index: {
                type: 'number',
                description: 'For op="complete" or op="delete": 1-based item index if the user referred to a numbered item.'
              },
              all: {
                type: 'boolean',
                description: 'For op="complete": true if the user wants to mark ALL active todos complete.'
              }
            },
            required: ['op']
          }
        };
      },
      execute: async function (args, ctx) {
        if (typeof ScheduleStore === 'undefined') {
          return { ok: false, mutated: false, text: isEnLang() ? 'Schedule store unavailable.' : '日程存储暂不可用。' };
        }
        const a = args && typeof args === 'object' ? args : {};
        const op = safeStr(a.op).toLowerCase();
        const userText = (ctx && ctx.userText) || '';

        if (op === 'query') {
          const allScheds = ScheduleStore.getAll ? ScheduleStore.getAll() : [];
          const activeScheds = allScheds.filter(function (s) { return s.status !== 'done' && !s.done; });
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatScheduleBubbleMd)
            ? IntentRouter.formatScheduleBubbleMd(activeScheds)
            : (activeScheds.length ? ('Active schedules: ' + activeScheds.length) : 'No active schedules.');
          const spoken = activeScheds.length
            ? (isEnLang() ? ('You have ' + activeScheds.length + ' active schedule items.') : ('你当前有 ' + activeScheds.length + ' 项待办提醒。'))
            : (isEnLang() ? 'You have no upcoming schedules or reminders.' : '当前没有待办或提醒。');
          return { ok: true, mutated: false, text: md, spoken: spoken };
        }

        if (op === 'add') {
          let dueAt = 0;
          if (a.dueIso) {
            const ts = Date.parse(String(a.dueIso));
            if (!isNaN(ts)) dueAt = ts;
          }
          const isCron = a.kind === 'cron' || !!(a.recurrence && String(a.recurrence).trim() !== '');
          const title = safeStr(a.title || userText, 60) || (isEnLang() ? 'Reminder' : '新日程');
          const savedSched = ScheduleStore.add({
            kind: isCron ? 'cron' : 'todo',
            title: title,
            dueAt: isCron ? 0 : dueAt,
            recurrence: isCron ? safeStr(a.recurrence || 'daily') : '',
            timeOfDay: safeStr(a.timeOfDay || '09:30'),
            intervalMin: Number(a.intervalMin || 0),
            service: safeStr(a.service || 'reminder'),
            payload: {}
          });
          const timeLabel = (typeof IntentRouter !== 'undefined' && IntentRouter.formatScheduleTime)
            ? IntentRouter.formatScheduleTime(savedSched)
            : '';
          const ack = (typeof t === 'function')
            ? t('schedSavedAck', { title: savedSched.title, time: timeLabel ? (' (' + timeLabel + ')') : '' })
            : ('Scheduled **' + savedSched.title + '**' + (timeLabel ? (' (' + timeLabel + ')') : '') + '.');
          if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
          return {
            ok: true,
            mutated: true,
            text: ack,
            spoken: ack.replace(/\*\*/g, ''),
            islandCategory: 'schedule',
            islandTitle: savedSched.title
          };
        }

        if (op === 'complete') {
          let completedItems = [];
          const idx = Number(a.index || 0);
          const kw = safeStr(a.keyword || a.title);
          const queryDesc = kw || (idx > 0 ? ('#' + idx) : '');
          if (a.all && ScheduleStore.completeAll) {
            completedItems = ScheduleStore.completeAll();
          } else if (idx > 0 && ScheduleStore.completeByIndex) {
            const doneOne = ScheduleStore.completeByIndex(idx);
            if (doneOne) completedItems = [doneOne];
          } else if (kw && ScheduleStore.completeByKeyword) {
            completedItems = ScheduleStore.completeByKeyword(kw);
          }
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatScheduleCompleteBubbleMd)
            ? IntentRouter.formatScheduleCompleteBubbleMd(completedItems, queryDesc)
            : (completedItems.length ? ('已完成 ' + completedItems.length + ' 项待办。') : '未找到匹配的待办事项。');
          if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
          return {
            ok: true,
            mutated: completedItems.length > 0,
            text: md,
            spoken: completedItems.length
              ? (isEnLang() ? ('Marked ' + completedItems.length + ' todo complete.') : ('已完成 ' + completedItems.length + ' 项待办。'))
              : (isEnLang() ? 'No matching todo found.' : '未找到匹配的待办事项。'),
            islandCategory: 'schedule',
            islandTitle: (typeof t === 'function' ? t('taskTitleCompleteTodo') : 'Complete Todo')
          };
        }

        if (op === 'delete') {
          let deletedScheds = [];
          const idx = Number(a.index || 0);
          const kw = safeStr(a.keyword || a.title);
          const queryDesc = kw || (idx > 0 ? ('#' + idx) : '');
          if (idx > 0 && ScheduleStore.removeByIndex) {
            const delOne = ScheduleStore.removeByIndex(idx);
            if (delOne) deletedScheds = [delOne];
          } else if (kw && ScheduleStore.removeByKeyword) {
            deletedScheds = ScheduleStore.removeByKeyword(kw);
          }
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatScheduleDeleteBubbleMd)
            ? IntentRouter.formatScheduleDeleteBubbleMd(deletedScheds, queryDesc)
            : (deletedScheds.length ? ('已删除 ' + deletedScheds.length + ' 项待办。') : '未找到匹配的待办事项。');
          if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
          return {
            ok: true,
            mutated: deletedScheds.length > 0,
            text: md,
            spoken: deletedScheds.length
              ? (isEnLang() ? ('Removed ' + deletedScheds.length + ' schedule item.') : ('已删除 ' + deletedScheds.length + ' 项待办。'))
              : (isEnLang() ? 'No matching schedule item found.' : '未找到匹配的待办事项。'),
            islandCategory: 'schedule',
            islandTitle: (typeof t === 'function' ? t('taskTitleDeleteTodo') : 'Delete Todo')
          };
        }

        return { ok: false, mutated: false, text: '' };
      }
    },

    {
      name: 'manage_memo',
      mode: 'direct',
      islandRecord: 'write_only',
      category: 'memo',
      getSpec: function () {
        return {
          name: 'manage_memo',
          description: 'Manage the user\'s private local memos/notes (facts without reminder time such as WiFi passwords, parking spots, snippets, quick ideas). Use op="add" to save a memo, op="query" to search/list memos, op="delete" to remove specific memo(s) by keyword or 1-based index, and op="clear" to delete all memos.',
          parameters: {
            type: 'object',
            properties: {
              op: {
                type: 'string',
                enum: ['add', 'query', 'delete', 'clear'],
                description: 'Operation to perform on local memos.'
              },
              content: {
                type: 'string',
                description: 'For op="add": full self-contained memo text to store.'
              },
              tag: {
                type: 'string',
                description: 'For op="add": concise 1-word category tag (optional).'
              },
              keyword: {
                type: 'string',
                description: 'For op="query" or op="delete": concise search term (empty string lists all memos for query).'
              },
              index: {
                type: 'number',
                description: 'For op="delete": 1-based memo index if user referred to a numbered item.'
              }
            },
            required: ['op']
          }
        };
      },
      execute: async function (args, ctx) {
        if (typeof MemoStore === 'undefined') {
          return { ok: false, mutated: false, text: isEnLang() ? 'Memo store unavailable.' : '备忘录存储暂不可用。' };
        }
        const a = args && typeof args === 'object' ? args : {};
        const op = safeStr(a.op).toLowerCase();
        const userText = (ctx && ctx.userText) || '';

        if (op === 'add') {
          const content = safeStr(a.content || userText);
          const tag = safeStr(a.tag) || (isEnLang() ? 'Memo' : '备忘');
          const savedMemo = MemoStore.add(content, tag);
          const ack = (typeof t === 'function')
            ? t('memoSavedAck', {
                content: savedMemo ? savedMemo.content : content,
                tag: (savedMemo && savedMemo.tag) ? (' `#' + savedMemo.tag + '`') : ''
              })
            : ('Saved memo: ' + content);
          return {
            ok: true,
            mutated: true,
            text: ack,
            spoken: ack.replace(/[`*]/g, ''),
            islandCategory: 'memo',
            islandTitle: (savedMemo ? savedMemo.content : content).slice(0, 28)
          };
        }

        if (op === 'query') {
          const kw = safeStr(a.keyword);
          const matched = MemoStore.search ? MemoStore.search(kw) : MemoStore.getAll();
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatMemoBubbleMd)
            ? IntentRouter.formatMemoBubbleMd(matched, kw)
            : (matched.length ? ('Found ' + matched.length + ' memo(s).') : 'No memos found.');
          const spoken = matched.length
            ? (isEnLang() ? ('Found ' + matched.length + ' matching memo items.') : ('找到 ' + matched.length + ' 条备忘记录。'))
            : (isEnLang() ? 'No matching memos found.' : '没有找到相关备忘录。');
          return { ok: true, mutated: false, text: md, spoken: spoken };
        }

        if (op === 'delete') {
          let deleted = [];
          const idx = Number(a.index || 0);
          const kw = safeStr(a.keyword || a.content);
          const queryDesc = kw || (idx > 0 ? ('#' + idx) : '');
          if (idx > 0 && MemoStore.removeByIndex) {
            const one = MemoStore.removeByIndex(idx);
            if (one) deleted = [one];
          } else if (kw && MemoStore.removeByKeyword) {
            deleted = MemoStore.removeByKeyword(kw);
          }
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatMemoDeleteBubbleMd)
            ? IntentRouter.formatMemoDeleteBubbleMd(deleted, queryDesc)
            : (deleted.length ? ('已删除 ' + deleted.length + ' 条备忘录。') : '未找到匹配的备忘录。');
          return {
            ok: true,
            mutated: deleted.length > 0,
            text: md,
            spoken: deleted.length
              ? (isEnLang() ? ('Deleted ' + deleted.length + ' memo.') : ('已删除 ' + deleted.length + ' 条备忘录。'))
              : (isEnLang() ? 'No matching memo found.' : '未找到匹配的备忘录。'),
            islandCategory: 'memo',
            islandTitle: (typeof t === 'function' ? t('taskTitleDeleteMemo') : 'Delete Memo')
          };
        }

        if (op === 'clear') {
          const count = MemoStore.clear ? MemoStore.clear() : 0;
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatMemoClearBubbleMd)
            ? IntentRouter.formatMemoClearBubbleMd(count)
            : ('已清空 ' + count + ' 条备忘录。');
          return {
            ok: true,
            mutated: count > 0,
            text: md,
            spoken: isEnLang() ? ('Cleared ' + count + ' memos.') : ('已清空 ' + count + ' 条备忘录。'),
            islandCategory: 'memo',
            islandTitle: (typeof t === 'function' ? t('taskTitleClearMemos') : 'Clear Memos')
          };
        }

        return { ok: false, mutated: false, text: '' };
      }
    },

    {
      name: 'save_bookmark',
      mode: 'direct',
      islandRecord: 'write_only',
      category: 'bookmark',
      isEnabled: function (ctx) {
        return !!(ctx && ctx.isSilentText) || /https?:\/\/|www\./i.test((ctx && ctx.userText) || '');
      },
      getSpec: function () {
        return {
          name: 'save_bookmark',
          description: 'Save one or more web URLs into the user\'s local Bookmarks collection (text chat mode). Automatically fetches page title and organizes a concise tag if not provided.',
          parameters: {
            type: 'object',
            properties: {
              urls: {
                type: 'array',
                items: { type: 'string' },
                description: 'One or more http(s) URLs to bookmark.'
              },
              title: {
                type: 'string',
                description: 'Optional custom title for the bookmark (when saving a single URL).'
              },
              tag: {
                type: 'string',
                description: 'Optional concise 1-level category tag.'
              },
              note: {
                type: 'string',
                description: 'Optional short note or description.'
              }
            },
            required: ['urls']
          }
        };
      },
      execute: async function (args, ctx) {
        if (typeof BookmarkStore === 'undefined') {
          return { ok: false, mutated: false, text: isEnLang() ? 'Bookmark store unavailable.' : '书签存储暂不可用。' };
        }
        const a = args && typeof args === 'object' ? args : {};
        const rawUrls = Array.isArray(a.urls) ? a.urls : (a.url ? [a.url] : []);
        const userText = (ctx && ctx.userText) || '';
        const urls = rawUrls.map(function (u) {
          return BookmarkStore.normalizeUrl ? BookmarkStore.normalizeUrl(u) : safeStr(u);
        }).filter(Boolean);

        if (urls.length > 1 && typeof IntentRouter !== 'undefined' && IntentRouter.handleBookmarkCommand) {
          const addedBms = await IntentRouter.handleBookmarkCommand(urls.join(' ') + (a.tag ? (' #' + a.tag) : ''));
          if (addedBms && addedBms.length) {
            const ack = (isEnLang() ? ('Saved **' + addedBms.length + '** bookmark(s):\n') : ('已收藏 **' + addedBms.length + '** 条书签：\n')) +
              addedBms.map(function (b) { return '- [' + b.title + '](' + b.url + ') `#' + b.tag + '`'; }).join('\n');
            return {
              ok: true,
              mutated: true,
              text: ack,
              spoken: isEnLang() ? ('Saved ' + addedBms.length + ' bookmarks.') : ('已保存 ' + addedBms.length + ' 条书签。'),
              islandCategory: 'bookmark',
              islandTitle: 'Bookmark (' + addedBms.length + ')'
            };
          }
        }

        const added = [];
        for (let i = 0; i < urls.length; i++) {
          const u = urls[i];
          let title = (urls.length === 1 && a.title) ? safeStr(a.title, 80) : '';
          let tag = safeStr(a.tag);
          const note = safeStr(a.note, 200);
          if (!title) {
            try { title = new URL(u).hostname.replace(/^www\./, ''); } catch (_) { title = u; }
          }
          if (!tag || /自动整理|自动生成|自动分类|auto/i.test(tag)) {
            if (typeof BookmarkStore.inferTagFromText === 'function') {
              try {
                tag = await BookmarkStore.inferTagFromText({ url: u, title: title, note: note, rawText: userText });
              } catch (_) {}
            }
            if (!tag && typeof IntentRouter !== 'undefined' && IntentRouter.inferBookmarkTag) {
              tag = IntentRouter.inferBookmarkTag(u, title, note);
            }
          }
          const saved = (typeof BookmarkStore.addFromChat === 'function')
            ? BookmarkStore.addFromChat({ url: u, title: title, tag: tag || 'web', note: note })
            : (BookmarkStore.add ? BookmarkStore.add({ url: u, title: title, tag: tag || 'web', note: note }) : null);
          if (saved) added.push(saved);
        }

        if (!added.length) {
          return { ok: false, mutated: false, text: isEnLang() ? 'No valid URL found to bookmark.' : '未识别到有效的书签网址。' };
        }
        if (typeof UI !== 'undefined' && UI.renderBookmarksTab) UI.renderBookmarksTab();
        const md = (isEnLang() ? ('Saved **' + added.length + '** bookmark(s):\n') : ('已收藏 **' + added.length + '** 条书签：\n')) +
          added.map(function (b) { return '- [' + b.title + '](' + b.url + ') `#' + b.tag + '`'; }).join('\n');
        return {
          ok: true,
          mutated: true,
          text: md,
          spoken: isEnLang() ? ('Saved ' + added.length + ' bookmark.') : ('已保存 ' + added.length + ' 条书签。'),
          islandCategory: 'bookmark',
          islandTitle: added.length === 1 ? added[0].title : ('Bookmark (' + added.length + ')')
        };
      }
    },

    {
      name: 'web_search',
      mode: 'loopback',
      islandRecord: 'log_only',
      category: 'search',
      isEnabled: function () {
        return isWebSearchEnabled();
      },
      getSpec: function () {
        return {
          name: 'web_search',
          description: 'Run a fast, free public web search (zero API key) for quick factual lookups, recent events, latest software versions, or concise answers that do not require a multi-page background research report. For deep multi-source research, competitor reports, or long structured analyses, use dispatch_task instead.',
          parameters: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'Concise, focused web search query.'
              },
              limit: {
                type: 'number',
                description: 'Number of results to fetch (1-8, default 6).'
              }
            },
            required: ['query']
          }
        };
      },
      execute: async function (args) {
        const a = args && typeof args === 'object' ? args : {};
        const q = safeStr(a.query || a.q);
        if (!q) return { ok: false, mutated: false, resultForModel: 'Missing search query.' };
        if (typeof RealtimeDataService === 'undefined' || !RealtimeDataService.executeQuery) {
          return { ok: false, mutated: false, resultForModel: 'Web search service unavailable.' };
        }
        const res = await RealtimeDataService.executeQuery({ service: 'web_search', query: q, limit: Number(a.limit) || 6 });
        return {
          ok: !!res.ok,
          mutated: false,
          resultForModel: res.ok ? res.contextLine : ('Web search returned no direct results: ' + (res.spokenFallback || 'empty') + '. Answer helpfully from verified knowledge and clearly note what could not be checked live.'),
          spokenFallback: res.spokenFallback || '',
          logTitle: 'Web Search: ' + q.slice(0, 28),
          logDetail: res.ok ? 'Fetched search results' : 'No live results'
        };
      }
    },

    {
      name: 'query_realtime',
      mode: 'loopback',
      islandRecord: 'log_only',
      category: 'realtime',
      isEnabled: function () {
        return getEnabledRealtimeServices().length > 0;
      },
      getSpec: function () {
        const enabled = getEnabledRealtimeServices();
        return {
          name: 'query_realtime',
          description: 'Fetch live real-time structured data for immediate broadcast/reply. Enabled services: ' + enabled.join(', ') + '. Do NOT use dispatch_task for simple weather, FX rate, crypto price, or stock quote lookups.',
          parameters: {
            type: 'object',
            properties: {
              service: {
                type: 'string',
                enum: enabled,
                description: 'Which live data service to call.'
              },
              city: {
                type: 'string',
                description: 'For service="weather": city name (e.g. "Shanghai", "Berlin").'
              },
              days: {
                type: 'number',
                description: 'For service="weather": forecast days (1-7, default 1).'
              },
              from: {
                type: 'string',
                description: 'For service="fx": source currency code (e.g. "USD").'
              },
              to: {
                type: 'string',
                description: 'For service="fx": target currency code (e.g. "CNY").'
              },
              amount: {
                type: 'number',
                description: 'For service="fx": amount to convert (default 1).'
              },
              coin: {
                type: 'string',
                description: 'For service="crypto": coin name or symbol (e.g. "bitcoin", "ETH").'
              },
              vs: {
                type: 'string',
                description: 'For service="crypto": quote currency (default "usd").'
              },
              symbols: {
                type: 'array',
                items: { type: 'string' },
                description: 'For service="stock": stock ticker symbols (e.g. ["AAPL", "NVDA"]).'
              }
            },
            required: ['service']
          }
        };
      },
      execute: async function (args) {
        const a = args && typeof args === 'object' ? args : {};
        if (typeof RealtimeDataService === 'undefined' || !RealtimeDataService.executeQuery) {
          return { ok: false, mutated: false, resultForModel: 'RealtimeDataService unavailable.' };
        }
        const res = await RealtimeDataService.executeQuery(a);
        const srv = safeStr(a.service || 'realtime');
        return {
          ok: !!res.ok,
          mutated: false,
          resultForModel: res.ok ? res.contextLine : ('Live lookup failed: ' + (res.spokenFallback || 'error')),
          spokenFallback: res.spokenFallback || '',
          logTitle: 'Query (' + srv + ')',
          logDetail: res.ok ? 'Live data fetched' : 'Lookup failed'
        };
      }
    },

    {
      name: 'dispatch_task',
      mode: 'async',
      islandRecord: 'async',
      category: 'task',
      getSpec: function () {
        const canImg = supportsImageGeneration();
        const imgNote = canImg
          ? ' Image generation IS supported on the active provider: when the user asks to generate/draw/create an image (or supplies image details after a clarification), ALWAYS call dispatch_task with category="image" and query="Generate image: <detailed prompt>".'
          : ' Image generation is NOT supported on the current provider (only OpenAI GPT and Gemini support it): if asked to generate/draw an image, do NOT call dispatch_task—politely explain to switch to GPT or Gemini in Workspace -> Model & Keys.';
        return {
          name: 'dispatch_task',
          description: 'Dispatch a multi-step, long-running, or heavy background task to TaskBrain (such as competitor research, deep industry analysis, multi-source news digest, webpage reading, or structured report writing). Use action="new" for a new task, or action="append" if a background task is currently running and the user is adding a supplement to it. Combine prior conversation context into a self-contained "query".' + imgNote,
          parameters: {
            type: 'object',
            properties: {
              action: {
                type: 'string',
                enum: ['new', 'append'],
                description: '"new" to queue a new background task; "append" to add a supplemental requirement to the currently running task.'
              },
              category: {
                type: 'string',
                enum: ['research', 'news', 'analysis', 'writing', 'image', 'general'],
                description: 'Task category.'
              },
              title: {
                type: 'string',
                description: 'Concise task title (<= 24 chars).'
              },
              query: {
                type: 'string',
                description: 'Complete, self-contained task instruction resolving any pronouns or context from previous turns.'
              },
              note: {
                type: 'string',
                description: 'For action="append": brief supplemental requirement.'
              }
            },
            required: ['action', 'query']
          }
        };
      },
      execute: async function (args, ctx) {
        if (typeof TaskBrain === 'undefined' || !TaskBrain.enqueueOrAppend) {
          return { ok: false, mutated: false, text: isEnLang() ? 'Background task engine unavailable.' : '后台任务引擎暂不可用。' };
        }
        const a = args && typeof args === 'object' ? args : {};
        const userText = (ctx && ctx.userText) || '';
        const action = safeStr(a.action || 'new').toLowerCase() === 'append' ? 'append' : 'new';
        const title = safeStr(a.title || a.query || userText, 32) || (typeof t === 'function' ? t('taskDefaultTitle') : 'Task');
        const query = safeStr(a.query || userText) || userText;
        const category = safeStr(a.category || 'general');

        TaskBrain.enqueueOrAppend({
          action: action,
          category: category,
          title: title,
          query: query,
          note: safeStr(a.note)
        });

        const ack = action === 'append'
          ? (isEnLang() ? 'Appended your note to the running background task.' : '已将补充要求追加到当前后台任务中。')
          : (isEnLang()
              ? ('Started **' + title + '** in the background. You can track progress in the top Activity Island.')
              : ('已在后台启动任务 **' + title + '**，可在顶部灵动岛查看进度。'));

        return {
          ok: true,
          mutated: true,
          text: ack,
          spoken: ack.replace(/\*\*/g, '')
        };
      }
    },

    {
      name: 'control_session',
      mode: 'direct',
      islandRecord: 'none',
      category: 'session',
      getSpec: function () {
        return {
          name: 'control_session',
          description: 'Control conversation session state or update the user\'s preferred nickname. Call ONLY when explicitly requested by the user: set_nickname (user asks to change how Ayn addresses them), hold_result (postpone reading a task result), resume_result (read a held task result now), or end_session (user clearly wants to stop/end the entire conversation).',
          parameters: {
            type: 'object',
            properties: {
              action: {
                type: 'string',
                enum: ['set_nickname', 'hold_result', 'resume_result', 'end_session'],
                description: 'Session control action.'
              },
              nickname: {
                type: 'string',
                description: 'For action="set_nickname": the new preferred nickname.'
              }
            },
            required: ['action']
          }
        };
      },
      execute: async function (args) {
        const a = args && typeof args === 'object' ? args : {};
        const action = safeStr(a.action).toLowerCase();
        const flags = {};
        if (action === 'set_nickname') {
          const nick = safeStr(a.nickname, 40);
          if (nick && typeof UserProfile !== 'undefined' && UserProfile.applyExtraction) {
            UserProfile.applyExtraction({ identity: { nickname: nick } }, true);
            if (typeof UI !== 'undefined' && UI.renderProfileIfOpen) UI.renderProfileIfOpen();
          }
          flags.nicknameUpdated = nick;
          return {
            ok: true,
            mutated: false,
            silentDirect: true,
            flags: flags,
            text: nick ? (isEnLang() ? ('Got it, I\'ll call you **' + nick + '**.') : ('好的，以后就叫你 **' + nick + '**。')) : ''
          };
        }
        if (action === 'hold_result') {
          flags.holdResult = true;
          return { ok: true, mutated: false, silentDirect: true, flags: flags, text: '' };
        }
        if (action === 'resume_result') {
          flags.resumeResult = true;
          return { ok: true, mutated: false, silentDirect: true, flags: flags, text: '' };
        }
        if (action === 'end_session') {
          flags.endSession = true;
          return { ok: true, mutated: false, silentDirect: true, flags: flags, text: '' };
        }
        return { ok: false, mutated: false, silentDirect: true, flags: flags, text: '' };
      }
    }
  ];

  if (typeof AyuniBlockTools !== 'undefined' && AyuniBlockTools.registerInto) {
    // Primary UI channel is ```ayn-ui fence; registerInto returns [] when gated.
    AyuniBlockTools.registerInto(TOOLS);
  }

  const TOOL_MAP = {};
  TOOLS.forEach(function (tool) { TOOL_MAP[tool.name] = tool; });

  const ToolProtocol = {
    getTool: function (name) {
      return TOOL_MAP[String(name || '').trim()] || null;
    },

    getActiveTools: function (ctx) {
      const out = [];
      for (let i = 0; i < TOOLS.length; i++) {
        const tool = TOOLS[i];
        if (typeof tool.isEnabled === 'function' && !tool.isEnabled(ctx || {})) continue;
        out.push(tool.getSpec(ctx || {}));
      }
      return out;
    },

    executeToolCall: async function (call, ctx) {
      const name = String((call && call.name) || '').trim();
      const tool = this.getTool(name);
      if (!tool) {
        return {
          id: (call && call.id) || ('call_' + Date.now()),
          name: name,
          mode: 'loopback',
          ok: false,
          mutated: false,
          resultForModel: 'Unknown tool: ' + name
        };
      }
      let res;
      try {
        res = await tool.execute((call && call.args) || {}, ctx || {});
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        if (typeof Logger !== 'undefined' && Logger.warn) {
          Logger.warn('protocol', 'Tool execution failed', { tool: name, error: msg });
        }
        res = {
          ok: false,
          mutated: false,
          text: isEnLang() ? ('Tool error: ' + msg) : ('工具执行异常：' + msg),
          resultForModel: 'Tool error: ' + msg
        };
      }

      try {
        if (typeof TaskBrain !== 'undefined') {
          if (tool.islandRecord === 'write_only' && res && res.mutated && TaskBrain.recordDirectTask) {
            TaskBrain.recordDirectTask({
              category: res.islandCategory || tool.category || 'general',
              title: res.islandTitle || name,
              query: (ctx && ctx.userText) || '',
              result: res.text || ''
            });
          } else if (tool.islandRecord === 'log_only' && TaskBrain.appendLog) {
            TaskBrain.appendLog(
              res && res.ok ? 'info' : 'warn',
              (res && res.logTitle) || name,
              tool.category || 'realtime',
              (res && res.logDetail) || (res && res.ok ? 'Completed' : 'Failed')
            );
            if (TaskBrain.persist) TaskBrain.persist();
          }
        }
      } catch (_) {}

      return Object.assign({
        id: call && call.id ? call.id : ('call_' + Date.now()),
        name: name,
        mode: tool.mode,
        islandRecord: tool.islandRecord
      }, res || {});
    }
  };

  globalScope.ToolProtocol = ToolProtocol;
})(typeof window !== 'undefined' ? window : globalThis);
