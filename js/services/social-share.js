/* ============================================================================
 * Ayuni Social Share Engine (Watermark-Free + Full Multi-Language Support)
 * - Stage 1a: 2x HiDPI Warm-Paper Long Image & 3:4 Paginated Cards (No Watermark)
 * - Stage 1b: Inline-Styled Rich Text Copy (No Watermark)
 * - Stage 2:  E2EE / Public Web Short Link + Pure-JS QR Code + X / LinkedIn / Weibo
 * ============================================================================ */
(function initAyuniSocialShare(globalScope) {
  'use strict';

  function tr(key, vars, fallback) {
    if (typeof globalScope.ayuniTr === 'function') {
      return globalScope.ayuniTr(key, vars, fallback);
    }
    let out = String(fallback || key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return out;
  }

  const THEMES = {
    mono: {
      outerBg: '#F7F6F2',
      paperBg: '#FFFFFF',
      border: 'rgba(20, 20, 19, 0.10)',
      text: '#141413',
      textSub: '#5A5852',
      textMuted: '#8A8780',
      accent: '#0B7F58',
      quoteBg: 'rgba(11, 127, 88, 0.07)',
      codeInlineBg: 'rgba(20, 20, 19, 0.07)'
    },
    dark: {
      outerBg: '#0B0F14',
      paperBg: '#171F2A',
      border: 'rgba(255, 255, 255, 0.12)',
      text: '#F1F5F9',
      textSub: '#B2BECA',
      textMuted: '#7E8C9B',
      accent: '#34D399',
      quoteBg: 'rgba(52, 211, 153, 0.13)',
      codeInlineBg: 'rgba(255, 255, 255, 0.10)'
    }
  };

  function getCfg() {
    return globalScope.AYN_SHARE_CONFIG || {
      enabled: true,
      webLinkEnabled: true,
      defaultExpireDays: 7,
      shareApiUrl: '/api/share',
      sharePagePath: '/share.html',
      watermark: false
    };
  }

  function toast(msg, kind) {
    if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
      UI.toast(msg, kind || 'info');
    }
  }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stripMdInline(s) {
    return String(s || '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .trim();
  }

  function extractSummary(md) {
    const lines = String(md || '').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const ln = stripMdInline(lines[i].replace(/^#+\s*/, '').replace(/^>\s*/, '').replace(/^[-*]\s*/, ''));
      if (ln.length >= 16) return ln.slice(0, 160);
    }
    return stripMdInline(md).slice(0, 160);
  }

  const MiniQR = (function () {
    const EXP = new Uint8Array(512);
    const LOG = new Uint8Array(256);
    (function initGF() {
      let x = 1;
      for (let i = 0; i < 255; i++) {
        EXP[i] = x;
        LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
      }
      for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    })();

    function gfMul(a, b) {
      if (a === 0 || b === 0) return 0;
      return EXP[LOG[a] + LOG[b]];
    }

    function rsGenPoly(ecCount) {
      let poly = [1];
      for (let i = 0; i < ecCount; i++) {
        const next = new Array(poly.length + 1).fill(0);
        for (let j = 0; j < poly.length; j++) {
          next[j] ^= poly[j];
          next[j + 1] ^= gfMul(poly[j], EXP[i]);
        }
        poly = next;
      }
      return poly;
    }

    function rsEncode(data, ecCount) {
      const gen = rsGenPoly(ecCount);
      const rem = new Uint8Array(ecCount);
      for (let i = 0; i < data.length; i++) {
        const factor = data[i] ^ rem[0];
        for (let j = 0; j < ecCount - 1; j++) rem[j] = rem[j + 1];
        rem[ecCount - 1] = 0;
        if (factor !== 0) {
          for (let j = 0; j < ecCount; j++) {
            rem[j] ^= gfMul(gen[j + 1], factor);
          }
        }
      }
      return rem;
    }

    const VER = [
      null,
      [26, 7, 1, 19, 0, 0, []],
      [44, 10, 1, 34, 0, 0, [6, 18]],
      [70, 15, 1, 55, 0, 0, [6, 22]],
      [100, 20, 1, 80, 0, 0, [6, 26]],
      [134, 26, 1, 108, 0, 0, [6, 30]],
      [172, 18, 2, 68, 0, 0, [6, 34]],
      [196, 20, 2, 78, 0, 0, [6, 22, 38]],
      [242, 24, 2, 97, 0, 0, [6, 24, 42]],
      [292, 30, 2, 116, 0, 0, [6, 26, 46]],
      [346, 18, 2, 68, 2, 69, [6, 28, 50]]
    ];

    function encode(text) {
      const bytes = new TextEncoder().encode(String(text || ''));
      let ver = 0;
      for (let v = 1; v <= 10; v++) {
        const info = VER[v];
        const dataCap = info[2] * info[3] + info[4] * info[5];
        const headerBits = 4 + (v <= 9 ? 8 : 16);
        if (Math.ceil((headerBits + bytes.length * 8) / 8) <= dataCap) {
          ver = v;
          break;
        }
      }
      if (!ver) return null;

      const info = VER[ver];
      const ecPerBlock = info[1];
      const g1B = info[2], g1D = info[3], g2B = info[4], g2D = info[5];
      const totalData = g1B * g1D + g2B * g2D;

      const bits = [];
      function pushBits(val, len) {
        for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
      }
      pushBits(0b0100, 4);
      pushBits(bytes.length, ver <= 9 ? 8 : 16);
      for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
      const maxBits = totalData * 8;
      for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
      while (bits.length % 8 !== 0) bits.push(0);

      const dataBytes = [];
      for (let i = 0; i < bits.length; i += 8) {
        let b = 0;
        for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
        dataBytes.push(b);
      }
      const pads = [0xec, 0x11];
      let pi = 0;
      while (dataBytes.length < totalData) {
        dataBytes.push(pads[pi & 1]);
        pi++;
      }

      const dBlocks = [];
      const eBlocks = [];
      let off = 0;
      for (let i = 0; i < g1B; i++) {
        const blk = dataBytes.slice(off, off + g1D);
        off += g1D;
        dBlocks.push(blk);
        eBlocks.push(rsEncode(blk, ecPerBlock));
      }
      for (let i = 0; i < g2B; i++) {
        const blk = dataBytes.slice(off, off + g2D);
        off += g2D;
        dBlocks.push(blk);
        eBlocks.push(rsEncode(blk, ecPerBlock));
      }

      const finalBytes = [];
      const maxD = Math.max(g1D, g2D);
      for (let i = 0; i < maxD; i++) {
        for (let b = 0; b < dBlocks.length; b++) {
          if (i < dBlocks[b].length) finalBytes.push(dBlocks[b][i]);
        }
      }
      for (let i = 0; i < ecPerBlock; i++) {
        for (let b = 0; b < eBlocks.length; b++) finalBytes.push(eBlocks[b][i]);
      }

      const size = ver * 4 + 17;
      const mat = Array.from({ length: size }, function () { return new Int8Array(size); });
      const isFunc = Array.from({ length: size }, function () { return new Uint8Array(size); });

      function setMod(r, c, dark, fn) {
        if (r < 0 || c < 0 || r >= size || c >= size) return;
        mat[r][c] = dark ? 1 : -1;
        if (fn) isFunc[r][c] = 1;
      }

      function drawFinder(r0, c0) {
        for (let dr = -1; dr <= 7; dr++) {
          for (let dc = -1; dc <= 7; dc++) {
            const r = r0 + dr, c = c0 + dc;
            if (r < 0 || c < 0 || r >= size || c >= size) continue;
            const inOut = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const dark = inOut && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setMod(r, c, dark, true);
          }
        }
      }
      drawFinder(0, 0);
      drawFinder(0, size - 7);
      drawFinder(size - 7, 0);

      for (let i = 8; i < size - 8; i++) {
        setMod(6, i, i % 2 === 0, true);
        setMod(i, 6, i % 2 === 0, true);
      }
      setMod(size - 8, 8, true, true);

      const align = info[6];
      for (let i = 0; i < align.length; i++) {
        for (let j = 0; j < align.length; j++) {
          const ar = align[i], ac = align[j];
          if ((ar < 9 && ac < 9) || (ar < 9 && ac > size - 9) || (ar > size - 9 && ac < 9)) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
              setMod(ar + dr, ac + dc, dark, true);
            }
          }
        }
      }

      for (let i = 0; i < 9; i++) {
        if (i !== 6) { isFunc[8][i] = 1; isFunc[i][8] = 1; }
      }
      for (let i = 0; i < 8; i++) {
        isFunc[8][size - 1 - i] = 1;
        isFunc[size - 1 - i][8] = 1;
      }
      if (ver >= 7) {
        let vBits = ver << 12;
        for (let i = 5; i >= 0; i--) {
          if ((vBits >> (i + 12)) & 1) vBits ^= (0x1f25 << i);
        }
        const vCode = (ver << 12) | vBits;
        for (let i = 0; i < 18; i++) {
          const bit = ((vCode >> i) & 1) === 1;
          const a = Math.floor(i / 3), b = size - 11 + (i % 3);
          setMod(a, b, bit, true);
          setMod(b, a, bit, true);
        }
      }

      let bitIdx = 0;
      const totalBits = finalBytes.length * 8;
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        const upward = (((size - 1 - right) >> 1) & 1) === 0;
        for (let step = 0; step < size; step++) {
          const r = upward ? (size - 1 - step) : step;
          for (let dx = 0; dx < 2; dx++) {
            const c = right - dx;
            if (isFunc[r][c]) continue;
            let dark = false;
            if (bitIdx < totalBits) {
              dark = ((finalBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
              bitIdx++;
            }
            if (((r + c) & 1) === 0) dark = !dark;
            mat[r][c] = dark ? 1 : -1;
          }
        }
      }

      const fmt = 0x77c4;
      for (let i = 0; i < 6; i++) setMod(8, i, ((fmt >> (14 - i)) & 1) === 1, true);
      setMod(8, 7, ((fmt >> 8) & 1) === 1, true);
      setMod(8, 8, ((fmt >> 7) & 1) === 1, true);
      setMod(7, 8, ((fmt >> 6) & 1) === 1, true);
      for (let i = 0; i < 6; i++) setMod(5 - i, 8, ((fmt >> (5 - i)) & 1) === 1, true);
      for (let i = 0; i < 8; i++) setMod(8, size - 1 - i, ((fmt >> i) & 1) === 1, true);
      for (let i = 0; i < 7; i++) setMod(size - 7 + i, 8, ((fmt >> (14 - i)) & 1) === 1, true);

      return { size: size, matrix: mat };
    }

    function drawToCanvas(canvas, text, pixelSize) {
      const qr = encode(text);
      if (!qr || !canvas) return false;
      const quiet = 3;
      const modules = qr.size + quiet * 2;
      const dim = pixelSize || 200;
      const scale = Math.max(2, Math.floor((dim * 2) / modules));
      const realDim = modules * scale;
      canvas.width = realDim;
      canvas.height = realDim;
      canvas.style.width = dim + 'px';
      canvas.style.height = dim + 'px';
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, realDim, realDim);
      ctx.fillStyle = '#111111';
      for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
          if (qr.matrix[r][c] === 1) {
            ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
          }
        }
      }
      return true;
    }

    const api = { encode: encode, drawToCanvas: drawToCanvas };
    globalScope.AyuniMiniQR = api;
    return api;
  })();

  const WIDTH_PRESETS = {
    compact:  { canvasW: 600, webMax: '640px' },
    standard: { canvasW: 750, webMax: '780px' },
    wide:     { canvasW: 960, webMax: '980px' }
  };

  function getWidthSpec(widthKey) {
    return WIDTH_PRESETS[widthKey] || WIDTH_PRESETS.standard;
  }

  function tokenizeInlineMd(raw) {
    const s = String(raw || '');
    const tokens = [];
    // Matches: inline code, bold, italic, strikethrough, link, image (ignored in inline text)
    const re = /(`[^`]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|\[([^\]]+)\]\(([^)\s]+)\)|!\[[^\]]*\]\([^)]*\))/g;
    let last = 0;
    let m;
    while ((m = re.exec(s)) !== null) {
      if (m.index > last) {
        tokens.push({ text: s.slice(last, m.index) });
      }
      const full = m[0];
      if (full.charAt(0) === '!') {
        // skip inline image syntax in canvas text run
      } else if (full.charAt(0) === '`') {
        tokens.push({ text: full.slice(1, -1), code: true });
      } else if (full.indexOf('**') === 0 || full.indexOf('__') === 0) {
        tokens.push({ text: full.slice(2, -2), bold: true });
      } else if (full.indexOf('~~') === 0) {
        tokens.push({ text: full.slice(2, -2), strike: true });
      } else if (full.charAt(0) === '*') {
        tokens.push({ text: full.slice(1, -1), italic: true });
      } else if (full.charAt(0) === '[') {
        tokens.push({ text: m[2] || '', link: m[3] || '' });
      }
      last = m.index + full.length;
    }
    if (last < s.length) {
      tokens.push({ text: s.slice(last) });
    }
    return tokens.length ? tokens : [{ text: '' }];
  }

  function renderInlineMdHtml(raw) {
    return tokenizeInlineMd(raw).map(function (tk) {
      const txt = escHtml(tk.text);
      if (tk.code) return '<code style="font-family:Menlo,Consolas,monospace;font-size:0.88em;background:rgba(20,20,19,0.07);padding:2px 6px;border-radius:5px;">' + txt + '</code>';
      if (tk.bold) return '<strong>' + txt + '</strong>';
      if (tk.italic) return '<em>' + txt + '</em>';
      if (tk.strike) return '<s>' + txt + '</s>';
      if (tk.link && /^https?:\/\//i.test(tk.link)) return '<a href="' + escHtml(tk.link) + '" style="color:#0b7f58;text-decoration:underline;">' + txt + '</a>';
      return txt;
    }).join('');
  }

  function parseMarkdownBlocks(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let i = 0;
    while (i < lines.length) {
      const raw = lines[i];
      const trm = raw.trim();
      if (!trm) { i++; continue; }

      // Fenced code block
      if (/^```/.test(trm)) {
        const lang = trm.replace(/^```+/, '').trim().slice(0, 20);
        const buf = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i].trim())) { buf.push(lines[i]); i++; }
        i++;
        if (buf.length) blocks.push({ type: 'code', lang: lang, text: buf.join('\n').slice(0, 2400) });
        continue;
      }

      // Horizontal rule
      if (/^([-*_])(?:\s*\1){2,}$/.test(trm)) {
        blocks.push({ type: 'hr' });
        i++;
        continue;
      }

      // Markdown table: | h1 | h2 | + | --- | --- |
      if (/^\|.+\|$/.test(trm) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim()) && lines[i + 1].indexOf('-') !== -1) {
        const headers = trm.slice(1, -1).split('|').map(function (c) { return c.trim(); });
        i += 2;
        const rows = [];
        while (i < lines.length && /^\|.+\|$/.test(lines[i].trim())) {
          const cells = lines[i].trim().slice(1, -1).split('|').map(function (c) { return c.trim(); });
          rows.push(cells);
          i++;
        }
        blocks.push({ type: 'table', headers: headers, rows: rows });
        continue;
      }

      // Headings H1 - H4
      const hm = trm.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        blocks.push({ type: 'h' + hm[1].length, text: hm[2].trim() });
        i++;
        continue;
      }

      // Blockquote (preserve line breaks)
      if (/^>\s?/.test(trm)) {
        const q = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          q.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        blocks.push({ type: 'quote', text: q.join('\n') });
        continue;
      }

      // Task list item: - [x] or - [ ]
      const tm = raw.match(/^(\s*)[-*+]\s+\[([ xX])\]\s+(.+)$/);
      if (tm) {
        const level = Math.min(2, Math.floor((tm[1] || '').length / 2));
        const checked = tm[2].toLowerCase() === 'x';
        blocks.push({ type: 'li', marker: checked ? '☑' : '☐', checked: checked, level: level, text: tm[3].trim() });
        i++;
        continue;
      }

      // Unordered list item
      const um = raw.match(/^(\s*)[-*+]\s+(.+)$/);
      if (um) {
        const level = Math.min(2, Math.floor((um[1] || '').length / 2));
        blocks.push({ type: 'li', marker: level > 0 ? '◦' : '•', level: level, text: um[2].trim() });
        i++;
        continue;
      }

      // Ordered list item
      const om = raw.match(/^(\s*)(\d+\.)\s+(.+)$/);
      if (om) {
        const level = Math.min(2, Math.floor((om[1] || '').length / 2));
        blocks.push({ type: 'li', marker: om[2], level: level, text: om[3].trim() });
        i++;
        continue;
      }

      // Standalone image markdown (skip in canvas text)
      if (/^!\[.*\]\(.*\)$/.test(trm)) { i++; continue; }

      blocks.push({ type: 'p', text: trm });
      i++;
    }
    return blocks;
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const str = String(text || '');
    const out = [];
    let line = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\n') {
        out.push(line);
        line = '';
        continue;
      }
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        out.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) out.push(line);
    return out.length ? out : [''];
  }

  function buildFontString(cfg, run) {
    const sans = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif';
    const mono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    if (run && run.code) {
      return '500 ' + Math.max(15, Math.round(cfg.size * 0.86)) + 'px ' + mono;
    }
    const weight = (run && run.bold) ? Math.max(700, cfg.weight) : cfg.weight;
    const style = (run && run.italic) ? 'italic ' : '';
    return style + weight + ' ' + cfg.size + 'px ' + sans;
  }

  function wrapStyledRuns(ctx, rawText, maxWidth, fontCfg) {
    const paragraphs = String(rawText || '').split('\n');
    const allLines = [];
    const codePadX = 6;

    paragraphs.forEach(function (para) {
      const runs = tokenizeInlineMd(para);
      let curLine = [];
      let curW = 0;

      function pushLine() {
        allLines.push(curLine);
        curLine = [];
        curW = 0;
      }

      runs.forEach(function (run) {
        const txt = String(run.text || '');
        if (!txt) return;
        ctx.font = buildFontString(fontCfg, run);
        const extraPad = run.code ? codePadX * 2 : 0;

        // If inline code fits on one line, keep pill intact when possible
        if (run.code) {
          const fullW = ctx.measureText(txt).width + extraPad;
          if (fullW <= maxWidth) {
            if (curW > 0 && curW + fullW > maxWidth) pushLine();
            curLine.push({ text: txt, code: true, width: fullW });
            curW += fullW;
            return;
          }
        }

        let buf = '';
        let bufW = 0;
        for (let i = 0; i < txt.length; i++) {
          const ch = txt[i];
          const chW = ctx.measureText(ch).width;
          if (curW + bufW + chW > maxWidth && (curLine.length > 0 || buf.length > 0)) {
            if (buf) {
              curLine.push({
                text: buf,
                bold: !!run.bold,
                italic: !!run.italic,
                code: !!run.code,
                strike: !!run.strike,
                link: run.link || '',
                width: bufW + (run.code ? codePadX * 2 : 0)
              });
            }
            pushLine();
            buf = ch;
            bufW = chW;
          } else {
            buf += ch;
            bufW += chW;
          }
        }
        if (buf) {
          const w = bufW + (run.code ? codePadX * 2 : 0);
          curLine.push({
            text: buf,
            bold: !!run.bold,
            italic: !!run.italic,
            code: !!run.code,
            strike: !!run.strike,
            link: run.link || '',
            width: w
          });
          curW += w;
        }
      });

      if (curLine.length > 0 || allLines.length === 0) {
        allLines.push(curLine);
      }
    });

    return allLines.length ? allLines : [[]];
  }

  function drawStyledLine(ctx, lineRuns, x, y, lh, fontCfg, th, baseColor) {
    let curX = x;
    const textY = y + Math.round((lh - fontCfg.size) * 0.42);
    ctx.textBaseline = 'top';
    (lineRuns || []).forEach(function (run) {
      if (!run || !run.text) return;
      ctx.font = buildFontString(fontCfg, run);
      if (run.code) {
        const padX = 6;
        const codeSize = Math.max(15, Math.round(fontCfg.size * 0.86));
        const pillH = codeSize + 8;
        const pillY = textY - 2;
        roundRectPath(ctx, curX, pillY, run.width, pillH, 6);
        ctx.fillStyle = th.codeInlineBg || 'rgba(20, 20, 19, 0.08)';
        ctx.fill();
        ctx.fillStyle = th.accent;
        ctx.fillText(run.text, curX + padX, pillY + 4);
      } else {
        ctx.fillStyle = run.link ? th.accent : (run.bold ? th.text : baseColor);
        ctx.fillText(run.text, curX, textY);
        if (run.strike) {
          const sy = textY + Math.round(fontCfg.size * 0.54);
          ctx.strokeStyle = baseColor;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(curX, sy);
          ctx.lineTo(curX + run.width, sy);
          ctx.stroke();
        }
        if (run.link) {
          const uy = textY + fontCfg.size + 2;
          ctx.strokeStyle = th.accent;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(curX, uy);
          ctx.lineTo(curX + run.width, uy);
          ctx.stroke();
        }
      }
      curX += run.width;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function layoutBlocks(ctx, blocks, contentW) {
    const items = [];
    blocks.forEach(function (b) {
      if (b.type === 'hr') {
        items.push({ type: 'hr', padTop: 12, padBottom: 20, height: 34 });
        return;
      }

      if (b.type === 'table') {
        const colCount = Math.max(1, (b.headers || []).length);
        const colW = Math.floor(contentW / colCount);
        const cellPadX = 12;
        const cellPadY = 10;
        const cellFontCfg = { size: 20, weight: 400 };
        const headFontCfg = { size: 20, weight: 700 };
        const cellLh = 32;

        const laidHeaders = (b.headers || []).map(function (cell) {
          return wrapStyledRuns(ctx, cell, Math.max(40, colW - cellPadX * 2), headFontCfg);
        });
        const headMaxLines = Math.max(1, laidHeaders.reduce(function (m, l) { return Math.max(m, l.length); }, 1));
        const headH = headMaxLines * cellLh + cellPadY * 2;

        const laidRows = (b.rows || []).map(function (r) {
          const cells = [];
          let maxL = 1;
          for (let c = 0; c < colCount; c++) {
            const wrapped = wrapStyledRuns(ctx, r[c] || '', Math.max(40, colW - cellPadX * 2), cellFontCfg);
            maxL = Math.max(maxL, wrapped.length);
            cells.push(wrapped);
          }
          return { cells: cells, height: maxL * cellLh + cellPadY * 2 };
        });

        const tableH = headH + laidRows.reduce(function (s, r) { return s + r.height; }, 0);
        items.push({
          type: 'table',
          colCount: colCount,
          colW: colW,
          cellPadX: cellPadX,
          cellPadY: cellPadY,
          cellLh: cellLh,
          headFontCfg: headFontCfg,
          cellFontCfg: cellFontCfg,
          laidHeaders: laidHeaders,
          headH: headH,
          laidRows: laidRows,
          tableH: tableH,
          padTop: 8,
          padBottom: 22,
          height: tableH + 30
        });
        return;
      }

      if (b.type === 'code') {
        const font = '400 20px ui-monospace, SFMono-Regular, Menlo, monospace';
        const lh = 32;
        const padTop = 6;
        const padBottom = 18;
        const indent = 20;
        ctx.font = font;
        const lines = wrapCanvasText(ctx, b.text, contentW - indent * 2);
        const langBarH = b.lang ? 26 : 0;
        const boxH = padTop + langBarH + lines.length * lh + 26 + padBottom;
        items.push({ type: 'code', lang: b.lang || '', font: font, lh: lh, padTop: padTop, padBottom: padBottom, indent: indent, lines: lines, langBarH: langBarH, height: boxH });
        return;
      }

      let fontCfg = { size: 25, weight: 400 };
      let lh = 44;
      let padTop = 0;
      let padBottom = 16;
      let indent = 0;
      let markerW = 0;

      if (b.type === 'h1') {
        fontCfg = { size: 34, weight: 700 };
        lh = 50; padTop = 20; padBottom = 14;
      } else if (b.type === 'h2') {
        fontCfg = { size: 30, weight: 700 };
        lh = 46; padTop = 18; padBottom = 12;
      } else if (b.type === 'h3') {
        fontCfg = { size: 26, weight: 600 };
        lh = 42; padTop = 14; padBottom = 10;
      } else if (b.type === 'h4') {
        fontCfg = { size: 24, weight: 600 };
        lh = 40; padTop = 10; padBottom = 8;
      } else if (b.type === 'quote') {
        fontCfg = { size: 23, weight: 400 };
        lh = 40; padTop = 8; padBottom = 18; indent = 24;
      } else if (b.type === 'li') {
        fontCfg = { size: 25, weight: 400 };
        lh = 42; padBottom = 10;
        indent = 8 + (b.level || 0) * 24;
        markerW = (b.marker && b.marker.length > 2) ? 40 : 28;
      }

      const availW = Math.max(120, contentW - indent - markerW - (b.type === 'quote' ? 20 : 0));
      const styledLines = wrapStyledRuns(ctx, b.text, availW, fontCfg);
      const boxH = padTop + styledLines.length * lh + (b.type === 'quote' ? 24 : 0) + padBottom;
      items.push({
        type: b.type,
        fontCfg: fontCfg,
        lh: lh,
        padTop: padTop,
        padBottom: padBottom,
        indent: indent,
        marker: b.marker || '',
        markerW: markerW,
        checked: !!b.checked,
        styledLines: styledLines,
        height: boxH
      });
    });
    return items;
  }

  function renderArticleToCanvases(doc, mode, themeKey, widthKey) {
    const th = THEMES[themeKey] || THEMES.mono;
    const wSpec = getWidthSpec(widthKey);
    const W = wSpec.canvasW;
    const DPR = 2;
    const outerPad = W <= 620 ? 24 : 34;
    const paperPadX = W <= 620 ? 34 : (W >= 900 ? 58 : 48);
    const paperPadY = 50;
    const contentW = W - outerPad * 2 - paperPadX * 2;

    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    const titleSize = W <= 620 ? 34 : 40;
    const titleLh = W <= 620 ? 48 : 56;
    mctx.font = '700 ' + titleSize + 'px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    const titleLines = wrapCanvasText(mctx, doc.title || tr('shareUntitled', null, 'Untitled'), contentW);
    const titleBlockH = titleLines.length * titleLh + 26;
    const blocks = parseMarkdownBlocks(doc.markdown || '');
    const laidOut = layoutBlocks(mctx, blocks, contentW);
    const pagerFooterH = mode === 'cards' ? 42 : 0;

    function drawCard(pageItems, pageIdx, totalPages, fixedH) {
      const bodyH = pageItems.reduce(function (s, it) { return s + it.height; }, 0);
      const headerH = pageIdx === 0 ? (titleBlockH + 20) : 12;
      const calcH = Math.max(460, outerPad * 2 + paperPadY * 2 + headerH + bodyH + pagerFooterH);
      const H = fixedH || Math.min(calcH, 12000);

      const canvas = document.createElement('canvas');
      canvas.width = W * DPR;
      canvas.height = H * DPR;
      const ctx = canvas.getContext('2d');
      ctx.scale(DPR, DPR);

      ctx.fillStyle = th.outerBg;
      ctx.fillRect(0, 0, W, H);

      if (themeKey === 'mono') {
        ctx.fillStyle = 'rgba(20, 20, 19, 0.055)';
        for (let gy = 18; gy < H; gy += 24) {
          for (let gx = 18; gx < W; gx += 24) {
            ctx.fillRect(gx, gy, 1.5, 1.5);
          }
        }
      }

      const px = outerPad, py = outerPad, pw = W - outerPad * 2, ph = H - outerPad * 2;
      ctx.save();
      ctx.shadowColor = themeKey === 'dark' ? 'rgba(0,0,0,0.45)' : 'rgba(16,24,20,0.07)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      roundRectPath(ctx, px, py, pw, ph, 24);
      ctx.fillStyle = th.paperBg;
      ctx.fill();
      ctx.restore();

      roundRectPath(ctx, px, py, pw, ph, 24);
      ctx.strokeStyle = th.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      let curY = py + paperPadY;
      const startX = px + paperPadX;

      if (pageIdx === 0) {
        ctx.font = '700 ' + titleSize + 'px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillStyle = th.text;
        ctx.textBaseline = 'top';
        titleLines.forEach(function (ln) {
          ctx.fillText(ln, startX, curY);
          curY += titleLh;
        });
        curY += 12;
        ctx.fillStyle = th.accent;
        ctx.fillRect(startX, curY, 44, 3);
        curY += 26;
      }

      const maxContentY = py + ph - paperPadY - pagerFooterH;
      pageItems.forEach(function (it) {
        if (curY > maxContentY) return;
        curY += it.padTop;

        if (it.type === 'hr') {
          ctx.fillStyle = th.border;
          ctx.fillRect(startX, curY, contentW, 1.5);
          curY += 2 + it.padBottom;
          return;
        }

        if (it.type === 'table') {
          const tTop = curY;
          const totalW = it.colW * it.colCount;
          roundRectPath(ctx, startX, tTop, totalW, it.tableH, 10);
          ctx.save();
          ctx.clip();
          // Header background
          ctx.fillStyle = th.quoteBg;
          ctx.fillRect(startX, tTop, totalW, it.headH);
          // Zebra rows
          let ry = tTop + it.headH;
          it.laidRows.forEach(function (rowObj, rIdx) {
            if (rIdx % 2 === 1) {
              ctx.fillStyle = themeKey === 'dark' ? 'rgba(255,255,255,0.025)' : 'rgba(20,20,19,0.02)';
              ctx.fillRect(startX, ry, totalW, rowObj.height);
            }
            ry += rowObj.height;
          });
          ctx.restore();

          // Table outer border
          roundRectPath(ctx, startX, tTop, totalW, it.tableH, 10);
          ctx.strokeStyle = th.border;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Draw header cells
          for (let c = 0; c < it.colCount; c++) {
            const cx = startX + c * it.colW;
            if (c > 0) {
              ctx.beginPath();
              ctx.moveTo(cx, tTop);
              ctx.lineTo(cx, tTop + it.tableH);
              ctx.strokeStyle = th.border;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            let ty = tTop + it.cellPadY;
            it.laidHeaders[c].forEach(function (lnRuns) {
              drawStyledLine(ctx, lnRuns, cx + it.cellPadX, ty, it.cellLh, it.headFontCfg, th, th.text);
              ty += it.cellLh;
            });
          }

          // Draw body rows
          let rowY = tTop + it.headH;
          it.laidRows.forEach(function (rowObj) {
            ctx.beginPath();
            ctx.moveTo(startX, rowY);
            ctx.lineTo(startX + totalW, rowY);
            ctx.strokeStyle = th.border;
            ctx.lineWidth = 1;
            ctx.stroke();

            for (let c = 0; c < it.colCount; c++) {
              const cx = startX + c * it.colW;
              let ty = rowY + it.cellPadY;
              rowObj.cells[c].forEach(function (lnRuns) {
                drawStyledLine(ctx, lnRuns, cx + it.cellPadX, ty, it.cellLh, it.cellFontCfg, th, th.textSub);
                ty += it.cellLh;
              });
            }
            rowY += rowObj.height;
          });

          curY += it.tableH + it.padBottom;
          return;
        }

        if (it.type === 'quote') {
          const qh = it.styledLines.length * it.lh + 22;
          roundRectPath(ctx, startX, curY, contentW, qh, 12);
          ctx.fillStyle = th.quoteBg;
          ctx.fill();
          ctx.fillStyle = th.accent;
          ctx.fillRect(startX, curY, 4, qh);
          let ty = curY + 12;
          it.styledLines.forEach(function (lnRuns) {
            drawStyledLine(ctx, lnRuns, startX + it.indent, ty, it.lh, it.fontCfg, th, th.textSub);
            ty += it.lh;
          });
          curY += qh + it.padBottom;
          return;
        }

        if (it.type === 'code') {
          const ch = it.langBarH + it.lines.length * it.lh + 24;
          roundRectPath(ctx, startX, curY, contentW, ch, 12);
          ctx.fillStyle = '#151a22';
          ctx.fill();
          let ty = curY + 12;
          if (it.lang) {
            ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = '#8b949e';
            ctx.textBaseline = 'top';
            ctx.fillText(it.lang.toUpperCase(), startX + it.indent, ty);
            ty += it.langBarH;
          }
          ctx.font = it.font;
          ctx.fillStyle = '#e6edf3';
          ctx.textBaseline = 'top';
          it.lines.forEach(function (ln) { ctx.fillText(ln, startX + it.indent, ty); ty += it.lh; });
          curY += ch + it.padBottom;
          return;
        }

        const isHeading = (it.type === 'h1' || it.type === 'h2' || it.type === 'h3' || it.type === 'h4');
        const baseCol = isHeading ? th.text : th.textSub;
        if (it.type === 'li' && it.marker) {
          ctx.font = '600 ' + it.fontCfg.size + 'px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
          ctx.fillStyle = it.checked ? th.accent : th.textMuted;
          ctx.textBaseline = 'top';
          ctx.fillText(it.marker, startX + it.indent, curY + Math.round((it.lh - it.fontCfg.size) * 0.42));
        }
        it.styledLines.forEach(function (lnRuns) {
          if (curY + it.lh <= maxContentY + 12) {
            drawStyledLine(ctx, lnRuns, startX + it.indent + it.markerW, curY, it.lh, it.fontCfg, th, baseCol);
          }
          curY += it.lh;
        });
        curY += it.padBottom;
      });

      if (totalPages > 1) {
        const fy = py + ph - paperPadY + 10;
        ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillStyle = th.textMuted;
        ctx.textBaseline = 'middle';
        const pgTxt = (pageIdx + 1) + ' / ' + totalPages;
        const rw = ctx.measureText(pgTxt).width;
        ctx.fillText(pgTxt, startX + contentW - rw, fy);
      }

      return canvas;
    }

    if (mode === 'cards') {
      const CARD_H = Math.round(W * 4 / 3);
      const pages = [];
      let curPage = [];
      let usedH = 0;
      const availFirst = CARD_H - outerPad * 2 - paperPadY * 2 - (titleBlockH + 20) - pagerFooterH;
      const availNext = CARD_H - outerPad * 2 - paperPadY * 2 - 12 - pagerFooterH;

      laidOut.forEach(function (it) {
        const limit = pages.length === 0 ? availFirst : availNext;
        if (curPage.length > 0 && usedH + it.height > limit) {
          pages.push(curPage);
          curPage = [it];
          usedH = it.height;
        } else {
          curPage.push(it);
          usedH += it.height;
        }
      });
      if (curPage.length || pages.length === 0) pages.push(curPage);
      return pages.slice(0, 12).map(function (pg, idx) {
        return drawCard(pg, idx, Math.min(pages.length, 12), CARD_H);
      });
    }

    return [drawCard(laidOut, 0, 1, 0)];
  }

  function markdownToInlineStyledHtml(title, md) {
    const blocks = parseMarkdownBlocks(md);
    const parts = [];
    if (title) {
      parts.push('<h1 style="font-size:24px;font-weight:700;line-height:1.35;color:#141413;margin:0 0 18px;">' + escHtml(title) + '</h1>');
    }
    blocks.forEach(function (b) {
      if (b.type === 'hr') {
        parts.push('<hr style="border:none;border-top:1px solid rgba(20,20,19,0.12);margin:18px 0;" />');
      } else if (b.type === 'table') {
        const ths = (b.headers || []).map(function (c) { return '<th style="border:1px solid #ddd;padding:7px 10px;background:#f5f5f2;text-align:left;font-weight:600;">' + renderInlineMdHtml(c) + '</th>'; }).join('');
        const trs = (b.rows || []).map(function (r) {
          return '<tr>' + (b.headers || []).map(function (_, ci) {
            return '<td style="border:1px solid #ddd;padding:7px 10px;">' + renderInlineMdHtml(r[ci] || '') + '</td>';
          }).join('') + '</tr>';
        }).join('');
        parts.push('<table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:14px;"><thead><tr>' + ths + '</tr></thead><tbody>' + trs + '</tbody></table>');
      } else if (b.type === 'h1' || b.type === 'h2') {
        parts.push('<h2 style="font-size:19px;font-weight:700;line-height:1.4;color:#141413;margin:24px 0 10px;">' + renderInlineMdHtml(b.text) + '</h2>');
      } else if (b.type === 'h3' || b.type === 'h4') {
        parts.push('<h3 style="font-size:16.5px;font-weight:600;line-height:1.45;color:#141413;margin:18px 0 8px;">' + renderInlineMdHtml(b.text) + '</h3>');
      } else if (b.type === 'quote') {
        parts.push('<blockquote style="margin:16px 0;padding:10px 14px;border-left:3px solid #0b7f58;background:#f2f8f5;color:#3d5349;font-size:15px;line-height:1.75;border-radius:0 8px 8px 0;">' + renderInlineMdHtml(b.text).replace(/\n/g, '<br/>') + '</blockquote>');
      } else if (b.type === 'code') {
        parts.push('<pre style="margin:14px 0;padding:12px 14px;background:#151a22;color:#e6edf3;border-radius:10px;font-family:Menlo,Consolas,monospace;font-size:13px;line-height:1.6;overflow-x:auto;"><code>' + escHtml(b.text) + '</code></pre>');
      } else if (b.type === 'li') {
        const padL = 6 + (b.level || 0) * 16;
        parts.push('<p style="margin:0 0 8px;padding-left:' + padL + 'px;font-size:15.5px;line-height:1.8;color:#2c2c2a;">' + escHtml(b.marker ? (b.marker + ' ') : '• ') + renderInlineMdHtml(b.text) + '</p>');
      } else {
        parts.push('<p style="margin:0 0 14px;font-size:15.5px;line-height:1.82;color:#2c2c2a;">' + renderInlineMdHtml(b.text) + '</p>');
      }
    });
    return '<section style="font-family:-apple-system,BlinkMacSystemFont,\'PingFang SC\',sans-serif;">' + parts.join('') + '</section>';
  }

  async function copyRichTextToClipboard(title, md) {
    const htmlStr = markdownToInlineStyledHtml(title, md);
    const plainStr = (title ? title + '\n\n' : '') + String(md || '');
    if (navigator.clipboard && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
      try {
        const item = new ClipboardItem({
          'text/html': new Blob([htmlStr], { type: 'text/html' }),
          'text/plain': new Blob([plainStr], { type: 'text/plain' })
        });
        await navigator.clipboard.write([item]);
        return true;
      } catch (_) {}
    }
    const tmp = document.createElement('div');
    tmp.style.position = 'fixed';
    tmp.style.left = '-9999px';
    tmp.innerHTML = htmlStr;
    document.body.appendChild(tmp);
    const range = document.createRange();
    range.selectNodeContents(tmp);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) {}
    sel.removeAllRanges();
    tmp.remove();
    return ok;
  }

  function bytesToB64u(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function encryptDocPayload(payloadObj) {
    const keyBytes = new Uint8Array(32);
    const ivBytes = new Uint8Array(12);
    crypto.getRandomValues(keyBytes);
    crypto.getRandomValues(ivBytes);
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt']);
    const dataBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
    const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivBytes }, key, dataBytes);
    return {
      keyB64u: bytesToB64u(keyBytes),
      ivB64u: bytesToB64u(ivBytes),
      ciphertextB64u: bytesToB64u(new Uint8Array(ctBuf))
    };
  }

  async function createWebShareLink(doc, isEncrypted, themeKey) {
    const e2eeAllowed = (typeof AyuniShareConfig !== 'undefined' && typeof AyuniShareConfig.isE2eeLinkEnabled === 'function')
      ? AyuniShareConfig.isE2eeLinkEnabled()
      : !!(globalScope.AYN_SHARE_CONFIG && globalScope.AYN_SHARE_CONFIG.e2eeLinkEnabled === true);
    if (isEncrypted && !e2eeAllowed) isEncrypted = false;
    const cfg = getCfg();
    const apiUrl = cfg.shareApiUrl || '/api/share';
    const ttlDays = Number(cfg.defaultExpireDays) || 7;
    const origin = (globalScope.location && /^https?:$/i.test(globalScope.location.protocol))
      ? globalScope.location.origin
      : 'https://ayniw.io';
    const curLang = (typeof globalScope.ayuniGetLangBucket === 'function') ? globalScope.ayuniGetLangBucket() : 'en';

    let bodyObj;
    let secretKey = '';
    if (isEncrypted) {
      if (!globalScope.crypto || !globalScope.crypto.subtle) {
        throw new Error(tr('shareNoCryptoErr', null, 'Web Crypto unavailable (HTTPS required)'));
      }
      const enc = await encryptDocPayload({
        title: doc.title || tr('shareUntitled', null, 'Untitled'),
        markdown: doc.markdown || '',
        theme: themeKey || 'mono',
        createdAt: Date.now()
      });
      secretKey = enc.keyB64u;
      bodyObj = {
        encrypted: true,
        ciphertext: enc.ciphertextB64u,
        iv: enc.ivB64u,
        theme: themeKey || 'mono',
        ttlDays: ttlDays
      };
    } else {
      bodyObj = {
        encrypted: false,
        title: doc.title || tr('shareUntitled', null, 'Untitled'),
        summary: extractSummary(doc.markdown || ''),
        markdown: doc.markdown || '',
        theme: themeKey || 'mono',
        ttlDays: ttlDays
      };
    }

    const payloadStr = JSON.stringify(bodyObj);
    const MAX_SHARE_BYTES = 2097152; // 2 MB
    const payloadBytes = (typeof TextEncoder !== 'undefined')
      ? new TextEncoder().encode(payloadStr).length
      : payloadStr.length;
    if (payloadBytes > MAX_SHARE_BYTES) {
      const mbStr = (payloadBytes / (1024 * 1024)).toFixed(2);
      const limMap = {
        'zh-CN': '分享内容过大（当前 ' + mbStr + ' MB，上限 2 MB），建议精简内嵌图片后重试',
        'zh-TW': '分享內容過大（目前 ' + mbStr + ' MB，上限 2 MB），建議精簡內嵌圖片後重試',
        'en': 'Content too large (' + mbStr + ' MB; limit is 2 MB). Try reducing embedded images.',
        'ja': '共有データが大きすぎます（現在 ' + mbStr + ' MB、上限 2 MB）。埋め込み画像を減らしてお試しください。',
        'ko': '공유 콘텐츠가 너무 큽니다(현재 ' + mbStr + ' MB, 제한 2 MB). 포함된 이미지를 줄인 후 다시 시도하세요.',
        'fr': 'Contenu trop volumineux (' + mbStr + ' Mo ; limite de 2 Mo). Réduisez les images intégrées.',
        'es': 'Contenido demasiado grande (' + mbStr + ' MB; límite de 2 MB). Reduce las imágenes incrustadas.'
      };
      throw new Error(limMap[curLang] || limMap['en']);
    }

    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payloadStr
    });
    let json = null;
    try { json = await resp.json(); } catch (_) {}
    if (!resp.ok || !json || !json.ok || !json.id) {
      const msg = (json && json.error) || tr('shareServiceUnavailable', { status: resp.status }, 'Share service unavailable');
      throw new Error(msg);
    }

    const url = isEncrypted
      ? (origin + (cfg.sharePagePath || '/share.html') + '?id=' + encodeURIComponent(json.id) + '&lang=' + encodeURIComponent(curLang) + '#k=' + secretKey)
      : (origin + '/s/' + encodeURIComponent(json.id) + '?lang=' + encodeURIComponent(curLang));

    return { url: url, id: json.id, expiresAt: json.expiresAt, ttlDays: json.ttlDays || ttlDays };
  }

  const AyuniSocialShare = {
    _doc: null,
    _tab: 'image',
    _imgMode: 'long',
    _theme: 'mono',
    _width: 'standard',
    _canvases: [],
    _slideIdx: 0,
    _renderToken: 0,
    _renderCacheKey: '',
    _linkMode: 'e2ee',
    _lastLink: '',

    open: function (doc) {
      const curTheme = document.documentElement.getAttribute('data-theme') || 'mono';
      this._doc = {
        title: String((doc && doc.title) || tr('shareUntitled', null, 'Untitled')).trim(),
        markdown: String((doc && doc.markdown) || '').trim()
      };
      if (!this._doc.markdown) {
        toast(tr('shareEmptyToast'), 'warn');
        return;
      }
      this._theme = THEMES[curTheme] ? curTheme : 'mono';
      this._tab = 'image';
      this._imgMode = 'long';
      this._width = this._width || 'standard';
      const _e2eeOn = (typeof AyuniShareConfig !== 'undefined' && typeof AyuniShareConfig.isE2eeLinkEnabled === 'function')
        ? AyuniShareConfig.isE2eeLinkEnabled()
        : !!(globalScope.AYN_SHARE_CONFIG && globalScope.AYN_SHARE_CONFIG.e2eeLinkEnabled === true);
      this._linkMode = _e2eeOn ? 'e2ee' : 'public';
      this._slideIdx = 0;
      this._renderToken++;
      this._renderCacheKey = '';
      this._canvases = [];
      this._lastLink = '';
      this.renderModal();
    },

    _escHandler: null,

    close: function () {
      const el = document.getElementById('ayuniShareOverlay');
      if (el) el.remove();
      this._renderToken++;
      if (this._escHandler) {
        window.removeEventListener('keydown', this._escHandler, true);
        this._escHandler = null;
      }
    },

    downloadCanvas: function (canvas, filename) {
      if (!canvas) return;
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    },

    _getRenderingLabel: function () {
      const lang = (typeof globalScope.ayuniGetLangBucket === 'function') ? globalScope.ayuniGetLangBucket() : 'en';
      const map = {
        'zh-CN': '正在渲染排版…',
        'zh-TW': '正在渲染排版…',
        'en': 'Rendering preview…',
        'ja': 'プレビューを描画中…',
        'ko': '미리보기 렌더링 중…',
        'fr': 'Rendu de l’aperçu…',
        'es': 'Renderizando vista previa…'
      };
      return map[lang] || map['en'];
    },

    _setPreviewLoading: function (isLoading) {
      const mask = document.getElementById('shPreviewLoadingMask');
      const dlAllBtn = document.getElementById('shDownloadAllBtn');
      if (mask) {
        mask.classList.toggle('hidden', !isLoading);
        mask.setAttribute('aria-hidden', isLoading ? 'false' : 'true');
      }
      if (dlAllBtn) dlAllBtn.disabled = !!isLoading;
    },

    _paintActiveSlide: function () {
      const host = document.getElementById('shImgPreviewHost');
      const pager = document.getElementById('shCardPager');
      const dlAllBtn = document.getElementById('shDownloadAllBtn');
      if (!host) return;
      if (this._slideIdx >= this._canvases.length) this._slideIdx = 0;
      host.innerHTML = '';
      const activeCanvas = this._canvases[this._slideIdx];
      if (activeCanvas) {
        activeCanvas.className = 'sh-preview-canvas';
        host.appendChild(activeCanvas);
      }
      if (pager) {
        if (this._canvases.length > 1) {
          pager.classList.remove('hidden');
          pager.innerHTML =
            '<button type="button" class="btn-ghost sh-pg-btn" id="shPrevSlide">' + escHtml(tr('sharePrevSlide')) + '</button>' +
            '<span class="sh-pg-info">' + (this._slideIdx + 1) + ' / ' + this._canvases.length + '</span>' +
            '<button type="button" class="btn-ghost sh-pg-btn" id="shNextSlide">' + escHtml(tr('shareNextSlide')) + '</button>';
          const self = this;
          document.getElementById('shPrevSlide').addEventListener('click', function () {
            self._slideIdx = (self._slideIdx - 1 + self._canvases.length) % self._canvases.length;
            self._paintActiveSlide();
          });
          document.getElementById('shNextSlide').addEventListener('click', function () {
            self._slideIdx = (self._slideIdx + 1) % self._canvases.length;
            self._paintActiveSlide();
          });
        } else {
          pager.classList.add('hidden');
        }
      }
      if (dlAllBtn) {
        dlAllBtn.textContent = this._canvases.length > 1
          ? tr('shareDownloadAllBtn', { n: this._canvases.length })
          : tr('shareDownloadLongBtn');
      }
    },

    refreshImagePreview: function (forceRerender) {
      const self = this;
      const host = document.getElementById('shImgPreviewHost');
      if (!host) return;

      const cacheKey = [this._imgMode, this._theme, this._width].join('|');
      if (!forceRerender && this._renderCacheKey === cacheKey && this._canvases.length > 0) {
        this._paintActiveSlide();
        this._setPreviewLoading(false);
        return;
      }

      const token = ++this._renderToken;
      this._setPreviewLoading(true);

      const schedule = typeof requestAnimationFrame === 'function'
        ? function (cb) { requestAnimationFrame(function () { requestAnimationFrame(cb); }); }
        : function (cb) { setTimeout(cb, 24); };

      schedule(function () {
        if (token !== self._renderToken || !document.getElementById('shImgPreviewHost')) return;
        try {
          self._canvases = renderArticleToCanvases(self._doc, self._imgMode, self._theme, self._width);
          self._renderCacheKey = cacheKey;
          self._paintActiveSlide();
        } finally {
          if (token === self._renderToken) {
            self._setPreviewLoading(false);
          }
        }
      });
    },

    renderModal: function () {
      const self = this;
      this.close();
      const socialEnabled = (typeof AyuniShareConfig === 'undefined') ? true : AyuniShareConfig.isSocialMediaEnabled();
      const e2eeEnabled = (typeof AyuniShareConfig !== 'undefined' && typeof AyuniShareConfig.isE2eeLinkEnabled === 'function')
        ? AyuniShareConfig.isE2eeLinkEnabled()
        : !!(globalScope.AYN_SHARE_CONFIG && globalScope.AYN_SHARE_CONFIG.e2eeLinkEnabled === true);
      if (!e2eeEnabled) this._linkMode = 'public';
      const enabledPlatforms = (typeof AyuniShareConfig === 'undefined')
        ? ['x', 'linkedin', 'weibo']
        : AyuniShareConfig.getEnabledPlatforms();
      const platformLabels = {
        x: tr('shareIntentX'),
        linkedin: tr('shareIntentLinkedin'),
        weibo: tr('shareIntentWeibo')
      };
      const intentsHtml = enabledPlatforms.length
        ? ('<div class="us-share-intents">' + enabledPlatforms.map(function (pid) {
            return '<button type="button" class="btn-ghost" data-intent="' + pid + '">' + escHtml(platformLabels[pid] || pid) + '</button>';
          }).join('') + '</div>')
        : '';

      const overlay = document.createElement('div');
      overlay.id = 'ayuniShareOverlay';
      overlay.className = 'us-share-overlay';
      overlay.style.zIndex = '2147483642';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.innerHTML =
        '<div class="us-share-dialog glass-panel">' +
          '<div class="us-share-head">' +
            '<div class="us-share-title-wrap">' +
              '<span class="us-brand-mark ayn-pure-mark" aria-hidden="true">' +
                '<svg width="20" height="20" viewBox="0 0 128 128" fill="none"><path d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="currentColor" stroke-width="9.74" stroke-linecap="round"/><ellipse cx="43.44" cy="86.72" rx="5.51" ry="10.03" transform="rotate(-13.5 43.44 86.72)" fill="currentColor"/><ellipse cx="77.77" cy="86.72" rx="5.51" ry="10.03" transform="rotate(13.5 77.77 86.72)" fill="currentColor"/></svg>' +
              '</span>' +
              '<span>' + escHtml(socialEnabled ? tr('shareModalTitle') : tr('shareBtnLabel')) + '</span>' +
            '</div>' +
            '<button type="button" id="shCloseBtn" class="icon-action-btn" aria-label="' + escHtml(tr('shareCloseAria')) + '">×</button>' +
          '</div>' +

          (socialEnabled
            ? ('<div class="us-share-tabs">' +
                '<button type="button" class="us-share-tab is-active" data-sh-tab="image">' + escHtml(tr('shareTabImage')) + '</button>' +
                '<button type="button" class="us-share-tab" data-sh-tab="link">' + escHtml(tr('shareTabLink')) + '</button>' +
              '</div>')
            : '') +

          '<div class="us-share-body">' +
            '<div id="shPaneImage" class="us-share-pane">' +
              '<div class="us-share-toolbar">' +
                '<div class="us-share-seg" id="shModeSeg">' +
                  '<button type="button" class="us-share-chip is-active" data-mode="long" data-tip="' + escHtml(tr('shareModeLong')) + '" aria-label="' + escHtml(tr('shareModeLong')) + '" style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:28px;padding:0;">' +
                    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="9" y1="7" x2="15" y2="7"/><line x1="9" y1="11" x2="15" y2="11"/><line x1="9" y1="15" x2="13" y2="15"/></svg>' +
                  '</button>' +
                  '<button type="button" class="us-share-chip" data-mode="cards" data-tip="' + escHtml(tr('shareModeCards')) + '" aria-label="' + escHtml(tr('shareModeCards')) + '" style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:28px;padding:0;">' +
                    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="12" height="16" rx="2"/><path d="M18 6h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1"/></svg>' +
                  '</button>' +
                '</div>' +
                '<div class="us-share-seg" id="shWidthSeg" aria-label="' + escHtml(tr('shareWidthLabel', null, 'Reading Width')) + '">' +
                  '<button type="button" class="us-share-chip' + (this._width === 'compact' ? ' is-active' : '') + '" data-w="compact">' + escHtml(tr('shareWidthCompact', null, 'Compact')) + '</button>' +
                  '<button type="button" class="us-share-chip' + (this._width === 'standard' ? ' is-active' : '') + '" data-w="standard">' + escHtml(tr('shareWidthStandard', null, 'Standard')) + '</button>' +
                  '<button type="button" class="us-share-chip' + (this._width === 'wide' ? ' is-active' : '') + '" data-w="wide">' + escHtml(tr('shareWidthWide', null, 'Wide')) + '</button>' +
                '</div>' +
                '<div class="us-share-seg" id="shThemeSeg">' +
                  '<button type="button" class="us-share-chip' + (this._theme === 'mono' ? ' is-active' : '') + '" data-th="mono" data-tip="' + escHtml(tr('shareThemeMono')) + '" aria-label="' + escHtml(tr('shareThemeMono')) + '" style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:28px;padding:0;">' +
                    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>' +
                  '</button>' +
                  '<button type="button" class="us-share-chip' + (this._theme === 'dark' ? ' is-active' : '') + '" data-th="dark" data-tip="' + escHtml(tr('shareThemeDark')) + '" aria-label="' + escHtml(tr('shareThemeDark')) + '" style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:28px;padding:0;">' +
                    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>' +
                  '</button>' +
                '</div>' +
              '</div>' +
              '<div class="us-share-preview-stage">' +
                '<div id="shImgPreviewHost" class="us-share-preview-box"></div>' +
                '<div id="shPreviewLoadingMask" class="us-share-loading-mask hidden" role="status" aria-live="polite" aria-hidden="true">' +
                  '<div class="us-share-loading-pill">' +
                    '<span class="us-share-spinner" aria-hidden="true"></span>' +
                    '<span>' + escHtml(this._getRenderingLabel()) + '</span>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div id="shCardPager" class="us-share-pager hidden"></div>' +
              '<div class="us-share-actions">' +
                '<button type="button" id="shCopyRichBtn" class="btn-ghost">' + escHtml(tr('shareCopyRichBtn')) + '</button>' +
                '<button type="button" id="shDownloadAllBtn" class="btn-primary">' + escHtml(tr('shareDownloadLongBtn')) + '</button>' +
              '</div>' +
            '</div>' +

            (socialEnabled
              ? ('<div id="shPaneLink" class="us-share-pane hidden">' +
                  '<div class="us-share-link-modes" id="shLinkModeSeg"' + (e2eeEnabled ? '' : ' style="grid-template-columns:1fr;"') + '>' +
                    (e2eeEnabled
                      ? ('<button type="button" class="us-share-mode-card' + (this._linkMode === 'e2ee' ? ' is-active' : '') + '" data-lm="e2ee">' +
                          '<strong class="us-share-mode-title">' +
                            '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>' +
                            '<span>' + escHtml(tr('shareLinkE2eeTitle').replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF]+\s*/u, '')) + '</span>' +
                          '</strong>' +
                          '<span>' + escHtml(tr('shareLinkE2eeDesc')) + '</span>' +
                        '</button>')
                      : '') +
                    '<button type="button" class="us-share-mode-card' + (this._linkMode === 'public' ? ' is-active' : '') + '" data-lm="public">' +
                      '<strong class="us-share-mode-title">' +
                        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>' +
                        '<span>' + escHtml(tr('shareLinkPublicTitle').replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF]+\s*/u, '')) + '</span>' +
                      '</strong>' +
                      '<span>' + escHtml(tr('shareLinkPublicDesc')) + '</span>' +
                    '</button>' +
                  '</div>' +

                  '<div class="us-share-gen-row">' +
                    '<button type="button" id="shGenLinkBtn" class="btn-primary" style="width:100%;">' + escHtml(tr('shareGenLinkBtn')) + '</button>' +
                  '</div>' +
                  '<div id="shLinkResultBox" class="us-share-link-result hidden">' +
                    '<div class="us-share-qr-wrap"><canvas id="shQrCanvas"></canvas></div>' +
                    '<div class="us-share-url-row">' +
                      '<input id="shUrlInput" type="text" readonly class="field-input" />' +
                      '<button type="button" id="shCopyUrlBtn" class="btn-ghost">' + escHtml(tr('shareCopyUrlBtn')) + '</button>' +
                    '</div>' +
                    intentsHtml +
                  '</div>' +
                  '<div id="shLinkErrorBox" class="us-share-err hidden"></div>' +
                '</div>')
              : '') +
          '</div>' +
        '</div>';

      overlay.addEventListener('click', function (ev) {
        if (ev.target === overlay) self.close();
      });
      document.body.appendChild(overlay);

      this._escHandler = function (ev) {
        if (ev.key === 'Escape' && document.getElementById('ayuniShareOverlay')) {
          ev.preventDefault();
          ev.stopPropagation();
          self.close();
        }
      };
      window.addEventListener('keydown', this._escHandler, true);

      document.getElementById('shCloseBtn').addEventListener('click', function () { self.close(); });

      overlay.querySelectorAll('[data-sh-tab]').forEach(function (tb) {
        tb.addEventListener('click', function () {
          self._tab = tb.getAttribute('data-sh-tab');
          overlay.querySelectorAll('[data-sh-tab]').forEach(function (b) { b.classList.toggle('is-active', b === tb); });
          const pImg = document.getElementById('shPaneImage');
          const pLink = document.getElementById('shPaneLink');
          if (pImg) pImg.classList.toggle('hidden', self._tab !== 'image');
          if (pLink) pLink.classList.toggle('hidden', self._tab !== 'link');
        });
      });

      overlay.querySelectorAll('#shModeSeg button').forEach(function (b) {
        b.addEventListener('click', function () {
          self._imgMode = b.getAttribute('data-mode');
          self._slideIdx = 0;
          overlay.querySelectorAll('#shModeSeg button').forEach(function (x) { x.classList.toggle('is-active', x === b); });
          self.refreshImagePreview();
        });
      });
      overlay.querySelectorAll('#shThemeSeg button').forEach(function (b) {
        b.addEventListener('click', function () {
          self._theme = b.getAttribute('data-th');
          overlay.querySelectorAll('#shThemeSeg button').forEach(function (x) { x.classList.toggle('is-active', x === b); });
          self.refreshImagePreview();
        });
      });
      overlay.querySelectorAll('#shWidthSeg button').forEach(function (b) {
        b.addEventListener('click', function () {
          const nextW = b.getAttribute('data-w') || 'standard';
          self._width = WIDTH_PRESETS[nextW] ? nextW : 'standard';
          overlay.querySelectorAll('#shWidthSeg button').forEach(function (x) {
            x.classList.toggle('is-active', x.getAttribute('data-w') === self._width);
          });
          self._slideIdx = 0;
          self.refreshImagePreview();
        });
      });

      document.getElementById('shCopyRichBtn').addEventListener('click', function () {
        copyRichTextToClipboard(self._doc.title, self._doc.markdown).then(function (ok) {
          toast(ok ? tr('shareRichCopiedToast') : tr('shareCopyFailToast'), ok ? 'success' : 'warn');
        });
      });

      document.getElementById('shDownloadAllBtn').addEventListener('click', function () {
        const slug = (self._doc.title || 'article').replace(/[\\/:*?"<>|]/g, '').slice(0, 24) || 'article';
        if (self._canvases.length <= 1) {
          self.downloadCanvas(self._canvases[0], slug + '.png');
          toast(tr('shareImgSavedToast'), 'success');
        } else {
          self._canvases.forEach(function (cv, idx) {
            setTimeout(function () {
              self.downloadCanvas(cv, slug + '-' + (idx + 1) + '.png');
            }, idx * 240);
          });
          toast(tr('shareCardsSavedToast', { n: self._canvases.length }), 'success');
        }
      });

      overlay.querySelectorAll('#shLinkModeSeg button').forEach(function (b) {
        b.addEventListener('click', function () {
          self._linkMode = b.getAttribute('data-lm');
          overlay.querySelectorAll('#shLinkModeSeg button').forEach(function (x) { x.classList.toggle('is-active', x === b); });
          document.getElementById('shLinkResultBox').classList.add('hidden');
          document.getElementById('shLinkErrorBox').classList.add('hidden');
        });
      });

      const genBtn = document.getElementById('shGenLinkBtn');
      if (genBtn) {
        genBtn.addEventListener('click', function () {
          const errBox = document.getElementById('shLinkErrorBox');
          const resBox = document.getElementById('shLinkResultBox');
          errBox.classList.add('hidden');
          genBtn.disabled = true;
          genBtn.textContent = self._linkMode === 'e2ee' ? tr('shareGenEncrypting') : tr('shareGenUploading');

          createWebShareLink(self._doc, self._linkMode === 'e2ee', self._theme)
            .then(function (res) {
              self._lastLink = res.url;
              const inp = document.getElementById('shUrlInput');
              if (inp) inp.value = res.url;
              MiniQR.drawToCanvas(document.getElementById('shQrCanvas'), res.url, 184);
              resBox.classList.remove('hidden');
              toast(tr('shareLinkReadyToast', { d: res.ttlDays }), 'success');
            })
            .catch(function (err) {
              errBox.textContent = (err && err.message) || tr('shareGenFailErr');
              errBox.classList.remove('hidden');
            })
            .finally(function () {
              genBtn.disabled = false;
              genBtn.textContent = tr('shareRegenLinkBtn');
            });
        });
      }

      const copyUrlBtn = document.getElementById('shCopyUrlBtn');
      if (copyUrlBtn) {
        copyUrlBtn.addEventListener('click', function () {
          if (!self._lastLink) return;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(self._lastLink).then(function () {
              toast(tr('shareLinkCopiedToast'), 'success');
            }).catch(function () {});
          }
        });
      }

      overlay.querySelectorAll('[data-intent]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!self._lastLink) return;
          const kind = b.getAttribute('data-intent');
          const t = encodeURIComponent(self._doc.title || 'Ayuni');
          const u = encodeURIComponent(self._lastLink);
          let target = '';
          if (kind === 'x') target = 'https://x.com/intent/tweet?text=' + t + '&url=' + u;
          else if (kind === 'linkedin') target = 'https://www.linkedin.com/sharing/share-offsite/?url=' + u;
          else if (kind === 'weibo') target = 'https://service.weibo.com/share/share.php?title=' + t + '&url=' + u;
          if (target) globalScope.open(target, '_blank', 'noopener,noreferrer');
        });
      });

      this.refreshImagePreview();
    }
  };

  globalScope.AyuniSocialShare = AyuniSocialShare;
})(window);
