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
    return addedItems;
  }

  // All intent understanding is now handled natively via ToolProtocol + LLM.callStreamWithTools.
  // IntentRouter is retained strictly as the local Markdown formatter & bookmark URL helper.
  const IntentRouter = {
    classify: function () { return { intent: 'chat' }; },
    classifyCategory: classifyCategory,
    inferBookmarkTag: inferBookmarkTag,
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
