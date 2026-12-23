'use strict';

/* ============================================================================
       * 10.  五大主流大模型统一适配层（多语言 Prompt 联动）
       * ============================================================================ */
      // 隐藏已完整的 [[...]] 标记，以及末尾尚未闭合的标记片段（避免被念出来）
      function stripReplyTags(raw) {
        const src = String(raw || '');
        // Protect fenced code blocks (including ```ayn-ui with 2D JSON arrays like "rows":[[...]])
        const fences = [];
        let out = src.replace(/```[\s\S]*?(?:```|$)/g, function (m) {
          const idx = fences.length;
          fences.push(m);
          return '\u0000AYN_FENCE_' + idx + '\u0000';
        });
        out = out
          .replace(/\[\[[A-Z][A-Z0-9_]*(?::[\s\S]*?)?\]\]/g, '')
          .replace(/\[\s*(?:TASK|QUERY|NICKNAME|BOOKMARK)\s*:\s*\{[\s\S]*?\}\s*\]/gi, '');
        // Only trim an unclosed trailing legacy [[TAG...]] outside code fences
        out = out.replace(/\[\[[A-Z0-9_:]*$/, '');
        if (fences.length) {
          out = out.replace(/\u0000AYN_FENCE_(\d+)\u0000/g, function (_, i) {
            return fences[Number(i)] || '';
          });
        }
        return out;
      }
      // 从流式文本中取出可立即播报的完整句子；首句允许在逗号处提前开口以降低首字延迟
      function nextSpeakChunk(vis, from, allowComma) {
        const seg = vis.slice(from);
        let end = -1;
        for (let i = 0; i < seg.length; i++) {
          const c = seg[i];
          if ('。！？!?；;\n'.indexOf(c) !== -1 || (c === '.' && /\s/.test(seg[i + 1] || ''))) end = i;
        }
        if (end < 0 && allowComma) {
          for (let i = 6; i < seg.length; i++) {
            if ('，,、'.indexOf(seg[i]) !== -1) { end = i; break; }
          }
        }
        if (end < 0) return null;
        return { text: seg.slice(0, end + 1), to: from + end + 1 };
      }
