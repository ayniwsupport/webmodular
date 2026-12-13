'use strict';

/* ============================================================================
 * IntentRouter (v13) — LLM-Driven Intent & Extraction (Zero Brittle Regex)
 * - Uses fast-tier LLM to classify & extract:
 *     schedule_add | schedule_query | schedule_complete | schedule_delete |
 *     memo_add | memo_query | memo_delete | memo_clear | bookmark_add | task | chat
 * - Privacy-first: Never sends stored memos or todos to the router LLM.
 * - All UI outputs are formatted as pure Markdown chat bubbles (no popups, no cards).
 * ============================================================================ */
(function initIntentRouter(globalScope) {
  const URL_RE = /https?:\/\/[^\s"'<>，。；、）\]]+/gi;
  const BOOKMARK_INTENT_RE = /(?:加入|添加到|存为|保存|记到|收藏).{0,6}书签|书签|(?:add|save|store|bookmark)\b/i;
  const NEWS_OR_SEARCH_RE = /(?:查一下|搜一下|搜索|查询|检索|汇总|调研|研究|深度分析|最新新闻|头条|股价|天气|汇率|行情)|(?:search|look\s*up|research|news|headlines|weather|stock\s*price|briefing)/i;

  function irLocale() {
    try {
      if (typeof getLangConfig === 'function') {
        const cfg = getLangConfig();
        if (cfg && cfg.locale) return cfg.locale;
      }
    } catch (_) {}
    return 'zh-CN';
  }

  function inferBookmarkTag(urlStr, titleStr, snippetStr) {
    const blob = (String(urlStr || '') + ' ' + String(titleStr || '') + ' ' + String(snippetStr || '')).toLowerCase();
    if (/github|gitlab|stackoverflow|npm|pypi|docs\.|developer|api|sdk|rust|python|javascript|typescript|linux/.test(blob)) return 'Dev';
    if (/openai|anthropic|deepseek|huggingface|arxiv|llm|agent|ai|model|machine learning/.test(blob)) return 'AI';
    if (/figma|dribbble|behance|awwwards|ui|ux|design/.test(blob)) return 'Design';
    if (/bloomberg|reuters|wsj|ft\.com|finance|market|stock|crypto/.test(blob)) return 'Finance';
    if (/youtube|bilibili|vimeo|podcast|spotify|netflix/.test(blob)) return 'Media';
    if (/news|bbc|cnn|nytimes|techcrunch|theverge|36kr|sspai|hacker/.test(blob)) return 'News';
    return 'General';
  }

  function classifyCategory(text) {
    const s = String(text || '');
    if (/(?:新闻|头条|股价|天气|汇率|行情|news|weather|stock|price|search|查一下|搜一下)/i.test(s)) return 'query';
    if (/(?:研究|调研|报告|深度|对比|分析|research|analyze|report|compare)/i.test(s)) return 'research';
    if (/(?:日程|行程|待办|提醒|schedule|todo|reminder|calendar)/i.test(s)) return 'schedule';
    if (/(?:备忘|memo|note)/i.test(s)) return 'memo';
    if (/(?:书签|bookmark)/i.test(s)) return 'bookmark';
    return 'general';
  }

  function formatScheduleTime(it) {
    const locale = irLocale();
    if (it.kind === 'cron') {
      if (it.recurrence === 'interval' && it.intervalMin) {
        return t('irEveryMin', { n: it.intervalMin });
      }
      if (it.recurrence === 'weekdays') return t('irWeekdays', { time: it.timeOfDay || '' }).trim();
      if (it.recurrence === 'weekly') return t('irWeekly', { time: it.timeOfDay || '' }).trim();
      return t('irDaily', { time: it.timeOfDay || '' }).trim();
    }
    if (it.dueAt && Number(it.dueAt) > 0) {
      return new Date(it.dueAt).toLocaleString(locale, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    }
    return t('irAnytime');
  }

  function formatScheduleBubbleMd(items) {
    if (!items || !items.length) {
      return t('irSchedEmpty');
    }
    const header = t('irSchedHeader', { n: items.length });
    const lines = items.slice(0, 12).map(function (it, idx) {
      const tag = it.kind === 'cron' ? t('irTagRecurring') : t('irTagTodo');
      return (idx + 1) + '. **' + (it.title || t('irUntitled')) + '** — `' + tag + '` ' + formatScheduleTime(it);
    });
    return header + '\n\n' + lines.join('\n');
  }

  function formatScheduleCompleteBubbleMd(completedItems, queryDesc) {
    if (!completedItems || !completedItems.length) {
      return t('irSchedCompleteNone', { q: queryDesc || '...' });
    }
    if (completedItems.length === 1) {
      return t('irSchedCompleteOne', { title: completedItems[0].title });
    }
    const header = t('irSchedCompleteMany', { n: completedItems.length });
    const lines = completedItems.map(function (it, idx) {
      return (idx + 1) + '. ~~' + (it.title || t('irUntitled')) + '~~';
    });
    return header + '\n\n' + lines.join('\n');
  }

  function formatScheduleDeleteBubbleMd(deletedItems, queryDesc) {
    if (!deletedItems || !deletedItems.length) {
      return t('irSchedDeleteNone', { q: queryDesc || '...' });
    }
    if (deletedItems.length === 1) {
      return t('irSchedDeleteOne', { title: deletedItems[0].title });
    }
    const header = t('irSchedDeleteMany', { n: deletedItems.length });
    const lines = deletedItems.map(function (it, idx) {
      return (idx + 1) + '. ' + (it.title || t('irUntitled'));
    });
    return header + '\n\n' + lines.join('\n');
  }

  function formatMemoBubbleMd(items, keyword) {
    if (!items || !items.length) {
      if (keyword) {
        return t('irMemoEmptyKw', { kw: keyword });
      }
      return t('irMemoEmpty');
    }
    const locale = irLocale();
    const header = keyword
      ? t('irMemoHeaderKw', { kw: keyword, n: items.length })
      : t('irMemoHeaderAll', { n: items.length });
    const lines = items.slice(0, 15).map(function (m, idx) {
      const dt = m.createdAt ? new Date(m.createdAt).toLocaleString(locale, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      return (idx + 1) + '. ' + m.content + (m.tag ? (' `#' + m.tag + '`') : '') + (dt ? (' · _' + dt + '_') : '');
    });
    return header + '\n\n' + lines.join('\n');
  }

  function formatMemoDeleteBubbleMd(deletedItems, queryDesc) {
    if (!deletedItems || !deletedItems.length) {
      return t('irMemoDeleteNone', { q: queryDesc || '...' });
    }
    if (deletedItems.length === 1) {
      return t('irMemoDeleteOne', { content: deletedItems[0].content });
    }
    const header = t('irMemoDeleteMany', { n: deletedItems.length });
    const lines = deletedItems.map(function (m, idx) {
      return (idx + 1) + '. ~~' + m.content + '~~';
    });
    return header + '\n\n' + lines.join('\n');
  }

  function formatMemoClearBubbleMd(clearedCount) {
    if (!clearedCount) {
      return t('irMemoClearEmpty');
    }
    return t('irMemoClearDone', { n: clearedCount });
  }

  async function handleBookmarkCommand(rawText) {
    if (typeof BookmarkStore === 'undefined') return null;
    const urls = String(rawText || '').match(URL_RE) || [];
    if (!urls.length) return null;

    const tagMatch = String(rawText || '').match(/(?:#|tag[:：\s]+|标签[:：\s]+)([^\s#，。；、]+)/i);
    const explicitTag = tagMatch ? tagMatch[1].trim() : '';
    const addedItems = [];

    for (let i = 0; i < urls.length; i++) {
      const u = urls[i];
      let host = u;
      try { host = new URL(u).hostname.replace(/^www\./, ''); } catch (_) {}
      let title = host;
      let snippet = '';
      let tag = explicitTag;

      try {
        const ctrl = new AbortController();
        const timer = setTimeout(function () { ctrl.abort(); }, 3000);
        const resp = await fetch(u, { signal: ctrl.signal });
        clearTimeout(timer);
        if (resp && resp.ok) {
          const html = await resp.text();
          const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          if (tm && tm[1]) title = tm[1].replace(/\s+/g, ' ').trim().slice(0, 80) || host;
          const dm = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
            || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
          if (dm && dm[1]) snippet = dm[1].replace(/\s+/g, ' ').trim().slice(0, 140);
        }
      } catch (_) {}

      if (!tag) tag = inferBookmarkTag(u, title, snippet);
      const saved = (typeof BookmarkStore.addFromChat === 'function')
        ? BookmarkStore.addFromChat({ title: title, url: u, tag: tag, note: snippet })
        : (typeof BookmarkStore.add === 'function' ? BookmarkStore.add({ title: title, url: u, tag: tag, note: snippet }) : null);
      addedItems.push(saved || { title: title, url: u, tag: tag });
    }

    if (typeof UI !== 'undefined' && UI.renderBookmarksTab) UI.renderBookmarksTab();
    if (typeof TaskBrain !== 'undefined' && TaskBrain.recordDirectTask) {
      TaskBrain.recordDirectTask({
        category: 'bookmark',
        title: 'Bookmark (' + addedItems.length + ')',
        query: rawText,
        result: addedItems.map(function (b) { return '- [' + b.title + '](' + b.url + ') `#' + b.tag + '`'; }).join('\n')
      });
    }
    return addedItems;
  }

  function parseJsonLoose(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    try { return JSON.parse(s); } catch (_) {}
    const m = s.match(/\{[\s\S]*\}/);
    if (m) {
      try { return JSON.parse(m[0]); } catch (_) {}
    }
    return null;
  }

  const IntentRouter = {
    // Fast synchronous fallback (only used if offline or no API key)
    classify: function (userText) {
      const text = String(userText || '').trim();
      if (!text) return { intent: 'chat' };
      if (BOOKMARK_INTENT_RE.test(text) && URL_RE.test(text)) {
        URL_RE.lastIndex = 0;
        return { intent: 'bookmark_add', category: 'bookmark', title: 'Add Bookmarks' };
      }
      URL_RE.lastIndex = 0;
      if (NEWS_OR_SEARCH_RE.test(text)) {
        return { intent: 'task', category: classifyCategory(text), title: text.replace(/\s+/g, ' ').slice(0, 28) };
      }
      return { intent: 'chat' };
    },

    // Primary LLM-driven intent classifier & structured extractor
    classifyWithLLM: async function (userText) {
      const text = String(userText || '').trim();
      if (!text) return { intent: 'chat' };

      // Fast-path explicit URL bookmark
      if (BOOKMARK_INTENT_RE.test(text) && URL_RE.test(text)) {
        URL_RE.lastIndex = 0;
        return { intent: 'bookmark_add', category: 'bookmark', title: 'Add Bookmarks' };
      }
      URL_RE.lastIndex = 0;

      // If no API key configured, fall back safely
      if (typeof Store === 'undefined' || !Store.hasActiveApiKey || !Store.hasActiveApiKey() || typeof LLM === 'undefined' || !LLM.call) {
        return this.classify(text);
      }

      const now = new Date();
      const pad = function (n) { return String(n).padStart(2, '0'); };
      const localIso = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
      const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

      const systemPrompt = [
        'You are the intent router for Ayn. Current local time: ' + localIso + ' (' + weekdays[now.getDay()] + ').',
        'Classify the user message into EXACTLY ONE intent and return strict JSON only:',
        '- "schedule_add": User wants to CREATE a new reminder, todo, alarm, or recurring scheduled task.',
        '- "schedule_query": User wants to VIEW/LIST/CHECK their todos, reminders, or schedule.',
        '- "schedule_complete": User wants to MARK one, specific, or all todos/reminders as DONE/COMPLETED/FINISHED (e.g., "把周报待办标为完成", "第1个待办做完了", "开会提醒已经完成了", "mark todo done").',
        '- "schedule_delete": User wants to CANCEL/DELETE/REMOVE specific reminder(s) or todo(s) (e.g., "取消明天开会提醒", "删掉第2个待办").',
        '- "memo_add": User wants to JOT DOWN a note/memo/info for later (passwords, parking spot, ideas, facts without a reminder time).',
        '- "memo_query": User wants to RECALL, SEARCH, or LIST their saved memos/notes.',
        '- "memo_delete": User wants to DELETE/REMOVE specific memo(s) by keyword or 1-based index (e.g., "删掉WiFi密码那条备忘", "删除第2条备忘录", "delete my parking memo").',
        '- "memo_clear": User wants to CLEAR/DELETE ALL memos at once (e.g., "清空备忘录", "把所有备忘录都删了", "clear all memos").',
        '- "task": User asks for live web search, news, stock prices, weather, deep research, or structured report generation.',
        '- "chat": Normal conversation, Q&A, brainstorming, or anything else.',
        '',
        'JSON schema:',
        '{',
        '  "intent": "schedule_add" | "schedule_query" | "schedule_complete" | "schedule_delete" | "memo_add" | "memo_query" | "memo_delete" | "memo_clear" | "task" | "chat",',
        '  "schedule": { "kind": "todo" | "cron", "title": string, "dueIso": "YYYY-MM-DDTHH:MM:SS" or "", "recurrence": "" | "daily" | "weekdays" | "weekly" | "interval", "timeOfDay": "HH:MM", "intervalMin": number, "service": "reminder" | "stock" | "weather" | "fx" | "crypto", "keyword": string, "index": number, "all": boolean },',
        '  "memo": { "content": string, "tag": string, "keyword": string, "index": number },',
        '  "taskTitle": string',
        '}',
        'Rules:',
        '1. Prioritize management actions over creation: if the user says they FINISHED/COMPLETED a todo, choose "schedule_complete"; if CANCELLING/DELETING a todo, choose "schedule_delete"; if DELETING specific memo(s), choose "memo_delete"; if CLEARING ALL memos, choose "memo_clear".',
        '2. For "memo_delete", "schedule_complete", "schedule_delete": extract concise core search terms into "keyword" (strip words like "备忘录/备忘/待办/提醒/删除/删掉/完成/标为已完成/那条/那个"), and if user mentions a 1-based number (e.g. "第2条" -> 2), set "index". If user says "全部/所有" for schedule_complete, set "all": true.',
        '3. For "schedule_add" with relative time like "10分钟后" or "明天下午3点", compute exact local "dueIso" from current local time.',
        '4. Output strict JSON only.'
      ].join('\n');

      try {
        const active = Store.getActiveProviderConfig();
        const raw = await LLM.call({
          providerId: active.providerId,
          config: active.config,
          tier: 'fast',
          system: systemPrompt,
          messages: [{ role: 'user', content: text }],
          json: true,
          timeoutMs: 6500
        });
        const parsed = parseJsonLoose(raw);
        if (!parsed || !parsed.intent) return this.classify(text);

        if (parsed.intent === 'schedule_add' && parsed.schedule) {
          const s = parsed.schedule;
          let dueAt = 0;
          if (s.dueIso) {
            const ts = Date.parse(s.dueIso);
            if (!isNaN(ts)) dueAt = ts;
          }
          const isCron = s.kind === 'cron' || !!(s.recurrence && s.recurrence !== '');
          return {
            intent: 'schedule_add',
            category: 'schedule',
            title: String(s.title || text).trim().slice(0, 60),
            payload: {
              kind: isCron ? 'cron' : 'todo',
              title: String(s.title || text).trim().slice(0, 60),
              dueAt: isCron ? 0 : dueAt,
              recurrence: isCron ? String(s.recurrence || 'daily') : '',
              timeOfDay: String(s.timeOfDay || '09:30'),
              intervalMin: Number(s.intervalMin || 0),
              service: String(s.service || 'reminder'),
              payload: {}
            }
          };
        }

        if (parsed.intent === 'schedule_query') {
          return { intent: 'schedule_query', category: 'schedule', title: 'Schedule Overview' };
        }

        if (parsed.intent === 'schedule_complete') {
          const s = parsed.schedule || {};
          return {
            intent: 'schedule_complete',
            category: 'schedule',
            keyword: String(s.keyword || s.title || '').trim(),
            index: Number(s.index || 0),
            all: !!s.all
          };
        }

        if (parsed.intent === 'schedule_delete') {
          const s = parsed.schedule || {};
          return {
            intent: 'schedule_delete',
            category: 'schedule',
            keyword: String(s.keyword || s.title || '').trim(),
            index: Number(s.index || 0)
          };
        }

        if (parsed.intent === 'memo_add' && parsed.memo) {
          return {
            intent: 'memo_add',
            category: 'memo',
            payload: {
              content: String(parsed.memo.content || text).trim(),
              tag: String(parsed.memo.tag || (isEn() ? 'Memo' : '备忘')).trim()
            }
          };
        }

        if (parsed.intent === 'memo_query') {
          return {
            intent: 'memo_query',
            category: 'memo',
            keyword: String((parsed.memo && parsed.memo.keyword) || '').trim()
          };
        }

        if (parsed.intent === 'memo_delete') {
          const m = parsed.memo || {};
          return {
            intent: 'memo_delete',
            category: 'memo',
            keyword: String(m.keyword || m.content || '').trim(),
            index: Number(m.index || 0)
          };
        }

        if (parsed.intent === 'memo_clear') {
          return { intent: 'memo_clear', category: 'memo' };
        }

        if (parsed.intent === 'task') {
          return {
            intent: 'task',
            category: classifyCategory(text),
            title: String(parsed.taskTitle || text).replace(/\s+/g, ' ').trim().slice(0, 32)
          };
        }

        return { intent: 'chat' };
      } catch (_) {
        return this.classify(text);
      }
    },

    formatScheduleTime: formatScheduleTime,
    formatScheduleBubbleMd: formatScheduleBubbleMd,
    formatScheduleBubbleHtml: formatScheduleBubbleMd,
    formatScheduleCompleteBubbleMd: formatScheduleCompleteBubbleMd,
    formatScheduleDeleteBubbleMd: formatScheduleDeleteBubbleMd,
    formatMemoBubbleMd: formatMemoBubbleMd,
    formatMemoDeleteBubbleMd: formatMemoDeleteBubbleMd,
    formatMemoClearBubbleMd: formatMemoClearBubbleMd,
    handleBookmarkCommand: handleBookmarkCommand
  };

  globalScope.IntentRouter = IntentRouter;
})(typeof window !== 'undefined' ? window : globalThis);
