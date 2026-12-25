'use strict';

/* ============================================================================
 * Ayuni Blocks Host Bridge (js/ui/blocks-bridge.js)
 * Connects AyuniBlocks + AyuniBlockTools cleanly to:
 *   - #personaBubble (right-hand single bubble stage)
 *   - 「当前对话」 history modal turns
 *   - Orphan ask_ui tool_call guard before new user messages
 *   - Voice/TTS decoupling & dev preview helper
 * ============================================================================ */
(function initAyuniBlocksBridge(globalScope) {
  const hooks = {
    onSubmitAskUi: null,  // function ({ toolCallId, toolName, payload, spec })
    onFollowup: null,     // function (promptText, stateValues, spec)
    onDiffAccept: null    // function ({ before, after }, spec)
  };

  function attachHandlers(map) {
    if (!map || typeof map !== 'object') return;
    if (typeof map.onSubmitAskUi === 'function') hooks.onSubmitAskUi = map.onSubmitAskUi;
    if (typeof map.onFollowup === 'function') hooks.onFollowup = map.onFollowup;
    if (typeof map.onDiffAccept === 'function') hooks.onDiffAccept = map.onDiffAccept;
  }

  function escHtml(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function buildRenderOptions(blockEntry, extra) {
    const entry = blockEntry || {};
    const toolCallId = entry.toolCallId || (entry.spec && entry.spec.id) || '';
    const toolName = entry.kind === 'ask_ui' || (entry.toolName === 'ask_ui') ? 'ask_ui' : 'show_ui';
    return Object.assign({
      blockId: entry.blockId || toolCallId || undefined,
      resolved: entry.resolved || null,
      skipped: !!entry.skipped,
      onSubmit: function (payload) {
        entry.resolved = payload;
        if (typeof hooks.onSubmitAskUi === 'function') {
          hooks.onSubmitAskUi({
            toolCallId: toolCallId,
            toolName: toolName,
            payload: payload,
            spec: entry.spec
          });
        }
      },
      onAction: function (action, data, spec) {
        if (action === 'ask_followup') {
          const vals = data && data.values ? JSON.stringify(data.values) : '';
          const prompt = (data && data.prompt ? data.prompt : '') + (vals ? ('\n当前参数：' + vals) : '');
          if (typeof hooks.onFollowup === 'function') hooks.onFollowup(prompt, data && data.values, spec);
          else if (typeof UI !== 'undefined' && UI.toast) UI.toast('已准备好追问：' + (data && data.prompt || ''), 'info');
          return;
        }
        if (action === 'diff_accept' && typeof hooks.onDiffAccept === 'function') {
          hooks.onDiffAccept(data, spec);
          return;
        }
        if (globalScope.AyuniBlockTools && typeof AyuniBlockTools.executeBlockAction === 'function') {
          AyuniBlockTools.executeBlockAction(action, data, spec);
        }
      }
    }, extra || {});
  }

  function ensureBubbleShell(el) {
    if (!el) return null;
    if (typeof UI !== 'undefined') {
      clearTimeout(UI._captionTimer);
      clearTimeout(UI._bubbleDissolveTimer);
    }
    el.classList.add('is-text-reply', 'is-has-block');
    el.style.maxWidth = '';
    el.style.whiteSpace = '';
    el.onclick = null;
    const closeTip = (typeof t === 'function' ? t('pdfReplyBubbleClose') : 'Close') || 'Close';
    el.innerHTML =
      '<div class="persona-bubble-head">' +
        '<span class="persona-bubble-title"><span class="dot dot-mint"></span><span>Ayn</span></span>' +
        '<span class="persona-bubble-actions">' +
          '<button type="button" class="icon-action-btn" data-bubble-action="close" style="min-width:24px;height:24px;padding:0;" title="' + escHtml(closeTip) + '" aria-label="' + escHtml(closeTip) + '">' +
            '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
          '</button>' +
        '</span>' +
      '</div>' +
      '<div class="persona-bubble-body md-content selectable"></div>';

    const closeBtn = el.querySelector('[data-bubble-action="close"]');
    if (closeBtn) {
      closeBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        el.classList.remove('show');
        setTimeout(function () {
          if (!el.classList.contains('show')) {
            el.classList.remove('is-text-reply', 'is-has-block');
          }
        }, 580);
      });
    }
    return el.querySelector('.persona-bubble-body');
  }

  function renderIntoPersonaBubble(blockEntry, opts) {
    const isPreviewCall = !!(blockEntry && String(blockEntry.blockId || '').indexOf('preview_') === 0);
    // When the centered homepage dialogue stream is active, real turn blocks are already rendered inline inside #stageDialogueList
    if (!isPreviewCall && typeof document !== 'undefined' && document.body && document.body.classList.contains('has-stage-dialogue')) {
      if (typeof UI !== 'undefined' && typeof UI.ensureLatestBlockRendered === 'function') {
        UI.ensureLatestBlockRendered(blockEntry);
        return true;
      }
      if (typeof UI !== 'undefined' && typeof UI.renderStageDialogueStream === 'function') {
        UI.renderStageDialogueStream({ preserveHeadOfLast: true });
        return true;
      }
    }
    const el = document.getElementById('personaBubble');
    if (!el || !globalScope.AyuniBlocks) return false;
    el.classList.toggle('is-dev-preview', isPreviewCall);
    const bodyEl = ensureBubbleShell(el);
    if (!bodyEl) return false;
    const intro = (opts && opts.introText) ? String(opts.introText).trim() : '';
    if (intro) {
      const introDiv = document.createElement('div');
      introDiv.className = 'ayn-blk-bubble-intro';
      introDiv.innerHTML = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(intro) : escHtml(intro);
      bodyEl.appendChild(introDiv);
    }
    const spec = (blockEntry && blockEntry.spec) ? blockEntry.spec : blockEntry;
    const node = AyuniBlocks.render(spec, buildRenderOptions(blockEntry, opts));
    bodyEl.appendChild(node);
    const outro = (opts && opts.outroText) ? String(opts.outroText).trim() : '';
    if (outro) {
      const outroDiv = document.createElement('div');
      outroDiv.className = 'ayn-blk-bubble-outro';
      outroDiv.innerHTML = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(outro) : escHtml(outro);
      bodyEl.appendChild(outroDiv);
    }
    bodyEl.scrollTop = 0;
    requestAnimationFrame(function () { el.classList.add('show'); });
    return true;
  }

  function renderPendingInBubble(label) {
    const el = document.getElementById('personaBubble');
    if (!el || !globalScope.AyuniBlocks) return false;
    const bodyEl = ensureBubbleShell(el);
    if (!bodyEl) return false;
    bodyEl.appendChild(AyuniBlocks.renderPendingPlaceholder(label || ''));
    requestAnimationFrame(function () { el.classList.add('show'); });
    return true;
  }

  function renderTurnBlock(turn, opts) {
    if (!turn || !turn.block || !globalScope.AyuniBlocks) return null;
    const wrap = document.createElement('div');
    wrap.className = 'ayn-blk-turn-slot';
    const spec = turn.block.spec || turn.block;
    wrap.appendChild(AyuniBlocks.render(spec, buildRenderOptions(turn.block, opts)));
    return wrap;
  }

  /* Prevent HTTP 400 from orphaned ask_ui tool calls when user types/speaks to skip */
  function resolveOrphanToolCalls(messages) {
    if (!Array.isArray(messages) || !messages.length) return messages;
    const out = [];
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      out.push(m);
      if (m && m.role === 'assistant' && Array.isArray(m.toolCalls) && m.toolCalls.length) {
        const next = messages[i + 1];
        const answeredIds = {};
        if (next && next.role === 'tool_results' && Array.isArray(next.results)) {
          next.results.forEach(function (r) { if (r && r.id) answeredIds[r.id] = true; });
        }
        const missing = m.toolCalls.filter(function (tc) { return tc && tc.id && !answeredIds[tc.id]; });
        if (missing.length) {
          const patchResults = missing.map(function (tc) {
            return { id: tc.id, name: tc.name, content: JSON.stringify({ status: 'skipped_by_user' }) };
          });
          if (next && next.role === 'tool_results' && Array.isArray(next.results)) {
            next.results = next.results.concat(patchResults);
          } else {
            out.push({ role: 'tool_results', results: patchResults });
          }
        }
      }
    }
    return out;
  }

  function buildTurnAttachment(toolCall, execResult) {
    const spec = execResult && execResult.spec ? execResult.spec : null;
    return {
      toolCallId: (toolCall && toolCall.id) || '',
      toolName: (toolCall && toolCall.name) || 'show_ui',
      kind: (execResult && execResult.kind) || (toolCall && toolCall.name) || 'show_ui',
      spec: spec,
      resolved: null,
      skipped: false
    };
  }

  /* Console smoke test helper — does not touch LLM or backend */
  function preview(type) {
    if (!globalScope.AyuniBlockTools) return false;
    const spec = AyuniBlockTools.getDemoSpec(type || 'choice');
    if (!spec) {
      console.warn('[AyuniBlocksBridge] Preview unavailable for type:', type, '(sandbox enabled:', AyuniBlockTools.isSandboxEnabled(), ')');
      return false;
    }
    return renderIntoPersonaBubble({
      blockId: 'preview_' + type,
      toolName: (type === 'choice' || type === 'form' || type === 'confirm') ? 'ask_ui' : 'show_ui',
      spec: spec
    }, {
      introText: '预览积木 **`' + type + '`**（不消耗 Token）'
    });
  }

  function clearPreview() {
    const el = document.getElementById('personaBubble');
    if (!el) return;
    el.classList.remove('show');
    setTimeout(function () {
      if (!el.classList.contains('show')) el.classList.remove('is-text-reply', 'is-has-block');
    }, 580);
  }

  function listActiveTypes() {
    if (!globalScope.AyuniBlockTools) return [];
    const ask = ['choice', 'form', 'confirm'];
    const show = AyuniBlockTools.getAllowedShowTypes();
    return {
      ask_ui: ask,
      show_ui: show,
      sandboxEnabled: AyuniBlockTools.isSandboxEnabled()
    };
  }

  /* Primary channel: extract ```ayn-ui {...} ```, ```json {...} ```, or raw {"type":"..."} block */
  function extractFencedBlock(rawText) {
    const src = String(rawText || '');
    const VALID_TYPES = [
      'choice', 'form', 'confirm',
      'metric', 'checklist', 'table', 'simulator', 'steps',
      'tabs', 'visual', 'diff', 'flashcard', 'quiz', 'sandbox'
    ];

    function repairJsonStringNewlines(s) {
      let out = '', inStr = false, esc = false;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (esc) { out += ch; esc = false; continue; }
        if (ch === '\\') { out += ch; esc = true; continue; }
        if (ch === '"') { inStr = !inStr; out += ch; continue; }
        if (inStr && ch === '\n') { out += '\\n'; continue; }
        if (inStr && ch === '\r') { continue; }
        if (inStr && ch === '\t') { out += '\\t'; continue; }
        out += ch;
      }
      return out;
    }

    function tryParseJson(bodyStr) {
      const s = String(bodyStr || '').trim();
      if (!s || s[0] !== '{') return null;
      try {
        return JSON.parse(s);
      } catch (_) {
        const repaired = repairJsonStringNewlines(s).replace(/,\s*([}\]])/g, '$1');
        try {
          return JSON.parse(repaired);
        } catch (err2) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[AyuniBlocksBridge] UI JSON parse failed:', err2 && err2.message, s.slice(0, 180));
          }
          return null;
        }
      }
    }

    function findBalancedJsonObject(text, startIdx) {
      let depth = 0, inStr = false, esc = false;
      for (let i = startIdx; i < text.length; i++) {
        const ch = text[i];
        if (esc) { esc = false; continue; }
        if (ch === '\\' && inStr) { esc = true; continue; }
        if (ch === '"') { inStr = !inStr; continue; }
        if (inStr) continue;
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) return i + 1;
        }
      }
      return -1;
    }

    function validateCandidate(parsed) {
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.type) return null;
      const t = String(parsed.type).toLowerCase();
      if (VALID_TYPES.indexOf(t) < 0) return null;
      const validated = (globalScope.AyuniBlockTools && AyuniBlockTools.parseFenceSpec)
        ? AyuniBlockTools.parseFenceSpec(parsed, 'ui_fence_')
        : (function () {
            const askTypes = ['choice', 'form', 'confirm'];
            const showTypes = ['metric', 'checklist', 'table', 'simulator', 'steps', 'tabs', 'visual', 'diff', 'flashcard', 'quiz'];
            const isAsk = askTypes.indexOf(t) >= 0;
            const isShow = showTypes.indexOf(t) >= 0;
            if (!isAsk && !isShow) return null;
            return { kind: isAsk ? 'ask_ui' : 'show_ui', toolName: isAsk ? 'ask_ui' : 'show_ui', spec: Object.assign({ id: 'ui_fence_' + Date.now() }, parsed) };
          })();
      if (!validated && typeof console !== 'undefined' && console.warn) {
        console.warn('[AyuniBlocksBridge] UI block type blocked or invalid:', t, '(sandboxEnabled:', !!(globalScope.AyuniBlockTools && AyuniBlockTools.isSandboxEnabled && AyuniBlockTools.isSandboxEnabled()), ')');
      }
      return validated;
    }

    function buildResult(matchStart, matchEnd, validated) {
      const beforeText = (matchStart > 0 ? src.slice(0, matchStart) : '').replace(/\n{3,}/g, '\n\n').trim();
      const afterText = (matchEnd < src.length ? src.slice(matchEnd) : '').replace(/\n{3,}/g, '\n\n').trim();
      const cleanedText = [beforeText, afterText].filter(Boolean).join('\n\n').trim();
      return {
        cleanedText: cleanedText,
        beforeText: beforeText,
        afterText: afterText,
        blockEntry: {
          toolCallId: validated.spec.id,
          toolName: validated.toolName,
          kind: validated.kind,
          spec: validated.spec,
          resolved: null,
          skipped: false
        }
      };
    }

    // 0) Raw zero-escape ```ayn-sandbox [title="..."] [height=280]\n<html/js>\n``` fence
    const reSbClosed = /```(?:ayn-sandbox|ayuni-sandbox)([^\n]*)\n([\s\S]*?)```/i;
    let sbm = src.match(reSbClosed);
    if (!sbm) {
      const reSbOpen = /```(?:ayn-sandbox|ayuni-sandbox)([^\n]*)\n([\s\S]*)$/i;
      sbm = src.match(reSbOpen);
    }
    if (sbm) {
      const metaLine = String(sbm[1] || '').trim();
      const rawHtmlBody = String(sbm[2] || '').trim();
      if (rawHtmlBody) {
        let sbTitle = 'Sandbox';
        let sbHeight = 280;
        const tm = metaLine.match(/title\s*=\s*(?:"([^"]+)"|'([^']+)'|(\S+))/i);
        if (tm) sbTitle = tm[1] || tm[2] || tm[3] || sbTitle;
        const hm = metaLine.match(/height\s*=\s*"?(\d{2,4})"?/i);
        if (hm) sbHeight = Number(hm[1]) || 280;
        const validatedSb = validateCandidate({
          type: 'sandbox',
          title: sbTitle,
          height: sbHeight,
          html: rawHtmlBody
        });
        if (validatedSb) {
          const startIdx = typeof sbm.index === 'number' ? sbm.index : src.indexOf(sbm[0]);
          return buildResult(startIdx, startIdx + sbm[0].length, validatedSb);
        }
      }
    }

    // 1) Explicit ```ayn-ui / ```ayuni-ui / ```ui:block fence (closed or trailing unclosed)
    const reExplicitClosed = /```(?:ayn-ui|ayuni-ui|ui:block)\s*\n?([\s\S]*?)```/i;
    let m = src.match(reExplicitClosed);
    if (!m) {
      const reExplicitOpen = /```(?:ayn-ui|ayuni-ui|ui:block)\s*\n?([\s\S]*)$/i;
      m = src.match(reExplicitOpen);
    }
    if (m) {
      const parsed = tryParseJson(m[1]);
      const validated = validateCandidate(parsed);
      if (validated) {
        const startIdx = typeof m.index === 'number' ? m.index : src.indexOf(m[0]);
        return buildResult(startIdx, startIdx + m[0].length, validated);
      }
    }

    // 2) Generic ```json or bare ``` fence containing a valid Ayuni UI JSON object
    const reGenericFence = /```(?:json)?\s*\n?([\s\S]*?)```/gi;
    let gm;
    while ((gm = reGenericFence.exec(src)) !== null) {
      const body = String(gm[1] || '').trim();
      if (body[0] !== '{' || !/"type"\s*:/.test(body)) continue;
      const parsed = tryParseJson(body);
      const validated = validateCandidate(parsed);
      if (validated) {
        return buildResult(gm.index, gm.index + gm[0].length, validated);
      }
    }

    // 3) Raw unfenced JSON object {"type":"<valid_block_type>", ...} in response body
    const reRawHead = /\{\s*"type"\s*:\s*"(choice|form|confirm|metric|checklist|table|simulator|steps|tabs|visual|diff|flashcard|quiz|sandbox)"/gi;
    let rm;
    while ((rm = reRawHead.exec(src)) !== null) {
      const endIdx = findBalancedJsonObject(src, rm.index);
      if (endIdx <= rm.index) continue;
      const slice = src.slice(rm.index, endIdx);
      const parsed = tryParseJson(slice);
      const validated = validateCandidate(parsed);
      if (validated) {
        return buildResult(rm.index, endIdx, validated);
      }
    }

    return null;
  }

  globalScope.AyuniBlocksBridge = {
    extractFencedBlock: extractFencedBlock,
    version: '1.0.0',
    attachHandlers: attachHandlers,
    renderIntoPersonaBubble: renderIntoPersonaBubble,
    renderPendingInBubble: renderPendingInBubble,
    renderTurnBlock: renderTurnBlock,
    resolveOrphanToolCalls: resolveOrphanToolCalls,
    buildTurnAttachment: buildTurnAttachment,
    preview: preview,
    clearPreview: clearPreview,
    listActiveTypes: listActiveTypes
  };
})(typeof window !== 'undefined' ? window : globalThis);
