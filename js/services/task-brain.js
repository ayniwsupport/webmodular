'use strict';

/* ============================================================================
       * 10.5 单线程后台任务大脑（纯网页抓取 + 当前模型总结 + 持久化断点续跑）
       * ============================================================================ */

      /* ============================================================================
       * 10.6 纯本地 PDF 文本提取器（零外部依赖，兼容 FlateDecode 流与文本操作符）
       * ============================================================================ */
      const LocalPdfParser = {
        decodePdfString: function (bytes) {
          if (!bytes || !bytes.length) return '';
          if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
            let out = '';
            for (let i = 2; i + 1 < bytes.length; i += 2) {
              const code = (bytes[i] << 8) | bytes[i + 1];
              if (code >= 0x20 || code === 0x0a || code === 0x0d) {
                out += String.fromCharCode(code);
              }
            }
            return out;
          }
          let s = '';
          for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            if (b === 10 || b === 13 || (b >= 32 && b <= 126) || b >= 160) {
              s += String.fromCharCode(b);
            }
          }
          return s;
        },

        inflateDeflate: async function (rawBytes) {
          if (typeof DecompressionStream === 'undefined' || !rawBytes || !rawBytes.length) return null;
          const tryModes = ['deflate', 'deflate-raw'];
          for (let m = 0; m < tryModes.length; m++) {
            try {
              const ds = new DecompressionStream(tryModes[m]);
              const writer = ds.writable.getWriter();
              writer.write(rawBytes);
              writer.close();
              const buf = await new Response(ds.readable).arrayBuffer();
              if (buf && buf.byteLength > 0) return new Uint8Array(buf);
            } catch (e) { /* 尝试下一种 deflate 封装 */ }
          }
          return null;
        },

        decodeUtf16BeHex: function (hexStr) {
          const cleanHex = String(hexStr || '').replace(/\s+/g, '');
          if (!cleanHex || cleanHex.length % 4 !== 0) return '';
          let out = '';
          for (let i = 0; i + 3 < cleanHex.length; i += 4) {
            const code = parseInt(cleanHex.slice(i, i + 4), 16);
            if (!isNaN(code) && code >= 0x20 && code !== 0xfeff) {
              out += String.fromCharCode(code);
            }
          }
          return out;
        },

        parseToUnicodeMaps: function (decodedStreamTexts) {
          const maps = [];
          for (let s = 0; s < decodedStreamTexts.length; s++) {
            const cmapText = decodedStreamTexts[s];
            if (!cmapText || cmapText.indexOf('beginbfchar') === -1 && cmapText.indexOf('beginbfrange') === -1) {
              continue;
            }
            const map = new Map();
            // 1) beginbfchar: <srcHex> <dstHex>
            const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g;
            let bm;
            while ((bm = bfcharRe.exec(cmapText)) !== null) {
              const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
              let pm;
              while ((pm = pairRe.exec(bm[1])) !== null) {
                const k = pm[1].toUpperCase().padStart(4, '0');
                const v = this.decodeUtf16BeHex(pm[2]);
                if (v) map.set(k, v);
              }
            }
            // 2) beginbfrange: <startHex> <endHex> <dstHex或[...]>
            const bfrangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
            let rm;
            while ((rm = bfrangeRe.exec(cmapText)) !== null) {
              const block = rm[1];
              const rangeRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([\s\S]*?)\])/g;
              let rmatch;
              while ((rmatch = rangeRe.exec(block)) !== null) {
                const startCode = parseInt(rmatch[1], 16);
                const endCode = parseInt(rmatch[2], 16);
                const width = Math.max(4, rmatch[1].length);
                if (isNaN(startCode) || isNaN(endCode) || endCode - startCode > 2000) continue;
                if (rmatch[3]) {
                  let baseDst = parseInt(rmatch[3], 16);
                  for (let c = startCode; c <= endCode; c++) {
                    const k = c.toString(16).toUpperCase().padStart(width, '0');
                    const dstHex = (baseDst + (c - startCode)).toString(16).toUpperCase().padStart(4, '0');
                    const v = this.decodeUtf16BeHex(dstHex);
                    if (v) map.set(k, v);
                  }
                } else if (rmatch[4]) {
                  const arrHex = rmatch[4].match(/<([0-9A-Fa-f]+)>/g) || [];
                  for (let idx = 0; idx < arrHex.length && (startCode + idx) <= endCode; idx++) {
                    const k = (startCode + idx).toString(16).toUpperCase().padStart(width, '0');
                    const v = this.decodeUtf16BeHex(arrHex[idx].slice(1, -1));
                    if (v) map.set(k, v);
                  }
                }
              }
            }
            if (map.size > 0) maps.push(map);
          }
          return maps;
        },

        decodeHexWithCmaps: function (hexRaw, cmaps) {
          const cleanHex = String(hexRaw || '').replace(/\s+/g, '').toUpperCase();
          if (!cleanHex || cleanHex.length < 2) return '';
          if (Array.isArray(cmaps) && cmaps.length > 0 && cleanHex.length >= 4 && cleanHex.length % 4 === 0) {
            let mapped = '';
            let hits = 0;
            for (let i = 0; i + 3 < cleanHex.length; i += 4) {
              const codeKey = cleanHex.slice(i, i + 4);
              let ch = '';
              for (let m = 0; m < cmaps.length; m++) {
                if (cmaps[m].has(codeKey)) {
                  ch = cmaps[m].get(codeKey);
                  break;
                }
              }
              if (ch) {
                mapped += ch;
                hits++;
              }
            }
            if (hits > 0 && /[\u4e00-\u9fffA-Za-z0-9]/.test(mapped)) {
              return mapped;
            }
          }
          if (cleanHex.length >= 4 && cleanHex.length % 2 === 0) {
            const b = new Uint8Array(cleanHex.length / 2);
            for (let h = 0; h < cleanHex.length; h += 2) {
              b[h / 2] = parseInt(cleanHex.slice(h, h + 2), 16);
            }
            const decHex = this.decodePdfString(b).trim();
            if (decHex && /[\u4e00-\u9fffA-Za-z0-9]/.test(decHex)) return decHex;
          }
          return '';
        },

        extractFromContentStream: function (streamBytes, cmaps) {
          const text = this.decodePdfString(streamBytes);
          if (!text) return '';
          const chunks = [];
          const re = /\((?:\\.|[^\\)])*\)|<([0-9A-Fa-f\s]{2,})>/g;
          let m;
          let inTextBlock = false;
          const lines = text.split(/\r?\n/);
          for (let li = 0; li < lines.length; li++) {
            const line = lines[li].trim();
            if (line === 'BT') { inTextBlock = true; continue; }
            if (line === 'ET') {
              if (inTextBlock) chunks.push('\n');
              inTextBlock = false;
              continue;
            }
            if (!inTextBlock && !/(Tj|TJ|'|")\s*$/.test(line)) continue;
            re.lastIndex = 0;
            let lineParts = [];
            while ((m = re.exec(line)) !== null) {
              if (m[1] !== undefined) {
                const unesc = m[1]
                  .replace(/\\([\\()])/g, '$1')
                  .replace(/\\n/g, '\n')
                  .replace(/\\r/g, '\r')
                  .replace(/\\t/g, ' ');
                const b = new Uint8Array(unesc.length);
                for (let k = 0; k < unesc.length; k++) b[k] = unesc.charCodeAt(k) & 0xff;
                const dec = this.decodePdfString(b).trim();
                if (dec && !/^[-+]?\d+(?:\.\d+)?$/.test(dec)) lineParts.push(dec);
              } else if (m[2]) {
                const decHex = this.decodeHexWithCmaps(m[2], cmaps).trim();
                if (decHex && /[\u4e00-\u9fffA-Za-z0-9]/.test(decHex) && !/^[-+]?\d+(?:\.\d+)?$/.test(decHex)) {
                  lineParts.push(decHex);
                }
              }
            }
            if (lineParts.length) {
              chunks.push(lineParts.join(''));
              if (/(Td|TD|T\*|Tj|TJ)\s*$/.test(line)) chunks.push(' ');
            }
          }
          return chunks.join('');
        },

        extractWithPdfJs: async function (ab, fileName, fileSize, startedAt) {
          const pdfjsLib = window.pdfjsLib;
          if (!pdfjsLib || typeof pdfjsLib.getDocument !== 'function') {
            return null;
          }
          try {
            const isFileProto = window.location.protocol === 'file:';
            const cdnWorkerUrl = (window.AYN_CDN_ASSETS && window.AYN_CDN_ASSETS.pdfJsWorkerUrl)
              || (document.getElementById('aynPdfJsWorkerSrc') && document.getElementById('aynPdfJsWorkerSrc').href)
              || '';
            if (pdfjsLib.GlobalWorkerOptions && !isFileProto && cdnWorkerUrl) {
              pdfjsLib.GlobalWorkerOptions.workerSrc = cdnWorkerUrl;
            }
            const loadingTask = pdfjsLib.getDocument({
              data: ab.slice(0),
              disableWorker: isFileProto || !cdnWorkerUrl,
              useSystemFonts: true
            });
            const doc = await loadingTask.promise;
            const numPages = Number(doc && doc.numPages) || 0;
            const pageTexts = [];
            for (let p = 1; p <= numPages; p++) {
              const page = await doc.getPage(p);
              const tc = await page.getTextContent();
              const items = Array.isArray(tc && tc.items) ? tc.items : [];
              let lineBuf = '';
              let prevY = null;
              for (let k = 0; k < items.length; k++) {
                const it = items[k];
                if (!it || typeof it.str !== 'string') continue;
                const y = (Array.isArray(it.transform) && it.transform.length >= 6) ? it.transform[5] : null;
                if (prevY !== null && y !== null && Math.abs(y - prevY) > 4) {
                  lineBuf += '\n';
                } else if (lineBuf && !/\s$/.test(lineBuf) && !/^\s/.test(it.str)) {
                  lineBuf += ' ';
                }
                lineBuf += it.str;
                if (y !== null) prevY = y;
              }
              const pageClean = lineBuf.replace(/[ \t]+/g, ' ').trim();
              if (pageClean) pageTexts.push(pageClean);
            }
            const combined = pageTexts.join('\n\n').replace(/(\r?\n){3,}/g, '\n\n').trim();
            const rawLen = combined.length;
            const truncated = rawLen > 200000;
            const finalText = combined.slice(0, 200000);
            const elapsedMs = Math.round(performance.now() - startedAt);
            const preview = finalText.replace(/\s+/g, ' ').slice(0, 240);
            const diagMeta = {
              engine: 'pdfjs',
              file: fileName,
              bytes: fileSize,
              pages: numPages,
              extractedChars: rawLen,
              finalChars: finalText.length,
              truncated: truncated,
              elapsedMs: elapsedMs,
              preview: preview,
              rawSample: finalText.slice(0, 160)
            };
            console.log('[Ayn:PDF:Parse]', diagMeta);
            Logger.info('pdf', 'PDF 本地解析完成（pdf.js）', diagMeta);
            this.lastDebugInfo = diagMeta;
            return finalText;
          } catch (e) {
            Logger.warn('pdf', 'pdf.js 解析失败，回退内置流解析器', {
              file: fileName,
              error: e && e.message ? e.message : String(e)
            });
            return null;
          }
        },

        extractText: async function (file) {
          const startedAt = performance.now();
          const fileName = String((file && file.name) || 'document.pdf');
          const fileSize = Number(file && file.size) || 0;
          const ab = await file.arrayBuffer();
          const pdfjsText = await this.extractWithPdfJs(ab, fileName, fileSize, startedAt);
          if (pdfjsText && pdfjsText.trim().length > 0) {
            return pdfjsText;
          }
          const bytes = new Uint8Array(ab);
          const latin = new TextDecoder('latin1').decode(bytes);
          const pageMatches = latin.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
          const pageCount = pageMatches ? pageMatches.length : 0;
          const streamMarker = 'stream';
          const endStreamMarker = 'endstream';
          const decodedStreams = [];

          let pos = 0;
          let streamCount = 0;
          let flateCount = 0;
          let inflatedOkCount = 0;
          let inflatedFailCount = 0;
          while (pos < latin.length && streamCount < 400) {
            const sIdx = latin.indexOf(streamMarker, pos);
            if (sIdx === -1) break;
            const prevCh = sIdx > 0 ? latin[sIdx - 1] : '\n';
            const nextCh = latin[sIdx + 6] || '';
            if (/[A-Za-z0-9_]/.test(prevCh) || (nextCh !== '\r' && nextCh !== '\n' && nextCh !== ' ')) {
              pos = sIdx + 6;
              continue;
            }
            let dataStart = sIdx + 6;
            if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
            else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1;

            const eIdx = latin.indexOf(endStreamMarker, dataStart);
            if (eIdx === -1) break;

            let dataEnd = eIdx;
            if (dataEnd > dataStart && latin[dataEnd - 1] === '\n') dataEnd--;
            if (dataEnd > dataStart && latin[dataEnd - 1] === '\r') dataEnd--;

            const dictWindow = latin.slice(Math.max(0, sIdx - 400), sIdx);
            const isFlate = /\/FlateDecode/.test(dictWindow);
            const rawChunk = bytes.subarray(dataStart, dataEnd);
            if (isFlate) flateCount++;

            let plainBytes = rawChunk;
            if (isFlate) {
              const inflated = await this.inflateDeflate(rawChunk);
              if (inflated) {
                plainBytes = inflated;
                inflatedOkCount++;
              } else {
                inflatedFailCount++;
              }
            }
            decodedStreams.push({
              bytes: plainBytes,
              text: this.decodePdfString(plainBytes)
            });

            streamCount++;
            pos = eIdx + endStreamMarker.length;
          }

          const cmaps = this.parseToUnicodeMaps(decodedStreams.map(function (d) { return d.text; }));
          const extractedParts = [];
          let textStreamCount = 0;
          for (let i = 0; i < decodedStreams.length; i++) {
            const part = this.extractFromContentStream(decodedStreams[i].bytes, cmaps);
            const nonNumText = String(part || '').replace(/[-+]?\d+(?:\.\d+)?/g, '').trim();
            if (nonNumText && /[\u4e00-\u9fffA-Za-z]{2,}/.test(nonNumText)) {
              extractedParts.push(part);
              textStreamCount++;
            }
          }

          let combined = extractedParts.join('\n')
            .replace(/[ \t]+/g, ' ')
            .replace(/(\r?\n){3,}/g, '\n\n')
            .trim();

          let usedFallback = false;
          if (!combined || combined.replace(/\s+/g, '').length < 12) {
            const parenMatches = latin.match(/\(([^()\\]{3,240})\)/g) || [];
            const fallback = parenMatches.map(function (item) {
              return item.slice(1, -1).replace(/\\([\\()])/g, '$1');
            }).filter(function (s) {
              return /[\u4e00-\u9fffA-Za-z]{3,}/.test(s) && !/^[-+\d\s.,]+$/.test(s.trim());
            }).join(' ');
            if (fallback.trim().length > combined.length) {
              combined = fallback.replace(/\s+/g, ' ').trim();
              usedFallback = true;
            }
          }

          const rawLen = combined.length;
          const truncated = rawLen > 200000;
          const finalText = combined.slice(0, 200000);
          const elapsedMs = Math.round(performance.now() - startedAt);
          const preview = finalText.replace(/\s+/g, ' ').slice(0, 240);

          const diagMeta = {
            file: fileName,
            bytes: fileSize,
            pages: pageCount,
            streams: streamCount,
            flateStreams: flateCount,
            inflatedOk: inflatedOkCount,
            inflatedFail: inflatedFailCount,
            cmapsParsed: cmaps.length,
            textStreams: textStreamCount,
            usedFallback: usedFallback,
            extractedChars: rawLen,
            finalChars: finalText.length,
            truncated: truncated,
            elapsedMs: elapsedMs,
            preview: preview,
            rawSample: finalText.slice(0, 160)
          };
          console.log('[Ayn:PDF:Parse]', diagMeta);
          Logger.info('pdf', 'PDF 本地解析完成', diagMeta);
          this.lastDebugInfo = diagMeta;

          return finalText;
        }
      };

      const WorkModePdfReader = {
        docsById: {},
        currentDoc: null,
        selectedText: '',
        zoomScale: 1.0,
        renderSeq: 0,
        idlePromptShown: false,
        isFullscreen: false,
        exitPromptForWorkReview: false,
        isExplaining: false,

        setExplainButtonsBusy: function (busy, phase) {
          const isTextModeNow = !!(AppState.textMode || AppState.sessionInputMode === 'text');
          const topBtn = document.getElementById('pdfExplainSelectionBtn');
          const fsBtn = document.getElementById('pdfFsBubbleExplainBtn');
          if (topBtn) {
            topBtn.disabled = !!busy;
          }
          if (fsBtn) {
            fsBtn.disabled = !!busy;
            if (busy) {
              fsBtn.textContent = phase === 'speaking' ? t('pdfSpeakingLabel') : t('pdfExplainingLabel');
            } else {
              fsBtn.textContent = isTextModeNow ? t('pdfFsExplainText') : t('pdfFsExplainVoice');
            }
          }
        },

        showFullscreenReplyBubble: function (text) {
          const bubble = document.getElementById('pdfFsReplyBubble');
          const bodyEl = document.getElementById('pdfFsReplyBody');
          if (!bubble || !bodyEl) return;
          clearTimeout(this._fsReplyCloseTimer);
          const clean = String(text || '').trim();
          if (!clean) {
            this.hideFullscreenReplyBubble();
            return;
          }
          bodyEl.classList.add('md-content');
          bodyEl.innerHTML = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(clean) : clean;
          if (typeof UI !== 'undefined' && UI.bindBubbleMediaEvents) UI.bindBubbleMediaEvents(bodyEl);
          bubble.classList.remove('hidden', 'is-closing');
          if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) {
            pdfReaderOrb.burstFlash = 0.65;
          }
        },

        hideFullscreenReplyBubble: function () {
          const bubble = document.getElementById('pdfFsReplyBubble');
          if (!bubble || bubble.classList.contains('hidden')) return;
          clearTimeout(this._fsReplyCloseTimer);
          bubble.classList.add('is-closing');
          this._fsReplyCloseTimer = setTimeout(function () {
            bubble.classList.add('hidden');
            bubble.classList.remove('is-closing');
          }, 480);
        },

        syncFullscreenBubble: function () {
          const bubble = document.getElementById('pdfFsSelectionBubble');
          const txtEl = document.getElementById('pdfFsBubbleText');
          const cntEl = document.getElementById('pdfFsBubbleCount');
          const hintEl = document.getElementById('pdfFsBubbleHintText');
          const explainBtn = document.getElementById('pdfFsBubbleExplainBtn');
          const fsTextBar = document.getElementById('pdfFsTextBar');
          const isTextModeNow = !!(AppState.textMode || AppState.sessionInputMode === 'text');
          const clean = String(this.selectedText || '').trim();
          const showSel = !!(this.isOpen() && clean);
          const showBar = !!(this.isOpen() && isTextModeNow);
          if (bubble) {
            bubble.classList.toggle('hidden', !showSel);
            if (showSel) {
              if (txtEl) txtEl.textContent = clean;
              if (cntEl) cntEl.textContent = '(' + clean.length + ' 字)';
              if (hintEl) hintEl.textContent = isTextModeNow ? t('pdfFsHintText') : t('pdfFsHintVoice');
              if (explainBtn && !this.isExplaining) explainBtn.textContent = isTextModeNow ? t('pdfFsExplainText') : t('pdfFsExplainVoice');
              bubble.style.bottom = showBar ? '84px' : '24px';
            }
          }
          if (fsTextBar) {
            fsTextBar.classList.toggle('hidden', !showBar);
          }
          if (!this.isOpen()) {
            this.hideFullscreenReplyBubble();
            if (this.closeReaderModeMenu) this.closeReaderModeMenu();
          }
        },

        clearSelection: function () {
          this.selectedText = '';
          const selBox = document.getElementById('pdfSelectedTextBox');
          if (selBox) selBox.textContent = '在左侧划选一段文字，Ayn 会帮你解读、总结或一起探讨。';
          const askBox = document.getElementById('pdfTextSelectionAskBox');
          const askInput = document.getElementById('pdfTextSelectionInput');
          const isTextSilent = !!(AppState.textMode || AppState.sessionInputMode === 'text');
          if (askBox) {
            if (isTextSilent) askBox.classList.remove('hidden');
            else askBox.classList.add('hidden');
          }
          if (isTextSilent && askInput) {
            setTimeout(function () { try { askInput.focus(); } catch (e) {} }, 40);
          }
          try {
            const sel = window.getSelection ? window.getSelection() : null;
            if (sel && sel.removeAllRanges) sel.removeAllRanges();
          } catch (_) {}
          this.syncFullscreenBubble();
          this.syncOverviewBtnState();
          const askBox2 = document.getElementById('pdfTextSelectionAskBox');
          if (askBox2) {
            const isTextSilent2 = !!(AppState.textMode || AppState.sessionInputMode === 'text');
            askBox2.classList.toggle('hidden', !isTextSilent2);
          }
        },

        syncFullscreenUi: function () {
          const modal = document.getElementById('pdfReaderModal');
          const btn = document.getElementById('pdfFullscreenBtn');
          const lbl = document.getElementById('pdfFullscreenLabel');
          const icon = document.getElementById('pdfFullscreenIcon');
          const active = !!this.isFullscreen;
          if (modal) modal.classList.toggle('is-fullscreen', active);
          if (btn) {
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
          }
          if (lbl) lbl.textContent = active ? t('pdfFullscreenExit') : t('pdfFullscreenEnter');
          if (icon) {
            icon.innerHTML = active
              ? '<polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="3" y1="21" x2="10" y2="14"></line>'
              : '<polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line>';
          }
          this.syncFullscreenBubble();
        },

        toggleFullscreen: async function (forceState) {
          const modal = document.getElementById('pdfReaderModal');
          if (!modal) return;
          const next = typeof forceState === 'boolean' ? forceState : !this.isFullscreen;
          this.isFullscreen = next;
          this.syncFullscreenUi();
          try {
            if (next) {
              if (!document.fullscreenElement && modal.requestFullscreen) {
                await modal.requestFullscreen().catch(function () {});
              }
            } else if (document.fullscreenElement === modal && document.exitFullscreen) {
              await document.exitFullscreen().catch(function () {});
            }
          } catch (_) {}
        },

        isOpen: function () {
          const modal = document.getElementById('pdfReaderModal');
          return !!(modal && !modal.classList.contains('hidden'));
        },

        registerDoc: function (file, extractedText, info) {
          const docId = 'pdfdoc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
          const entry = {
            id: docId,
            file: file || null,
            fileName: String((file && file.name) || 'document.pdf'),
            text: String(extractedText || '').trim(),
            info: info || {}
          };
          this.docsById[docId] = entry;
          return entry;
        },

        openById: async function (docId) {
          const entry = this.docsById[docId];
          if (!entry) {
            UI.toast('This PDF cache has expired. Please upload it again.', 'warn');
            return;
          }
          await this.openEntry(entry);
        },

        open: async function (file, extractedText, info) {
          const entry = this.registerDoc(file, extractedText, info);
          await this.openEntry(entry);
          return entry;
        },

        updateZoomLabel: function () {
          const lbl = document.getElementById('pdfZoomLabel');
          if (lbl) lbl.textContent = Math.round(this.zoomScale * 100) + '%';
        },

        setZoom: async function (nextScale) {
          const clamped = Math.min(2.2, Math.max(0.6, Math.round(nextScale * 10) / 10));
          if (Math.abs(clamped - this.zoomScale) < 0.01) return;
          this.zoomScale = clamped;
          this.updateZoomLabel();
          const fallbackEl = document.getElementById('pdfReaderTextFallback');
          if (fallbackEl && !fallbackEl.classList.contains('hidden')) {
            fallbackEl.style.fontSize = Math.round(13 * this.zoomScale) + 'px';
          }
          const richEl = document.querySelector('#pdfReaderPagesWrap .doc-rich-block');
          if (richEl) {
            richEl.style.fontSize = Math.round(13.5 * this.zoomScale) + 'px';
            return;
          }
          if (this.currentDoc && !(this.currentDoc.info && this.currentDoc.info.isTxt)) {
            await this.renderPages(this.currentDoc);
          }
        },

        showIdlePrompt: function () {
          const banner = document.getElementById('pdfReaderIdleBanner');
          const txtEl = document.getElementById('pdfReaderIdleBannerText');
          if (!banner) return;
          this.idlePromptShown = true;
          if (txtEl) {
            const totalMins = Math.round(getEffectiveAutoArchiveSeconds() / 60);
            txtEl.textContent = '阅读和工作模式静默已达 ' + totalMins + ' 分钟，是否继续保持当前阅读对话？';
          }
          banner.classList.remove('hidden');
          if (pdfReaderOrb) pdfReaderOrb.burstFlash = 0.6;
        },

        hideIdlePrompt: function () {
          this.idlePromptShown = false;
          const banner = document.getElementById('pdfReaderIdleBanner');
          if (banner) banner.classList.add('hidden');
        },

        keepConversationAlive: function () {
          AppState.lastTurnAt = Date.now();
          this.hideIdlePrompt();
          if (pdfReaderOrb) pdfReaderOrb.burstFlash = 0.65;
          if (typeof UI !== 'undefined' && typeof UI.updateIdleArchivePrompt === 'function') {
            UI.updateIdleArchivePrompt();
          }
          const isTextModeNow = !!(AppState.textMode || AppState.sessionInputMode === 'text');
          if (!isTextModeNow && typeof Conversation !== 'undefined' && !AppState.settings.alwaysListen && Store.hasActiveApiKey()) {
            AppState.settings = Store.saveSettings({ alwaysListen: true });
            Conversation.applyAlwaysListen(true, false);
          }
          UI.toast('Work session kept active. Continue reading.', 'success');
        },

        openEntry: async function (entry) {
          this.currentDoc = entry;
          this.selectedText = '';
          this.zoomScale = 1.0;
          this.updateZoomLabel();
          this.hideIdlePrompt();

          const modal = document.getElementById('pdfReaderModal');
          const titleEl = document.getElementById('pdfReaderTitle');
          const metaEl = document.getElementById('pdfReaderMeta');
          const fallbackEl = document.getElementById('pdfReaderTextFallback');
          const selBox = document.getElementById('pdfSelectedTextBox');
          const resBox = document.getElementById('pdfSelectionResultBox');

          const isTextModeNow = !!(AppState.textMode || AppState.sessionInputMode === 'text');
          if (titleEl) titleEl.textContent = entry.fileName;
          if (metaEl) metaEl.textContent = entry.text.length + ' 字';
          if (selBox) selBox.textContent = isTextModeNow
            ? '在左侧划选一段文字，或在下方直接输入问题与 Ayn 探讨。'
            : '在左侧划选一段文字，Ayn 会用语音帮你解读、总结或一起探讨。';
          if (resBox) resBox.textContent = '';
          if (fallbackEl) {
            fallbackEl.style.fontSize = '13px';
            fallbackEl.textContent = entry.text;
          }
          if (modal) modal.classList.remove('hidden');

          const askBoxOpen = document.getElementById('pdfTextSelectionAskBox');
          const askInputOpen = document.getElementById('pdfTextSelectionInput');
          if (askBoxOpen) {
            askBoxOpen.classList.toggle('hidden', !isTextModeNow);
          }
          if (isTextModeNow && askInputOpen) {
            setTimeout(function () { try { if (!askInputOpen.disabled) askInputOpen.focus(); } catch (e) {} }, 60);
          }
          this.syncFullscreenBubble();
          this.syncOverviewBtnState();

          if (pdfReaderOrb) {
            pdfReaderOrb.setMuted((!isTextModeNow && !AppState.settings.alwaysListen) || !Store.hasActiveApiKey());
            pdfReaderOrb.setState(AppState.convState || 'idle');
            pdfReaderOrb.resize();
            pdfReaderOrb.start();
          }

          await this.renderPages(entry);
        },

        renderPages: async function (entry) {
          const pagesWrap = document.getElementById('pdfReaderPagesWrap');
          const fallbackEl = document.getElementById('pdfReaderTextFallback');
          if (!pagesWrap || !entry) return;
          const seq = ++this.renderSeq;
          Array.from(pagesWrap.querySelectorAll('.pdf-page-block, .doc-rich-block')).forEach(function (n) { n.remove(); });

          if (entry.info && (entry.info.isDocx || entry.info.isSheet) && entry.info.html) {
            const richDiv = document.createElement('div');
            richDiv.className = 'doc-rich-block selectable';
            richDiv.style.fontSize = Math.round(13.5 * this.zoomScale) + 'px';
            richDiv.innerHTML = entry.info.html;
            pagesWrap.appendChild(richDiv);
            if (fallbackEl) fallbackEl.classList.add('hidden');
            return;
          }

          if (entry.info && entry.info.isTxt) {
            if (entry.info.isMd && entry.info.mdHtml) {
              const mdDiv = document.createElement('div');
              mdDiv.className = 'doc-rich-block md-content selectable';
              mdDiv.style.fontSize = Math.round(13.5 * this.zoomScale) + 'px';
              mdDiv.innerHTML = entry.info.mdHtml;
              if (typeof UI !== 'undefined' && UI.bindBubbleMediaEvents) UI.bindBubbleMediaEvents(mdDiv);
              pagesWrap.appendChild(mdDiv);
              if (fallbackEl) fallbackEl.classList.add('hidden');
            } else {
              if (fallbackEl) fallbackEl.classList.remove('hidden');
            }
            return;
          }

          if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function' && entry.file) {
            try {
              const ab = await entry.file.arrayBuffer();
              if (seq !== this.renderSeq) return;
              const isFileProto = window.location.protocol === 'file:';
              const workerUrl = (window.AYN_CDN_ASSETS && window.AYN_CDN_ASSETS.pdfJsWorkerUrl) || '';
              if (window.pdfjsLib.GlobalWorkerOptions && !isFileProto && workerUrl) {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
              }
              const doc = await window.pdfjsLib.getDocument({ data: ab, disableWorker: isFileProto || !workerUrl, useSystemFonts: true }).promise;
              if (seq !== this.renderSeq) return;
              const maxRenderPages = Math.min(doc.numPages, 40);
              const renderScale = 1.2 * this.zoomScale;
              for (let p = 1; p <= maxRenderPages; p++) {
                if (seq !== this.renderSeq) return;
                const page = await doc.getPage(p);
                const vp = page.getViewport({ scale: renderScale });
                const block = document.createElement('div');
                block.className = 'pdf-page-block';
                block.style.cssText = 'position:relative;margin:0 auto 12px;width:' + Math.floor(vp.width) + 'px;min-width:' + Math.floor(vp.width) + 'px;flex-shrink:0;';

                const canvas = document.createElement('canvas');
                canvas.width = Math.floor(vp.width);
                canvas.height = Math.floor(vp.height);
                canvas.style.cssText = 'display:block;width:100%;height:auto;border-radius:8px;background:#fff;';
                block.appendChild(canvas);

                const textLayerDiv = document.createElement('div');
                textLayerDiv.className = 'textLayer';
                textLayerDiv.style.cssText = 'position:absolute;inset:0;overflow:hidden;line-height:1;user-select:text;';
                block.appendChild(textLayerDiv);

                pagesWrap.appendChild(block);
                await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
                const tc = await page.getTextContent();
                if (window.pdfjsLib.renderTextLayer) {
                  await window.pdfjsLib.renderTextLayer({
                    textContentSource: tc,
                    container: textLayerDiv,
                    viewport: vp,
                    textDivs: []
                  }).promise;
                }
              }
              if (fallbackEl) fallbackEl.classList.add('hidden');
            } catch (e) {
              if (fallbackEl) fallbackEl.classList.remove('hidden');
              Logger.warn('pdf', 'PDF 可视化渲染降级为纯文本视图', { error: e && e.message ? e.message : String(e) });
            }
          } else if (fallbackEl) {
            fallbackEl.classList.remove('hidden');
          }
        },

        close: function () {
          const shouldPromptReview = !!this.exitPromptForWorkReview;
          this.exitPromptForWorkReview = false;
          this.renderSeq++;
          this.hideIdlePrompt();
          if (this.isFullscreen) {
            this.isFullscreen = false;
            this.syncFullscreenUi();
            if (document.fullscreenElement && document.exitFullscreen) {
              try { document.exitFullscreen().catch(function () {}); } catch (_) {}
            }
          }
          if (pdfReaderOrb) pdfReaderOrb.stop();
          const modal = document.getElementById('pdfReaderModal');
          if (modal) modal.classList.add('hidden');
          if (shouldPromptReview && Array.isArray(AppState.turns) && AppState.turns.length >= 2 && typeof UI !== 'undefined' && UI.openSessionSummaryModal) {
            setTimeout(function () {
              UI.openSessionSummaryModal(false, { allowExportPdf: true });
            }, 60);
          }
        },

        captureSelection: function () {
          const pagesWrap = document.getElementById('pdfReaderPagesWrap');
          const sel = window.getSelection ? window.getSelection() : null;
          if (!sel || !sel.rangeCount) return this.selectedText;
          const txt = String(sel.toString() || '').trim();
          if (txt && pagesWrap && pagesWrap.contains(sel.anchorNode)) {
            this.selectedText = txt.slice(0, 4000);
            const selBox = document.getElementById('pdfSelectedTextBox');
            if (selBox) selBox.textContent = this.selectedText;
            this.syncFullscreenBubble();
          }
          return this.selectedText;
        },

        isOverviewTaskActive: function (doc) {
          const target = doc || this.currentDoc;
          if (!target || !target.overviewTaskId || typeof TaskBrain === 'undefined' || !TaskBrain.state) return false;
          const tid = target.overviewTaskId;
          const running = TaskBrain.state.running;
          if (running && running.id === tid) return true;
          const q = Array.isArray(TaskBrain.state.queue) ? TaskBrain.state.queue : [];
          return q.some(function (item) { return item && item.id === tid; });
        },

        syncOverviewBtnState: function () {
          const btn = document.getElementById('pdfFullOverviewBtn');
          if (!btn) return;
          const active = this.isOverviewTaskActive(this.currentDoc);
          const labelTxt = active ? t('pdfFullOverviewRunning') : t('pdfFullOverviewBtn');
          btn.disabled = active;
          btn.classList.toggle('is-overview-loading', active);
          btn.setAttribute('aria-busy', active ? 'true' : 'false');
          btn.setAttribute('title', labelTxt);
          btn.setAttribute('aria-label', labelTxt);
          if (active) {
            btn.innerHTML = '<span class="pdf-overview-spinner" aria-hidden="true"></span>';
          } else {
            btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="8" y1="13" x2="16" y2="13"></line><line x1="8" y1="17" x2="13" y2="17"></line></svg>';
          }
        },

        enqueueFullOverview: function () {
          if (!this.currentDoc || !this.currentDoc.text) return;
          if (this.isOverviewTaskActive(this.currentDoc)) return;
          if (!Store.hasActiveApiKey()) {
            UI.toast(t('msgEnterApiKey'), 'warn');
            return;
          }
          const cleanName = this.currentDoc.fileName.replace(/\.pdf$/i, '');
          const taskTitle = t('workPdfTaskTitlePrefix', { name: cleanName }).slice(0, 32);
          const taskQuery = t('workPdfTaskQuery', { name: this.currentDoc.fileName, content: this.currentDoc.text });
          const taskId = TaskBrain.enqueueOrAppend({ action: 'new', title: taskTitle, query: taskQuery });
          if (taskId) {
            this.currentDoc.overviewTaskId = taskId;
          }
          if (typeof pdfReaderOrb !== 'undefined' && pdfReaderOrb) {
            pdfReaderOrb.burstFlash = 0.72;
          }
          this.syncOverviewBtnState();
          UI.toast(t('workPdfQueuedToast', { title: taskTitle }), 'success');
        },

        explainOrDiscussSelection: async function (customQuestion) {
          const busy = this.isExplaining || (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking');
          if (busy) {
            return;
          }
          const isTextModeNow = !!(AppState.textMode || AppState.sessionInputMode === 'text');
          const qText = String(customQuestion || '').trim();
          const captured = this.captureSelection();
          const targetText = String(captured || this.selectedText || '').trim();
          if (!targetText && !qText) {
            UI.toast(t('pdfSelectFirstWarn'), 'warn');
            return;
          }
          if (!Store.hasActiveApiKey()) {
            UI.toast(t('msgEnterApiKey'), 'warn');
            return;
          }

          this.isExplaining = true;
          this.setExplainButtonsBusy(true, 'thinking');
          const resBox = document.getElementById('pdfSelectionResultBox');
          if (resBox) resBox.textContent = t('pdfExplainingLabel');
          if (this.isFullscreen) {
            this.showFullscreenReplyBubble(t('pdfExplainingLabel'));
          }

          if (typeof Conversation !== 'undefined' && typeof Conversation.setState === 'function') {
            Conversation.setState('thinking');
          } else {
            AppState.convState = 'thinking';
            if (typeof UI !== 'undefined' && UI.renderStateUI) UI.renderStateUI();
          }

          const active = Store.getActiveProviderConfig();
          const docName = this.currentDoc ? this.currentDoc.fileName : 'PDF';
          const docContext = (this.currentDoc && this.currentDoc.text) ? this.currentDoc.text.slice(0, 3000) : '';
          let userPrompt = '';
          if (qText && targetText) {
            userPrompt = '文档：' + docName + '\n用户问题：' + qText + '\n\n选中段落：\n' + targetText;
          } else if (qText) {
            userPrompt = '文档：' + docName + '\n用户问题：' + qText;
          } else {
            userPrompt = '文档：' + docName + '\n请用通俗清晰、适合阅读与倾听的语言，帮我理解并总结下面这段选中内容的核心意思与关键点（不要逐字复读原文）：\n\n' + targetText;
          }

          try {
            const reply = await LLM.call({
              providerId: active.providerId,
              config: active.config,
              tier: 'fast',
              system: 'You are Ayn in Reading & Work Mode helping the user understand a document. Respond in ' + t('llmReplyLang') + ' using clear natural language without Markdown or emojis. Document context: ' + docContext,
              messages: [{ role: 'user', content: userPrompt }]
            });
            if (resBox) resBox.textContent = reply;
            const nowTs = Date.now();
            let userTurnLabel = '';
            if (qText && targetText) {
              userTurnLabel = '[阅读探讨 · ' + docName + '] ' + qText + ' ｜ 选段：' + targetText.slice(0, 300);
            } else if (qText) {
              userTurnLabel = '[阅读提问 · ' + docName + '] ' + qText;
            } else {
              userTurnLabel = '[阅读选段解读 · ' + docName + '] ' + targetText.slice(0, 400);
            }
            AppState.turns = (AppState.turns || []).concat([
              { role: 'user', text: userTurnLabel, at: nowTs },
              { role: 'assistant', text: reply, at: nowTs + 1 }
            ]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs + 1;
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
            if (typeof UI !== 'undefined' && typeof UI.updateIdleArchivePrompt === 'function') {
              UI.updateIdleArchivePrompt();
            }
            this.showFullscreenReplyBubble(reply);
            if (isTextModeNow) {
              if (typeof UI !== 'undefined' && UI.setPersonaCaption) {
                UI.setPersonaCaption(String(reply || ''), 0, { textReply: true });
              }
            } else {
              this.setExplainButtonsBusy(true, 'speaking');
              if (typeof Conversation !== 'undefined' && typeof Conversation.speakReply === 'function') {
                await Conversation.speakReply(reply);
              } else if (typeof tts !== 'undefined') {
                tts.cancel();
                const sents = tts.splitSentences(reply);
                for (let i = 0; i < sents.length; i++) {
                  await tts.speakSentence(sents[i], {
                    voiceName: AppState.settings.voiceName,
                    rate: AppState.settings.rate,
                    lang: AppState.settings.language
                  });
                }
              }
            }
          } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            if (resBox) resBox.textContent = msg;
            if (this.isFullscreen) {
              this.showFullscreenReplyBubble(msg);
            }
            UI.toast(msg, 'error');
          } finally {
            this.isExplaining = false;
            this.setExplainButtonsBusy(false, 'idle');
            if (typeof Conversation !== 'undefined' && typeof Conversation.setState === 'function') {
              Conversation.setState('idle');
            } else {
              AppState.convState = 'idle';
              if (typeof UI !== 'undefined' && UI.renderStateUI) UI.renderStateUI();
            }
          }
        },

                bindEvents: function () {
          const self = this;
          const closeBtn = document.getElementById('closePdfReaderBtn');
          if (closeBtn) closeBtn.addEventListener('click', function () { self.close(); });

          const modal = document.getElementById('pdfReaderModal');
          if (modal) {
            modal.addEventListener('click', function (e) {
              if (self.isFullscreen) return;
              if (self._suppressModalCloseUntil && Date.now() < self._suppressModalCloseUntil) return;
              if (e.target && e.target.id === 'pdfReaderModal') self.close();
            });
          }

          const overviewBtn = document.getElementById('pdfFullOverviewBtn');
          if (overviewBtn) overviewBtn.addEventListener('click', function () { self.enqueueFullOverview(); });

          const explainBtn = document.getElementById('pdfExplainSelectionBtn');
          if (explainBtn) {
            explainBtn.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
            explainBtn.addEventListener('mouseup', function (e) { e.stopPropagation(); });
            explainBtn.addEventListener('click', function (e) {
              e.preventDefault();
              e.stopPropagation();
              self.explainOrDiscussSelection('');
            });
          }

          const zoomOutBtn = document.getElementById('pdfZoomOutBtn');
          if (zoomOutBtn) zoomOutBtn.addEventListener('click', function () { self.setZoom(self.zoomScale - 0.2); });
          const zoomInBtn = document.getElementById('pdfZoomInBtn');
          if (zoomInBtn) zoomInBtn.addEventListener('click', function () { self.setZoom(self.zoomScale + 0.2); });
          const zoomResetBtn = document.getElementById('pdfZoomResetBtn');
          if (zoomResetBtn) zoomResetBtn.addEventListener('click', function () { self.setZoom(1.0); });

          const fsBtn = document.getElementById('pdfFullscreenBtn');
          if (fsBtn) fsBtn.addEventListener('click', function () { self.toggleFullscreen(); });

          const fsBubbleClearBtn = document.getElementById('pdfFsBubbleClearBtn');
          if (fsBubbleClearBtn) fsBubbleClearBtn.addEventListener('click', function () { self.clearSelection(); });

          const fsBubbleExplainBtn = document.getElementById('pdfFsBubbleExplainBtn');
          if (fsBubbleExplainBtn) {
            fsBubbleExplainBtn.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
            fsBubbleExplainBtn.addEventListener('mouseup', function (e) { e.stopPropagation(); });
            fsBubbleExplainBtn.addEventListener('click', function (e) {
              e.preventDefault();
              e.stopPropagation();
              self.explainOrDiscussSelection('');
            });
          }

          const fsReplyCloseBtn = document.getElementById('pdfFsReplyCloseBtn');
          if (fsReplyCloseBtn) fsReplyCloseBtn.addEventListener('click', function () { self.hideFullscreenReplyBubble(); });

          const fsTextInput = document.getElementById('pdfFsTextInput');
          const fsTextSendBtn = document.getElementById('pdfFsTextSendBtn');
          const readerModeBtn = document.getElementById('pdfReaderModeBtn');
          const readerModeMenu = document.getElementById('pdfReaderModeMenu');
          const readerModeIconEl = document.getElementById('pdfReaderModeIcon');
          const readerModeLabelEl = document.getElementById('pdfReaderModeLabel');
          const READER_ICON_CHAT = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
          const READER_ICON_TASK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>';
          let readerSelectedIntent = 'chat';
          const syncReaderIntentUI = function () {
            const isTask = (readerSelectedIntent === 'task');
            if (readerModeIconEl) {
              readerModeIconEl.innerHTML = isTask ? READER_ICON_TASK : READER_ICON_CHAT;
              readerModeIconEl.style.color = isTask ? 'var(--sky)' : 'var(--accent)';
            }
            if (readerModeLabelEl) {
              readerModeLabelEl.textContent = isTask ? t('modeTaskShort') : t('modeChatShort');
            }
            if (readerModeMenu) {
              readerModeMenu.querySelectorAll('[data-reader-intent]').forEach(function (item) {
                const active = (item.dataset.readerIntent === readerSelectedIntent);
                item.classList.toggle('is-selected', active);
                item.setAttribute('aria-checked', String(active));
              });
            }
          };
          const closeReaderModeMenu = function () {
            if (readerModeMenu && !readerModeMenu.classList.contains('hidden')) {
              readerModeMenu.classList.add('hidden');
            }
          };
          self.closeReaderModeMenu = closeReaderModeMenu;
          if (readerModeBtn && readerModeMenu) {
            const selectReaderIntent = function (val) {
              readerSelectedIntent = (val === 'task') ? 'task' : 'chat';
              syncReaderIntentUI();
              closeReaderModeMenu();
              if (fsTextInput) { try { fsTextInput.focus(); } catch (_) {} }
            };
            readerModeBtn.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              const willOpen = readerModeMenu.classList.contains('hidden');
              if (willOpen) {
                const host = document.fullscreenElement || document.body;
                if (readerModeMenu.parentElement !== host) {
                  host.appendChild(readerModeMenu);
                }
                const rect = readerModeBtn.getBoundingClientRect();
                const menuW = 156;
                const menuH = 84;
                const leftPos = Math.max(12, Math.min(window.innerWidth - menuW - 12, Math.round(rect.left)));
                const topPos = Math.max(12, Math.round(rect.top - menuH - 6));
                readerModeMenu.style.left = leftPos + 'px';
                readerModeMenu.style.top = topPos + 'px';
                readerModeMenu.style.zIndex = '9995';
                readerModeMenu.classList.remove('hidden');
              } else {
                closeReaderModeMenu();
              }
            });
            readerModeMenu.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
            readerModeMenu.addEventListener('click', function (ev) { ev.stopPropagation(); });
            readerModeMenu.querySelectorAll('[data-reader-intent]').forEach(function (item) {
              item.addEventListener('pointerdown', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
              });
              item.addEventListener('click', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                self._suppressModalCloseUntil = Date.now() + 400;
                selectReaderIntent(item.dataset.readerIntent);
              });
            });
            document.addEventListener('pointerdown', function (ev) {
              if (!readerModeMenu.classList.contains('hidden')) {
                if (ev.target && ev.target.closest && (ev.target.closest('#pdfReaderModeMenu') || ev.target.closest('#pdfReaderModeBtn'))) {
                  return;
                }
                closeReaderModeMenu();
              }
            });
            syncReaderIntentUI();
          }
          const submitFsTextQuestion = function (forceTask) {
            if (!fsTextInput) return;
            const q = String(fsTextInput.value || '').trim();
            if (!q) return;
            closeReaderModeMenu();
            const chosenMode = (forceTask || readerSelectedIntent === 'task') ? 'task' : 'chat';
            if (chosenMode === 'task') {
              if (!Store.hasActiveApiKey()) {
                UI.toast(t('msgEnterApiKey'), 'warn');
                return;
              }
              fsTextInput.value = '';
              const docName = (self.currentDoc && self.currentDoc.fileName) ? self.currentDoc.fileName : '当前文档';
              const selPart = String(self.selectedText || '').trim();
              const docExcerpt = (self.currentDoc && self.currentDoc.text) ? self.currentDoc.text.slice(0, 12000) : '';
              const taskTitle = ('文档任务 · ' + q).slice(0, 32);
              const fullQuery = [
                '当前正在阅读文档：' + docName,
                selPart ? ('当前选中段落：\n' + selPart) : '',
                '用户任务指令：' + q,
                docExcerpt ? ('\n文档内容参考：\n' + docExcerpt) : ''
              ].filter(Boolean).join('\n\n');
              if (typeof TaskBrain !== 'undefined' && typeof TaskBrain.enqueueOrAppend === 'function') {
                TaskBrain.enqueueOrAppend({ action: 'new', title: taskTitle, query: fullQuery });
                UI.toast(t('workPdfQueuedToast', { title: taskTitle }), 'success');
              }
              return;
            }
            const busy = (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking');
            if (busy || fsTextInput.disabled) return;
            fsTextInput.value = '';
            self.explainOrDiscussSelection(q);
          };
          if (fsTextSendBtn) fsTextSendBtn.addEventListener('click', function () { submitFsTextQuestion(false); });
          if (fsTextInput) {
            fsTextInput.addEventListener('input', function () {
              if (AppState.turns && AppState.turns.length >= 2 && AppState.convState === 'idle') {
                AppState.lastTurnAt = Date.now();
                if (self.idlePromptShown && self.hideIdlePrompt) self.hideIdlePrompt();
                if (typeof UI !== 'undefined' && UI.updateIdleArchivePrompt) UI.updateIdleArchivePrompt();
              }
            });
            fsTextInput.addEventListener('keydown', function (e) {
              if (e.isComposing) return;
              if (e.key === 'Enter' && e.shiftKey) {
                e.preventDefault();
                submitFsTextQuestion(true);
              } else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitFsTextQuestion(false);
              }
            });
          }

          document.addEventListener('fullscreenchange', function () {
            const modal = document.getElementById('pdfReaderModal');
            if (!modal) return;
            if (!document.fullscreenElement && self.isFullscreen) {
              self.isFullscreen = false;
              self.syncFullscreenUi();
            }
          });

          window.addEventListener('keydown', function (e) {
            if (!self.isOpen()) return;
            const tag = (document.activeElement && document.activeElement.tagName) || '';
            if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
            if (e.key === 'Escape' && self.isFullscreen) {
              e.preventDefault();
              self.toggleFullscreen(false);
            } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
              e.preventDefault();
              self.toggleFullscreen();
            }
          });

          const keepBtn = document.getElementById('pdfReaderKeepSessionBtn');
          if (keepBtn) keepBtn.addEventListener('click', function () { self.keepConversationAlive(); });
          const endBtn = document.getElementById('pdfReaderEndSessionBtn');
          if (endBtn) {
            endBtn.addEventListener('click', async function () {
              AppState.lastTurnAt = Date.now();
              self.hideIdlePrompt();
              if (self.isFullscreen && self.toggleFullscreen) {
                try { await self.toggleFullscreen(false); } catch (_) {}
              }
              self.close();
              if (typeof Conversation !== 'undefined') {
                await Conversation.applyAlwaysListen(false, false);
              }
              UI.openSessionSummaryModal(false, { allowExportPdf: true });
            });
          }

          const pagesWrap = document.getElementById('pdfReaderPagesWrap');
          if (pagesWrap) {
            let isPanning = false;
            let panMoved = false;
            let panStartX = 0;
            let panStartY = 0;
            let panStartScrollLeft = 0;
            let panStartScrollTop = 0;
            let suppressClickOnce = false;
            let spaceHeld = false;

            window.addEventListener('keydown', function (e) {
              if (e.code === 'Space' && self.isOpen() && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || '')) {
                spaceHeld = true;
                if (!isPanning) pagesWrap.style.cursor = 'grab';
              }
            });

            window.addEventListener('keyup', function (e) {
              if (e.code === 'Space') {
                spaceHeld = false;
                if (!isPanning) pagesWrap.style.cursor = 'grab';
              }
            });

            const stopPan = function () {
              if (!isPanning) return;
              isPanning = false;
              pagesWrap.style.cursor = 'grab';
              if (panMoved) {
                suppressClickOnce = true;
                setTimeout(function () { suppressClickOnce = false; }, 120);
              }
            };

            const isPointOverText = function (clientX, clientY, targetEl) {
              if (targetEl && targetEl.closest && targetEl.closest('.textLayer, #pdfReaderTextFallback, .doc-rich-block, .md-content')) {
                return true;
              }
              try {
                if (typeof document.caretRangeFromPoint === 'function') {
                  const r = document.caretRangeFromPoint(clientX, clientY);
                  if (r && r.startContainer && r.startContainer.nodeType === 3 && String(r.startContainer.nodeValue || '').trim()) {
                    return true;
                  }
                }
                if (typeof document.caretPositionFromPoint === 'function') {
                  const pos = document.caretPositionFromPoint(clientX, clientY);
                  if (pos && pos.offsetNode && pos.offsetNode.nodeType === 3 && String(pos.offsetNode.nodeValue || '').trim()) {
                    return true;
                  }
                }
              } catch (_) {}
              return false;
            };

            pagesWrap.addEventListener('mousedown', function (e) {
              if (e.button !== 0 && e.button !== 1) return;
              if (e.button === 0 && !spaceHeld && isPointOverText(e.clientX, e.clientY, e.target)) {
                return;
              }
              isPanning = true;
              panMoved = false;
              panStartX = e.clientX;
              panStartY = e.clientY;
              panStartScrollLeft = pagesWrap.scrollLeft;
              panStartScrollTop = pagesWrap.scrollTop;
              pagesWrap.style.cursor = 'grabbing';
              e.preventDefault();
            });

            window.addEventListener('mousemove', function (e) {
              if (!isPanning) return;
              const dx = e.clientX - panStartX;
              const dy = e.clientY - panStartY;
              if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
                panMoved = true;
              }
              if (panMoved) {
                pagesWrap.scrollLeft = Math.max(0, panStartScrollLeft - dx);
                pagesWrap.scrollTop = Math.max(0, panStartScrollTop - dy);
              }
            });

            window.addEventListener('mouseup', function () {
              stopPan();
              if (self.isOpen()) {
                setTimeout(function () { self.captureSelection(); }, 0);
              }
            });
            document.addEventListener('selectionchange', function () {
              if (!self.isOpen()) return;
              const sel = window.getSelection ? window.getSelection() : null;
              if (!sel || !sel.rangeCount || sel.isCollapsed) return;
              const txt = String(sel.toString() || '').trim();
              if (txt && pagesWrap.contains(sel.anchorNode)) {
                self.selectedText = txt.slice(0, 4000);
                const selBox = document.getElementById('pdfSelectedTextBox');
                if (selBox) selBox.textContent = self.selectedText;
                self.syncFullscreenBubble();
              }
            });

            pagesWrap.addEventListener('mouseleave', function () {
              if (!isPanning) {
                pagesWrap.style.cursor = 'grab';
              }
            });

            pagesWrap.addEventListener('click', function (e) {
              if (suppressClickOnce) {
                suppressClickOnce = false;
                e.preventDefault();
                e.stopPropagation();
              }
            }, true);

            pagesWrap.addEventListener('selectstart', function (e) {
              if (spaceHeld || isPanning) {
                e.preventDefault();
              }
            });
            pagesWrap.addEventListener('touchend', function () { setTimeout(function () { self.captureSelection(); }, 80); });
          }
        }
      };

      /* ============================================================================
       * 瞬时内存图片缓存（严格不持久化，刷新/关闭/删除任务立即释放内存）
       * ============================================================================ */
      const TransientImageStore = {
        map: new Map(),
        add: function (taskId, blob, meta) {
          if (!taskId || !blob) return null;
          const url = URL.createObjectURL(blob);
          const item = {
            url: url,
            mimeType: blob.type || (meta && meta.mimeType) || 'image/png',
            prompt: String((meta && meta.prompt) || '').slice(0, 200),
            provider: String((meta && meta.provider) || ''),
            createdAt: Date.now()
          };
          const list = this.map.get(taskId) || [];
          list.push(item);
          this.map.set(taskId, list);
          return item;
        },
        get: function (taskId) {
          return this.map.get(taskId) || [];
        },
        revoke: function (taskId) {
          const list = this.map.get(taskId);
          if (Array.isArray(list)) {
            for (let i = 0; i < list.length; i++) {
              try { URL.revokeObjectURL(list[i].url); } catch (e) {}
            }
          }
          this.map.delete(taskId);
        },
        revokeAll: function () {
          const self = this;
          this.map.forEach(function (_, k) { self.revoke(k); });
        },
        openLightbox: function (url, caption) {
          const modal = document.getElementById('imageLightboxModal');
          const img = document.getElementById('imageLightboxImg');
          const cap = document.getElementById('imageLightboxCaption');
          const dl = document.getElementById('imageLightboxDownloadBtn');
          if (!modal || !img) return;
          img.src = url;
          const isTransientBlob = /^blob:/i.test(String(url || ''));
          if (cap) {
            cap.textContent = caption
              ? (isTransientBlob ? (caption + '（仅内存暂存，刷新后清除）') : caption)
              : (isTransientBlob ? '图片预览（仅内存暂存，刷新后清除）' : '图片预览');
          }
          if (dl) {
            dl.href = url;
            dl.setAttribute('download', 'ayn-image-' + Date.now() + '.png');
          }
          modal.classList.remove('hidden');
        }
      };
      window.addEventListener('beforeunload', function () {
        TransientImageStore.revokeAll();
      });

      /* ============================================================================
       * 9.5 统一网页抓取助手：同域 Pages Function (/api/fetch) -> 浏览器直连 -> Jina 降级
       * ============================================================================ */
      const WebFetcher = {
        extractReadableTextFromHtml: function (htmlStr) {
          const raw = String(htmlStr || '');
          if (!raw.trim()) return '';
          if (typeof DOMParser !== 'undefined') {
            try {
              const doc = new DOMParser().parseFromString(raw, 'text/html');
              if (doc && doc.body) {
                doc.querySelectorAll('script, style, noscript, iframe, svg, canvas, nav, footer, header, aside, form').forEach(function (el) {
                  el.remove();
                });
                const title = (doc.title || '').trim();
                const mainEl = doc.querySelector('article, main, [role="main"], .post-content, .article-content, .entry-content, #content') || doc.body;
                const blocks = [];
                if (title) blocks.push('# ' + title);
                mainEl.querySelectorAll('h1, h2, h3, h4, p, li, pre, blockquote, tr').forEach(function (node) {
                  const tag = (node.tagName || '').toUpperCase();
                  const txt = String(node.textContent || '').replace(/\s+/g, ' ').trim();
                  if (!txt || txt.length < 2) return;
                  if (tag === 'H1') blocks.push('# ' + txt);
                  else if (tag === 'H2') blocks.push('## ' + txt);
                  else if (tag === 'H3' || tag === 'H4') blocks.push('### ' + txt);
                  else if (tag === 'LI') blocks.push('- ' + txt);
                  else blocks.push(txt);
                });
                const combined = blocks.join('\n').replace(/\n{3,}/g, '\n\n').trim();
                if (combined.length >= 40) return combined;
                const fallbackTxt = String(mainEl.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
                if (fallbackTxt.length >= 40) return (title ? ('# ' + title + '\n\n') : '') + fallbackTxt;
              }
            } catch (_) {}
          }
          return raw
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/\s+/g, ' ')
            .trim();
        },

        fetchWithTimeout: async function (url, opts, timeoutMs) {
          const ms = Number(timeoutMs) || 10000;
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = controller ? setTimeout(function () { controller.abort(); }, ms) : null;
          try {
            const fetchOpts = Object.assign({}, opts || {});
            if (controller) {
              if (opts && opts.signal && typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
                fetchOpts.signal = AbortSignal.any([opts.signal, controller.signal]);
              } else if (!fetchOpts.signal) {
                fetchOpts.signal = controller.signal;
              }
            }
            return await fetch(url, fetchOpts);
          } finally {
            if (timer) clearTimeout(timer);
          }
        },

        fetchReadableUrl: async function (targetUrl, options) {
          const rawUrl = String(targetUrl || '').trim();
          if (!/^https?:\/\//i.test(rawUrl)) {
            return { ok: false, status: 400, text: '', source: 'invalid' };
          }
          const opts = options || {};
          const timeoutMs = Number(opts.timeoutMs) || 11000;
          const jinaHeaders = Object.assign({ 'Accept': 'text/plain' }, opts.withImages ? { 'X-With-Images-Summary': 'true' } : {});
          const isHttpOrigin = (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol));

          // 1) 同域 Cloudflare Pages Function (/api/fetch)：服务端优先直抓目标站，受阻时在边缘端降级 Jina
          if (isHttpOrigin) {
            try {
              const edgeUrl = '/api/fetch?url=' + encodeURIComponent(rawUrl) + (opts.withImages ? '&images=1' : '');
              const edgeResp = await this.fetchWithTimeout(edgeUrl, {
                signal: opts.signal,
                headers: { 'Accept': 'application/json, text/plain' }
              }, timeoutMs);
              if (edgeResp && edgeResp.ok) {
                const ctype = String(edgeResp.headers.get('content-type') || '').toLowerCase();
                if (ctype.indexOf('application/json') >= 0) {
                  const data = await edgeResp.json();
                  if (data && data.ok && String(data.text || '').trim().length >= 20) {
                    return { ok: true, status: 200, text: String(data.text), source: data.source || 'edge' };
                  }
                } else {
                  const edgeTxt = await edgeResp.text();
                  if (String(edgeTxt || '').trim().length >= 20) {
                    return { ok: true, status: 200, text: edgeTxt, source: edgeResp.headers.get('x-fetch-source') || 'edge' };
                  }
                }
              }
            } catch (_) {
              /* 本地纯静态服务无 /api/fetch 时静默继续走直连 */
            }
          }

          // 2) 浏览器直接访问目标地址（先正常访问，无 CORS 限制或同域/公开接口可直接拿到正文）
          try {
            const directResp = await this.fetchWithTimeout(rawUrl, {
              signal: opts.signal,
              headers: { 'Accept': 'text/html,application/xhtml+xml,text/plain,text/markdown,application/json;q=0.9,*/*;q=0.8' }
            }, Math.min(timeoutMs, 8500));
            if (directResp && directResp.ok) {
              const ctype = String(directResp.headers.get('content-type') || '').toLowerCase();
              const rawBody = await directResp.text();
              const extracted = (ctype.indexOf('text/html') >= 0 || /<html[\s>]/i.test(rawBody))
                ? this.extractReadableTextFromHtml(rawBody)
                : String(rawBody || '').trim();
              if (extracted && extracted.length >= 35) {
                return { ok: true, status: directResp.status, text: extracted, source: 'direct' };
              }
            }
          } catch (_) {
            /* 跨域 CORS / 网络错误 / 超时：降级使用 Jina */
          }

          // 3) 降级使用 r.jina.ai 抓取
          let lastErr = '';
          let lastStatus = 0;
          try {
            const jinaResp = await this.fetchWithTimeout('https://r.jina.ai/' + rawUrl, {
              signal: opts.signal,
              headers: jinaHeaders
            }, timeoutMs);
            if (jinaResp && jinaResp.ok) {
              const jinaTxt = String(await jinaResp.text() || '').trim();
              if (jinaTxt.length >= 25) {
                return { ok: true, status: jinaResp.status, text: jinaTxt, source: 'jina' };
              }
            } else if (jinaResp) {
              lastStatus = jinaResp.status;
            }
          } catch (err) {
            lastErr = err && err.message ? err.message : String(err);
          }

          // 4) 多源再降级：AllOrigins 原始正文通道（提取可读文本），进一步降低单点失败率
          try {
            const aoUrl = 'https://api.allorigins.win/raw?url=' + encodeURIComponent(rawUrl);
            const aoResp = await this.fetchWithTimeout(aoUrl, {
              signal: opts.signal,
              headers: { 'Accept': 'text/html,text/plain,*/*' }
            }, Math.min(timeoutMs, 8500));
            if (aoResp && aoResp.ok) {
              const aoRaw = await aoResp.text();
              const aoExtracted = /<html[\s>]|<body[\s>]|<article[\s>]/i.test(aoRaw)
                ? this.extractReadableTextFromHtml(aoRaw)
                : String(aoRaw || '').trim();
              if (aoExtracted && aoExtracted.length >= 25) {
                return { ok: true, status: aoResp.status, text: aoExtracted, source: 'allorigins' };
              }
            } else if (aoResp && !lastStatus) {
              lastStatus = aoResp.status;
            }
          } catch (aoErr) {
            if (!lastErr) lastErr = aoErr && aoErr.message ? aoErr.message : String(aoErr);
          }

          return { ok: false, status: lastStatus, text: '', source: 'fallback', error: lastErr };
        }
      };

      const TaskBrain = {
        state: { running: null, queue: [], completed: [], unreadCount: 0 },
        isProcessing: false,
        currentRunToken: 0,
        highlightedTaskId: '',

        maxConcurrent: 3,
        feedFlushTimer: 0,

        appendLog: function (eventType, title, category, detail) {
          if (!this.state) return;
          if (!Array.isArray(this.state.logs)) this.state.logs = [];
          this.state.logs.unshift({
            id: 'tlog_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            at: Date.now(),
            event: String(eventType || 'info'),
            category: String(category || 'general'),
            title: String(title || 'Task'),
            detail: String(detail || '')
          });
          if (this.state.logs.length > 80) this.state.logs = this.state.logs.slice(0, 80);
        },

        recordDirectTask: function (opts) {
          if (!this.state) this.state = Store.getTaskState();
          const now = Date.now();
          const item = {
            id: 'task_' + now + '_' + Math.random().toString(36).slice(2, 6),
            category: String((opts && opts.category) || 'general'),
            title: String((opts && opts.title) || 'Task').slice(0, 36),
            query: String((opts && opts.query) || ''),
            status: 'completed',
            stage: 'Completed',
            result: String((opts && opts.result) || ''),
            sources: [],
            createdAt: now,
            finishedAt: now
          };
          this.state.completed = [item].concat(this.state.completed || []).slice(0, 50);
          this.appendLog('completed', item.title, item.category, 'Recorded directly');
          this.persist();
          this.renderUI();
          return item.id;
        },

        enqueueFeedItem: function (task) {
          if (!this.state) return;
          if (!Array.isArray(this.state.feedPool)) this.state.feedPool = [];
          this.state.feedPool.push({
            id: task.id,
            category: task.category || 'general',
            title: task.title || 'Task',
            status: task.status,
            summary: task.spokenSummary || String(task.result || '').slice(0, 360),
            finishedAt: task.finishedAt || Date.now()
          });
          clearTimeout(this.feedFlushTimer);
          const self = this;
          this.feedFlushTimer = setTimeout(function () { self.flushFeedToBubble(); }, 700);
        },

        flushFeedToBubble: async function () {
          if (!this.state || !Array.isArray(this.state.feedPool) || !this.state.feedPool.length) return;
          const batch = this.state.feedPool.splice(0, this.state.feedPool.length);
          this.persist();

          let mdOut = '';
          if (batch.length === 1) {
            const it = batch[0];
            const headLbl = it.status === 'error'
              ? t('taskFailedPrefix')
              : t('taskCompletedPrefix');
            mdOut = '**' + headLbl + it.title + '**\n\n' + (it.summary || t('taskDoneShort'));
          } else {
            const rawLines = batch.map(function (it, i) {
              return (i + 1) + '. [' + it.category + '] **' + it.title + '**: ' + (it.summary || it.status);
            }).join('\n');
            mdOut = '#### ' + t('taskBatchHeader', { n: batch.length }) + '\n\n' + rawLines;
            if (typeof Store !== 'undefined' && Store.hasActiveApiKey && Store.hasActiveApiKey() && typeof LLM !== 'undefined' && LLM.call) {
              try {
                const active = Store.getActiveProviderConfig();
                const sum = await LLM.call({
                  providerId: active.providerId,
                  config: active.config,
                  tier: 'fast',
                  system: 'Summarize these completed background tasks into a concise, scannable Markdown update in ' + t('llmReplyLang') + '.',
                  messages: [{ role: 'user', content: rawLines }],
                  json: false,
                  timeoutMs: 12000
                });
                if (sum && String(sum).trim()) mdOut = String(sum).trim();
              } catch (_) {}
            }
          }

          if (typeof Conversation !== 'undefined' && Conversation.appendSystemAssistantTurn) {
            Conversation.appendSystemAssistantTurn(mdOut, { taskId: batch[0].id, taskTitle: batch[0].title });
          }
          if (typeof LockScreen !== 'undefined' && LockScreen.locked) {
            LockScreen.showPersonaCaption(mdOut);
          } else if (typeof UI !== 'undefined' && UI.setPersonaCaption) {
            UI.setPersonaCaption(mdOut, 0, { textReply: true });
          }
          this.renderUI();
        },

        init: function () {
          this.state = Store.getTaskState();
          if (!Array.isArray(this.state.runningList)) this.state.runningList = [];
          if (!Array.isArray(this.state.logs)) this.state.logs = [];
          if (!Array.isArray(this.state.feedPool)) this.state.feedPool = [];
          if (this.state.running) {
            this.state.runningList.push(this.state.running);
            this.state.running = null;
          }
          if (this.state.runningList.length) {
            const recovered = this.state.runningList.map(function (r) {
              return Object.assign({}, r, { status: 'queued', stage: 'Recovered' });
            });
            this.state.runningList = [];
            this.state.queue = recovered.concat(this.state.queue || []);
            this.persist();
          }
          this.renderUI();
          if (this.state.queue.length > 0 && Store.hasActiveApiKey()) {
            const self = this;
            setTimeout(function () { self.processNext(); }, 800);
          }
        },

        persist: function () {
          Store.saveTaskState(this.state);
        },

        enqueueOrAppend: function (cmd) {
          if (!cmd || typeof cmd !== 'object') return;
          const action = String(cmd.action || 'new').toLowerCase();

          if (action === 'append' && this.state.running) {
            const note = String(cmd.note || cmd.query || '').trim();
            if (note) {
              this.state.running.notes = (this.state.running.notes || []).concat([note]);
              if (cmd.query && String(cmd.query).trim()) {
                this.state.running.extraQueries = (this.state.running.extraQueries || []).concat([String(cmd.query).trim()]);
              }
              this.state.running.merged = true;
              this.persist();
              this.renderUI();
              Logger.info('task', '已将补充指令合并至当前执行任务', { id: this.state.running.id, note: note });
              UI.toast(t('taskToastAppended', { note: note.slice(0, 24) }), 'info');
            }
            return;
          }

          const title = String(cmd.title || cmd.query || t('taskDefaultTitle')).trim().slice(0, 32);
          const query = String(cmd.query || title).trim();
          const task = {
            id: 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            category: String(cmd.category || 'general'),
            title: title,
            query: query,
            notes: [],
            extraQueries: [],
            merged: false,
            status: 'queued',
            stage: t('taskStageQueued'),
            sources: [],
            result: '',
            spokenSummary: '',
            createdAt: Date.now(),
            finishedAt: 0
          };
          this.state.queue.push(task);
          this.appendLog('added', task.title, task.category, 'Added to task queue');
          this.persist();
          this.renderUI();
          Logger.info('task', '新任务已加入后台队列', { id: task.id, title: task.title, queueLen: this.state.queue.length });
          this.processNext();
          return task.id;
        },

        cancelTask: function (taskId) {
          if (!this.state) return;
          if (!Array.isArray(this.state.runningList)) this.state.runningList = [];
          const target = taskId
            ? this.state.runningList.find(function (x) { return x.id === taskId; })
            : (this.state.runningList[0] || this.state.running);
          if (!target) return;
          target._cancelled = true;
          target.status = 'cancelled';
          this.state.runningList = this.state.runningList.filter(function (x) { return x.id !== target.id; });
          this.state.running = this.state.runningList[0] || null;
          this.isProcessing = this.state.runningList.length > 0;
          this.appendLog('cancelled', target.title, target.category || 'general', 'Cancelled by user');
          this.persist();
          this.renderUI();
          Logger.info('task', '用户已取消当前后台任务', { id: target.id, title: target.title });
          if (typeof UI !== 'undefined' && UI.toast) {
            UI.toast(t('taskCancelledToast', { title: target.title }), 'info');
          }
          this.processNext();
        },

        cancelRunning: function () {
          this.cancelTask();
        },

        removeQueued: function (taskId) {
          this.state.queue = this.state.queue.filter(function (item) { return item.id !== taskId; });
          this.persist();
          this.renderUI();
        },

        deleteCompleted: function (taskId) {
          this.state.completed = this.state.completed.filter(function (item) { return item.id !== taskId; });
          this.persist();
          this.renderUI();
        },

        rerunCompleted: function (taskId) {
          const hit = this.state.completed.find(function (item) { return item.id === taskId; });
          if (!hit) return;
          this.enqueueOrAppend({ action: 'new', title: hit.title, query: hit.query });
        },

        findTaskSnapshotById: function (taskId) {
          if (!taskId) return null;
          const all = []
            .concat(this.state.running ? [this.state.running] : [])
            .concat(this.state.queue || [])
            .concat(this.state.completed || []);
          const hit = all.find(function (item) { return item && item.id === taskId; });
          if (!hit) return null;
          return {
            id: String(hit.id),
            title: String(hit.title || t('taskDefaultTitle')),
            query: String(hit.query || ''),
            notes: Array.isArray(hit.notes) ? hit.notes.slice() : [],
            status: String(hit.status || 'completed'),
            result: String(hit.result || ''),
            spokenSummary: String(hit.spokenSummary || ''),
            sources: Array.isArray(hit.sources)
              ? hit.sources.map(function (s) {
                return typeof s === 'string'
                  ? { title: s.replace(/^https?:\/\//, '').split('/')[0], url: s }
                  : { title: String(s.title || ''), url: String(s.url || '') };
              })
              : [],
            createdAt: Number(hit.createdAt) || Date.now(),
            finishedAt: Number(hit.finishedAt) || Date.now()
          };
        },

        collectArchivedTasksForTurns: function (turns) {
          const archived = [];
          const seen = new Set();
          const list = Array.isArray(turns) ? turns : [];
          for (let i = 0; i < list.length; i++) {
            const tr = list[i];
            if (tr && tr.taskId && !seen.has(tr.taskId)) {
              seen.add(tr.taskId);
              const snap = this.findTaskSnapshotById(tr.taskId);
              if (snap) {
                archived.push(snap);
              } else {
                // 若原任务已不在队列中，仍保留最小引用信息确保档案不丢失
                archived.push({
                  id: String(tr.taskId),
                  title: String(tr.taskTitle || t('taskDefaultTitle')),
                  query: '',
                  notes: [],
                  status: 'completed',
                  result: String(tr.text || ''),
                  spokenSummary: String(tr.text || ''),
                  sources: [],
                  createdAt: Number(tr.at) || Date.now(),
                  finishedAt: Number(tr.at) || Date.now()
                });
              }
            }
          }
          return archived;
        },

        saveToVault: function (taskId) {
          const hit = this.state.completed.find(function (item) { return item.id === taskId; });
          if (!hit) return;
          const points = String(hit.result || '')
            .split(/\n+/)
            .map(function (s) { return s.replace(/^[-*•\d.\s]+/, '').trim(); })
            .filter(Boolean)
            .slice(0, 6);
          const sourceLines = (hit.sources || []).map(function (s) {
            return (s.title ? (s.title + ' - ') : '') + s.url;
          });
          const assistantFull = hit.result + (sourceLines.length ? ('\n\n' + t('taskSourcesTitle') + '：\n' + sourceLines.join('\n')) : '');
          const snap = this.findTaskSnapshotById(hit.id);
          const card = {
            id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            createdAt: Date.now(),
            title: hit.title,
            topic: t('taskVaultTopic'),
            points: points,
            todos: [],
            transcript: [
              { role: 'user', text: hit.query + (hit.notes && hit.notes.length ? (' (' + hit.notes.join('; ') + ')') : ''), at: hit.createdAt },
              { role: 'assistant', text: hit.spokenSummary || hit.result || '', at: hit.finishedAt || Date.now(), taskId: hit.id, taskTitle: hit.title }
            ],
            archivedTasks: snap ? [snap] : []
          };
          AppState.memories = Store.saveMemories([card].concat(AppState.memories));
          UI.renderVaultTab();
          UI.toast(t('taskToastSavedVault', { title: card.title }), 'success');
        },

        normalizeSources: function (rawSources, fallbackText) {
          const list = [];
          const seen = new Set();
          if (Array.isArray(rawSources)) {
            for (let i = 0; i < rawSources.length; i++) {
              const item = rawSources[i];
              if (typeof item === 'string' && /^https?:\/\//i.test(item.trim())) {
                const u = item.trim();
                if (!seen.has(u)) {
                  seen.add(u);
                  list.push({ title: u.replace(/^https?:\/\//, '').split('/')[0], url: u });
                }
              } else if (item && typeof item === 'object' && item.url && /^https?:\/\//i.test(String(item.url).trim())) {
                const u = String(item.url).trim();
                if (!seen.has(u)) {
                  seen.add(u);
                  list.push({
                    title: String(item.title || u.replace(/^https?:\/\//, '').split('/')[0]).trim(),
                    url: u
                  });
                }
              }
            }
          }
          // 从正文中补充提取可能遗漏的链接
          const urlMatches = String(fallbackText || '').match(/https?:\/\/[^\s)\]>"'，。；！？]+/gi) || [];
          for (let j = 0; j < urlMatches.length; j++) {
            const u = urlMatches[j].replace(/[.,;:!?]+$/, '');
            if (!seen.has(u)) {
              seen.add(u);
              list.push({ title: u.replace(/^https?:\/\//, '').split('/')[0], url: u });
            }
          }
          return list.slice(0, 12);
        },

        cleanTextForSpeech: function (text) {
          return String(text || '')
            .replace(/https?:\/\/[^\s)\]>"'，。；！？]+/gi, '')
            .replace(/[#*`>\[\]]+/g, '')
            .replace(/\s+/g, ' ')
            .trim();
        },

        base64ToBlob: function (b64, mimeType) {
          const bin = atob(b64);
          const len = bin.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
          return new Blob([bytes], { type: mimeType || 'image/png' });
        },

        generateImageWithProvider: async function (prompt, aspectRatio) {
          const active = Store.getActiveProviderConfig();
          const pid = active.providerId;
          const cfg = active.config || {};
          const key = String(cfg.apiKey || '').trim();

          if (pid !== 'openai' && pid !== 'gemini') {
            return {
              ok: false,
              unsupported: true,
              message: '当前使用的模型不支持生成图片，请在工作台「模型与密钥」中切换为 GPT (OpenAI) 或 Gemini 后再试。'
            };
          }
          if (!key) {
            return { ok: false, message: '未配置当前厂商的 API Key，无法生成图片。' };
          }

          const cleanPrompt = String(prompt || '').trim();
          if (!cleanPrompt) {
            return { ok: false, message: '缺少图片描述提示词。' };
          }

          if (pid === 'openai') {
            let endpoint = 'https://api.openai.com/v1/images/generations';
            if (cfg.baseUrl && cfg.baseUrl.trim()) {
              const b = cfg.baseUrl.trim().replace(/\/+$/, '');
              endpoint = /\/chat\/completions$/i.test(b)
                ? b.replace(/\/chat\/completions$/i, '/images/generations')
                : (/\/images\/generations$/i.test(b) ? b : (b + '/images/generations'));
            }
            const size = aspectRatio === '16:9' ? '1536x1024' : (aspectRatio === '9:16' ? '1024x1536' : '1024x1024');
            const tryModels = ['gpt-image-1', 'dall-e-3'];
            let lastErr = '';
            for (let i = 0; i < tryModels.length; i++) {
              const m = tryModels[i];
              const body = { model: m, prompt: cleanPrompt, n: 1, size: m === 'dall-e-3' ? '1024x1024' : size };
              if (m === 'dall-e-3') body.response_format = 'b64_json';
              const resp = await fetch(endpoint, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': 'Bearer ' + key
                },
                body: JSON.stringify(body)
              });
              if (!resp.ok) {
                const errTxt = await resp.text().catch(function () { return ''; });
                lastErr = 'HTTP ' + resp.status + ' ' + errTxt.slice(0, 140);
                continue;
              }
              const data = await resp.json();
              const item = data && Array.isArray(data.data) ? data.data[0] : null;
              if (item && item.b64_json) {
                return { ok: true, blob: this.base64ToBlob(item.b64_json, 'image/png'), provider: 'GPT' };
              }
              if (item && item.url) {
                const imgResp = await fetch(item.url);
                if (imgResp.ok) {
                  return { ok: true, blob: await imgResp.blob(), provider: 'GPT' };
                }
              }
              lastErr = 'OpenAI 未返回图片数据';
            }
            return { ok: false, message: 'GPT 生成图片失败：' + lastErr };
          }

          if (pid === 'gemini') {
            const base = (cfg.baseUrl && cfg.baseUrl.trim())
              ? cfg.baseUrl.trim().replace(/\/+$/, '')
              : 'https://generativelanguage.googleapis.com/v1beta';
            const imgModel = 'gemini-2.5-flash-image';
            const endpoint = base + '/models/' + encodeURIComponent(imgModel) + ':generateContent';
            const resp = await fetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': key
              },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: cleanPrompt }] }],
                generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
              })
            });
            if (!resp.ok) {
              const errTxt = await resp.text().catch(function () { return ''; });
              return { ok: false, message: 'Gemini 生成图片失败：HTTP ' + resp.status + ' ' + errTxt.slice(0, 140) };
            }
            const data = await resp.json();
            const cands = (data && Array.isArray(data.candidates)) ? data.candidates : [];
            for (let c = 0; c < cands.length; c++) {
              const parts = (cands[c] && cands[c].content && Array.isArray(cands[c].content.parts)) ? cands[c].content.parts : [];
              for (let p = 0; p < parts.length; p++) {
                const inline = parts[p] && (parts[p].inlineData || parts[p].inline_data);
                if (inline && inline.data) {
                  const mime = inline.mimeType || inline.mime_type || 'image/png';
                  return { ok: true, blob: this.base64ToBlob(inline.data, mime), provider: 'Gemini' };
                }
              }
            }
            return { ok: false, message: 'Gemini 未返回图片数据，请检查模型权限或稍后重试。' };
          }

          return { ok: false, message: '不支持的生图服务商。' };
        },

        runAgentTool: async function (toolName, args, collectedSources, taskId) {
          const name = String(toolName || '').trim().toLowerCase();
          const a = (args && typeof args === 'object') ? args : {};
          try {
            if (name === 'search_vault') {
              const q = String(a.query || a.keyword || '').trim().toLowerCase();
              const tokens = q.split(/[\s,，。；;、]+/).filter(function (w) { return w.length >= 2; });
              const cards = Array.isArray(AppState.memories) ? AppState.memories : [];
              const scored = cards.map(function (c) {
                const hay = [
                  c.title || '',
                  c.topic || '',
                  (c.points || []).join(' '),
                  (c.todos || []).map(function (td) { return td.text || ''; }).join(' '),
                  (c.transcript || []).map(function (tr) { return tr.text || ''; }).join(' ')
                ].join(' ').toLowerCase();
                let score = 0;
                if (q && hay.indexOf(q) !== -1) score += 5;
                for (let i = 0; i < tokens.length; i++) {
                  if (hay.indexOf(tokens[i]) !== -1) score += 2;
                }
                return { card: c, score: score };
              }).filter(function (x) { return q ? x.score > 0 : true; })
                .sort(function (x, y) { return y.score - x.score || (y.card.createdAt - x.card.createdAt); })
                .slice(0, 3);
              if (!scored.length) return 'No matching records found in local Memory Vault.';
              return scored.map(function (x) {
                const c = x.card;
                return '[Memory: ' + (c.title || 'Untitled') + ' | Topic: ' + (c.topic || '') + '] Points: ' +
                  (c.points || []).slice(0, 4).join('; ');
              }).join('\n');
            }

            if (name === 'get_profile') {
              const prof = typeof UserProfile !== 'undefined' ? UserProfile.load() : null;
              if (!prof) return 'User profile is empty.';
              return 'User Profile Summary: ' + (prof.summary || 'None') +
                ' | Preferences: ' + (prof.preferences || []).slice(0, 6).map(function (x) { return x.text; }).join('; ') +
                ' | Focus: ' + (prof.focusTopics || []).slice(0, 6).map(function (x) { return x.text; }).join('; ');
            }

            if (name === 'get_weather') {
              const res = await RealtimeDataService.executeQuery(Object.assign({ service: 'weather' }, a));
              return res.ok ? res.contextLine : ('Weather lookup failed: ' + (res.spokenFallback || 'error'));
            }

            if (name === 'get_fx') {
              const res = await RealtimeDataService.executeQuery(Object.assign({ service: 'fx' }, a));
              return res.ok ? res.contextLine : ('FX lookup failed: ' + (res.spokenFallback || 'error'));
            }

            if (name === 'get_crypto') {
              const res = await RealtimeDataService.executeQuery(Object.assign({ service: 'crypto' }, a));
              return res.ok ? res.contextLine : ('Crypto lookup failed: ' + (res.spokenFallback || 'error'));
            }

            if (name === 'get_stock') {
              const res = await RealtimeDataService.executeQuery(Object.assign({ service: 'stock' }, a));
              return res.ok ? res.contextLine : ('Stock lookup failed: ' + (res.spokenFallback || 'error'));
            }

            if (name === 'read_current_doc') {
              const doc = (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.currentDoc) ? WorkModePdfReader.currentDoc : null;
              if (!doc || !doc.text) return 'No PDF or TXT document is currently open in the reader.';
              const kw = String(a.query || a.keyword || '').trim().toLowerCase();
              const full = String(doc.text || '');
              if (kw) {
                const idx = full.toLowerCase().indexOf(kw);
                if (idx !== -1) {
                  return '[Doc: ' + doc.fileName + '] Excerpt around "' + kw + '":\n' +
                    full.slice(Math.max(0, idx - 400), Math.min(full.length, idx + 1800));
                }
              }
              return '[Doc: ' + doc.fileName + ' (' + full.length + ' chars)] Opening excerpt:\n' + full.slice(0, 2200);
            }

            if (name === 'fetch_url') {
              const rawUrl = String(a.url || '').trim();
              if (!/^https?:\/\//i.test(rawUrl)) return 'Invalid URL (must start with http:// or https://).';
              const timer = null;
              try {
                const fetched = await WebFetcher.fetchReadableUrl(rawUrl, { timeoutMs: 12000, withImages: true });
                if (!fetched || !fetched.ok) {
                  return '[Fetch Notice: ' + rawUrl + ' | status=' + (fetched && fetched.status ? fetched.status : 0) + '] Unable to retrieve this specific URL directly right now. Do NOT guess or fabricate page contents; try another public source/URL or answer helpfully from verified context and local memory while clearly noting what was unverified.';
                }
                const rawTxt = fetched.text;
                const pageImages = this.extractWebImageLinks(rawTxt, rawUrl, 8);
                const cleanedLines = rawTxt
                  .replace(/\r\n/g, '\n')
                  .split('\n')
                  .map(function (ln) { return ln.trim(); })
                  .filter(function (ln) {
                    if (!ln) return false;
                    if (/^(cookie|privacy policy|terms of use|sign in|log in|subscribe|advertisement|skip to content)$/i.test(ln)) return false;
                    return true;
                  });
                const dedupedLines = [];
                for (let li = 0; li < cleanedLines.length; li++) {
                  if (li > 0 && cleanedLines[li] === cleanedLines[li - 1]) continue;
                  dedupedLines.push(cleanedLines[li]);
                }
                const txt = dedupedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
                if (!txt || txt.length < 30) {
                  return '[Webpage: ' + rawUrl + '] Minimal or empty text retrieved; do not guess missing details—check other relevant sources or provide a grounded response with clear scope boundaries.';
                }
                const titleLine = dedupedLines.find(function (ln) { return ln.length >= 4 && ln.length <= 100 && !/^https?:\/\//i.test(ln); });
                const hostLabel = rawUrl.replace(/^https?:\/\//i, '').split('/')[0];
                if (Array.isArray(collectedSources)) {
                  collectedSources.push({ title: titleLine ? (hostLabel + ' · ' + titleLine.slice(0, 48)) : hostLabel, url: rawUrl });
                }
                const imgSection = pageImages.length
                  ? ('\n\n[Extracted Images from Webpage (' + pageImages.length + ')]:\n' + pageImages.map(function (im, idx) {
                      return (idx + 1) + '. ![' + im.alt + '](' + im.url + ')';
                    }).join('\n'))
                  : '';
                const bodyBudget = 28000;
                const excerpt = txt.length > bodyBudget
                  ? (txt.slice(0, bodyBudget) + '\n\n[... truncated after ' + bodyBudget + ' chars of ' + txt.length + ' total ...]')
                  : txt;
                return '[Webpage: ' + rawUrl + ' | Length: ' + txt.length + ' chars | Images: ' + pageImages.length + ']\n' + excerpt + imgSection;
              } finally {
                if (timer) clearTimeout(timer);
              }
            }

            if (name === 'load_skill') {
              const sid = String(a.id || a.name || '').trim();
              const skill = (typeof SkillStore !== 'undefined') ? SkillStore.getById(sid) : null;
              if (!skill || skill.enabled === false) {
                return 'Skill not found or disabled: ' + sid;
              }
              Logger.info('task', '已按需加载 Skill 手册', { id: skill.id, name: skill.name, chars: skill.instructions.length });
              return '[SKILL LOADED: ' + skill.name + ' (' + skill.id + ')]\nFollow these SOP instructions carefully:\n\n' + skill.instructions;
            }

            if (name === 'search_images') {
              const rawQ = String(a.query || a.q || a.keyword || task.query || '').trim();
              if (!rawQ) return 'Missing search query for search_images.';
              const limit = Math.min(4, Math.max(1, Number(a.limit) || 3));
              const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
              const timer = controller ? setTimeout(function () { controller.abort(); }, 11000) : null;
              const found = [];
              const seen = new Set();

              const isImgUrl = function (u) {
                const s = String(u || '').trim();
                if (!/^https?:\/\//i.test(s)) return false;
                if (typeof UI !== 'undefined' && UI.isSafeMediaUrl && !UI.isSafeMediaUrl(s, 'image')) return false;
                const clean = s.split('#')[0].split('?')[0].toLowerCase();
                if (/\.(png|jpe?g|gif|webp|avif|bmp)$/.test(clean)) return true;
                return /(images\.unsplash\.com|images\.pexels\.com|upload\.wikimedia\.org|i\.imgur\.com|picsum\.photos)/i.test(s);
              };

              const addImg = function (url, alt, sourceUrl) {
                if (found.length >= limit) return;
                const cleanU = String(url || '').trim().replace(/[),.;!?]+$/, '');
                if (!isImgUrl(cleanU) || seen.has(cleanU)) return;
                seen.add(cleanU);
                found.push({
                  url: cleanU,
                  alt: String(alt || rawQ).replace(/\s+/g, ' ').trim().slice(0, 80) || rawQ,
                  sourceUrl: /^https?:\/\//i.test(String(sourceUrl || '')) ? String(sourceUrl).trim() : cleanU
                });
              };

              try {
                const searchUrls = [
                  'http://www.bing.com/images/search?q=' + encodeURIComponent(rawQ),
                  'http://duckduckgo.com/?q=' + encodeURIComponent(rawQ + ' filetype:jpg OR filetype:png')
                ];
                for (let idx = 0; idx < searchUrls.length && found.length < limit; idx++) {
                  try {
                    const fetched = await WebFetcher.fetchReadableUrl(searchUrls[idx], {
                      signal: controller ? controller.signal : undefined,
                      timeoutMs: 10000
                    });
                    if (!fetched || !fetched.ok) continue;
                    const txt = fetched.text;
                    if (!txt) continue;

                    // 1) Markdown 图片语法 ![alt](url)
                    const mdImgRe = /!\[([^\]]{0,120})\]\((https?:\/\/[^)\s]+)\)/gi;
                    let m;
                    while ((m = mdImgRe.exec(txt)) !== null && found.length < limit) {
                      addImg(m[2], m[1] || rawQ, m[2]);
                    }

                    // 2) [img: url alt] 标记
                    const tagImgRe = /\[(?:image|img)\s*[:：]\s*([^\]\s]+)(?:\s+([^\]]+))?\]/gi;
                    while ((m = tagImgRe.exec(txt)) !== null && found.length < limit) {
                      addImg(m[1], m[2] || rawQ, m[1]);
                    }

                    // 3) 裸露图片直链
                    const rawImgRe = /https?:\/\/[^\s<>)"'\]]+\.(?:png|jpe?g|gif|webp|avif)(?:\?[^\s<>)"'\]]*)?/gi;
                    while ((m = rawImgRe.exec(txt)) !== null && found.length < limit) {
                      addImg(m[0], rawQ, m[0]);
                    }
                  } catch (subErr) {
                    Logger.debug('task.search_images', '公开图片检索通道尝试未命中', {
                      channel: idx + 1,
                      error: subErr && subErr.message ? subErr.message : String(subErr)
                    });
                  }
                }
              } finally {
                if (timer) clearTimeout(timer);
              }

              if (!found.length) {
                return 'Image search for "' + rawQ + '" found 0 direct public image URLs via open web retrieval. Do NOT invent image URLs; state clearly that no direct public image link was found and suggest trying another keyword or using generate_image if an AI-generated image is needed.';
              }

              if (Array.isArray(collectedSources)) {
                found.forEach(function (item) {
                  collectedSources.push({ title: item.alt || rawQ, url: item.sourceUrl || item.url });
                });
              }

              return [
                'Found ' + found.length + ' public candidate image(s) for "' + rawQ + '" (external links may be subject to host hotlink/CORS rules; include these exact URLs and note sources honestly):',
                found.map(function (item, i) {
                  return (i + 1) + '. ![' + item.alt + '](' + item.url + ') | Source: ' + item.sourceUrl;
                }).join('\n')
              ].join('\n');
            }

            if (name === 'generate_image') {
              const imgPrompt = String(a.prompt || a.description || '').trim();
              const ratio = String(a.aspect_ratio || '1:1').trim();
              const res = await this.generateImageWithProvider(imgPrompt, ratio);
              Logger.info('task', 'generate_image 工具返回', { ok: !!res.ok, provider: res.provider || '', error: res.ok ? '' : (res.message || '') });
              if (!res.ok) {
                UI.toast(res.message || 'Image generation failed', 'error');
                return res.message || 'Image generation failed.';
              }
              if (taskId && res.blob) {
                TransientImageStore.add(taskId, res.blob, { prompt: imgPrompt, provider: res.provider });
              }
              return 'Image generated successfully via ' + res.provider + ' and attached to the task card (transient in-memory preview only; not persisted). Prompt used: ' + imgPrompt;
            }

            return 'Unknown tool: ' + name;
          } catch (err) {
            const rawErr = err && err.message ? err.message : String(err);
            const friendlyErr = /abort/i.test(rawErr) ? '外部站点访问超时或被网络阻断，已跳过该链接' : rawErr;
            return 'Tool "' + name + '" notice: ' + friendlyErr;
          }
        },

        extractWebImageLinks: function (rawText, baseUrl, maxCount) {
          const text = String(rawText || '');
          const limit = Math.max(1, Number(maxCount) || 8);
          const out = [];
          const seen = new Set();
          let baseObj = null;
          try { baseObj = new URL(String(baseUrl || '')); } catch (e) {}

          const resolveUrl = function (u) {
            const raw = String(u || '').trim().replace(/^<|>$/g, '').replace(/[),.;!?]+$/, '');
            if (!raw || /^data:|^blob:|^javascript:/i.test(raw)) return '';
            if (/^https?:\/\//i.test(raw)) return raw;
            if (baseObj) {
              try { return new URL(raw, baseObj.href).href; } catch (e) { return ''; }
            }
            return '';
          };

          const isLikelyContentImage = function (absUrl, alt) {
            if (!absUrl) return false;
            if (typeof UI !== 'undefined' && UI.isSafeMediaUrl && !UI.isSafeMediaUrl(absUrl, 'image')) return false;
            const lower = absUrl.toLowerCase();
            if (/\/(favicon|sprite|spacer|pixel|tracking|beacon|1x1|blank|logo[-_]?small)\b/i.test(lower)) return false;
            if (/\.svg(\?|$)/i.test(lower) && /icon|logo|badge|arrow|chevron/i.test(lower + ' ' + String(alt || ''))) return false;
            return true;
          };

          const pushImg = function (rawU, altText) {
            if (out.length >= limit) return;
            const abs = resolveUrl(rawU);
            if (!abs || seen.has(abs) || !isLikelyContentImage(abs, altText)) return;
            seen.add(abs);
            const cleanAlt = String(altText || '')
              .replace(/^Image\s*\d+\s*[:：-]?\s*/i, '')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 90) || '网页图片';
            out.push({ url: abs, alt: cleanAlt });
          };

          // 1) Markdown 图片语法 ![alt](url) 或 [![alt](imgUrl)](linkUrl)
          const mdImgRe = /!\[([^\]]{0,140})\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g;
          let m;
          while ((m = mdImgRe.exec(text)) !== null && out.length < limit) {
            pushImg(m[2], m[1]);
          }

          // 2) Jina Images Summary 列表行：- [Image 1: alt](url) 或 - ![alt](url)
          const jinaSummaryRe = /^[-*]\s*\[(?:Image\s*\d+\s*[:：-]?\s*)?([^\]]{0,140})\]\((https?:\/\/[^)\s]+)\)/gim;
          while ((m = jinaSummaryRe.exec(text)) !== null && out.length < limit) {
            if (/\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?|$)/i.test(m[2]) || /\/images?\/|cdn|media|upload|img|photo|static/i.test(m[2])) {
              pushImg(m[2], m[1]);
            }
          }

          // 3) 裸露图片直链
          const rawImgRe = /https?:\/\/[^\s<>)"'\]]+\.(?:png|jpe?g|gif|webp|avif)(?:\?[^\s<>)"'\]]*)?/gi;
          while ((m = rawImgRe.exec(text)) !== null && out.length < limit) {
            pushImg(m[0], '');
          }

          return out;
        },

        executeWithCurrentModel: async function (task, myToken) {
          const active = Store.getActiveProviderConfig();
          const replyLang = t('llmReplyLang');
          const maxSteps = TASK_MAX_RESEARCH_ROUNDS;
          const collectedSources = [];
          const observations = [];
          task.round = 0;
          task.maxRounds = maxSteps;
          task.agentSteps = [];

          // 书签优先抓取（Priority First）：先抓已启用书签，保留原有抓取链路并在后续合并两者数据
          if (typeof BookmarkStore !== 'undefined' && typeof fetch === 'function') {
            const enabledBookmarks = BookmarkStore.getEnabled().slice(0, BookmarkStore.MAX_PRIORITY_FETCH || 5);
            if (enabledBookmarks.length > 0) {
              task.stage = t('taskStageFetching', { round: 0 }) + ' [书签优先]';
              this.persist();
              this.renderUI();

              const bmResults = await Promise.all(enabledBookmarks.map(async function (bm) {
                if (myToken !== undefined && myToken !== TaskBrain.currentRunToken) return null;
                const timer = null;
                try {
                  const fetched = await WebFetcher.fetchReadableUrl(bm.url, { timeoutMs: 10000, withImages: true });
                  if (!fetched || !fetched.ok) {
                    return '[Bookmark Priority | Tag: ' + bm.tag + ' | Title: ' + bm.title + ' | URL: ' + bm.url + ']\nFetch failed (HTTP ' + (fetched && fetched.status ? fetched.status : 0) + '). Do not fabricate contents.';
                  }
                  const rawTxt = fetched.text;
                  const bmImages = TaskBrain.extractWebImageLinks(rawTxt, bm.url, 6);
                  const cleanedLines = rawTxt
                    .replace(/\r\n/g, '\n')
                    .split('\n')
                    .map(function (ln) { return ln.trim(); })
                    .filter(function (ln) {
                      if (!ln) return false;
                      if (/^(cookie|privacy policy|terms of use|sign in|log in|subscribe|advertisement|skip to content)$/i.test(ln)) return false;
                      return true;
                    });
                  const dedupedLines = [];
                  for (let li = 0; li < cleanedLines.length; li++) {
                    if (li > 0 && cleanedLines[li] === cleanedLines[li - 1]) continue;
                    dedupedLines.push(cleanedLines[li]);
                  }
                  const txt = dedupedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
                  if (!txt || txt.length < 25) {
                    return '[Bookmark Priority | Tag: ' + bm.tag + ' | Title: ' + bm.title + ' | URL: ' + bm.url + ']\nRetrieved minimal or empty text content.';
                  }
                  collectedSources.push({ title: '[' + bm.tag + '] ' + bm.title, url: bm.url });
                  const bmImgSection = bmImages.length
                    ? ('\n\n[Extracted Images from Bookmark (' + bmImages.length + ')]:\n' + bmImages.map(function (im, idx) {
                        return (idx + 1) + '. ![' + im.alt + '](' + im.url + ')';
                      }).join('\n'))
                    : '';
                  const budget = 10000;
                  const excerpt = txt.length > budget
                    ? (txt.slice(0, budget) + '\n\n[... truncated after ' + budget + ' chars of ' + txt.length + ' total ...]')
                    : txt;
                  const notePart = bm.note ? (' | Note: ' + bm.note) : '';
                  return '[Bookmark Priority | Tag: ' + bm.tag + ' | Title: ' + bm.title + notePart + ' | URL: ' + bm.url + ' | Images: ' + bmImages.length + ']\n' + excerpt + bmImgSection;
                  return '[Bookmark Priority | Tag: ' + bm.tag + ' | Title: ' + bm.title + ' | URL: ' + bm.url + ']\nFetch error: ' + (bmErr && bmErr.message ? bmErr.message : String(bmErr));
                } finally {
                  if (timer) clearTimeout(timer);
                }
              }));

              for (let bi = 0; bi < bmResults.length; bi++) {
                if (bmResults[bi]) observations.push(bmResults[bi]);
              }
              Logger.info('task', '书签优先抓取完成', { id: task.id, count: enabledBookmarks.length, obsCount: observations.length });
            }
          }

          const toolsSpec = [
            'Available local tools you may call when external/local info is genuinely needed:',
            '- search_vault: {"query":"keywords"} — search user\'s local Memory Vault cards.',
            '- get_profile: {} — read user\'s long-term profile & preferences.',
            '- get_weather: {"city":"city name","days":1} — live weather via Open-Meteo.',
            '- get_fx: {"from":"USD","to":"CNY","amount":1} — live exchange rate via Frankfurter.',
            '- get_crypto: {"coin":"bitcoin","vs":"usd"} — live crypto price via CoinGecko.',
            '- get_stock: {"symbols":["AAPL","NVDA"]} — live stock price quote.',
            '- read_current_doc: {"query":"optional keyword"} — read excerpt from the currently open PDF/TXT document.',
            '- fetch_url: {"url":"https://..."} — fetch clean text content of a specific public web URL.',
            '- search_images: {"query":"search keywords","limit":3} — search public web for candidate image URLs (returns up to 3-4 verified URLs with sources; never fabricate image URLs).',
            '- generate_image: {"prompt":"detailed visual prompt","aspect_ratio":"1:1|16:9|9:16"} — generate an image (ONLY supported when active provider is GPT/OpenAI or Gemini; images are kept in memory only).',
            '- load_skill: {"id":"skill-id"} — load the full Markdown SOP instructions for an enabled user skill before executing it.',
            (function () { return (typeof ServiceRegistry !== 'undefined') ? ServiceRegistry.getAgentToolSpec() : ''; })()
          ].join('\n');

          for (let step = 1; step <= maxSteps; step++) {
            if (myToken !== undefined && myToken !== this.currentRunToken) {
              return { answer: '', sources: [] };
            }

            task.round = step;
            const isFinalStep = (step === maxSteps);
            task.stage = isFinalStep
              ? t('taskStageSummarizing')
              : t('taskStageEvaluating', { round: step });
            this.persist();
            this.renderUI();

            const extras = []
              .concat(task.notes || [])
              .concat(task.extraQueries || [])
              .filter(Boolean);
            const fullTaskInstruction = extras.length
              ? (task.query + '\nAdditional instructions / supplements: ' + extras.join('; '))
              : task.query;

            const system = [
              'You are Ayn\'s multi-step background Agent Loop executor (Step ' + step + '/' + maxSteps + ').',
              'Execute the user\'s task thoroughly, accurately, and factually in ' + replyLang + '.',
              toolsSpec,
              (function () {
                const idx = (typeof SkillStore !== 'undefined') ? SkillStore.getPromptIndex() : '';
                if (!idx) return '';
                return 'Enabled Skills Catalog (if the task matches a skill and you have NOT loaded it yet in Previous Tool Observations, call load_skill first):\n' + idx;
              })(),
              'Comprehensive Research Quality & Accuracy Rules:',
              '- Break complex or multi-angle research into clear sub-questions (core conclusion, key evidence/comparison, risks or blind spots, and actionable next steps).',
              '- Ground factual claims, numbers, dates, and comparisons in verified tool observations or local vault/doc context; cross-check across sources when possible and highlight any conflicts or uncertainties instead of smoothing them over.',
              '- Priority Bookmark & Research Merging: When [Bookmark Priority ...] observations are present alongside subsequent tool observations, treat enabled bookmarks as priority reference sources, keep existing tool flows unchanged, and merge both sets of data clearly—preserving bookmark tags/titles, highlighting agreements or conflicts, and honestly noting any bookmark or URL that failed to fetch.',
              '- Never fabricate URLs, statistics, or quotes, and never treat unverified/blocked pages or search result pages as confirmed facts.',
              '- "Never Leave User Empty-Handed" Rule: If external web fetching/search fails, times out, is blocked, or returns sparse/partial results, NEVER give up with a dead-end error or invent fake facts. Instead: (1) use whatever valid observations, bookmarks, local Memory Vault (`search_vault`), user profile, or current document (`read_current_doc`) are available, (2) give practical analytical framing, key dimensions/angles to check, or actionable next steps for the user\'s question, and (3) clearly and concisely note which external items could not be verified live.',
              '- Keep tone calm, clear, and focused—helping the user cut through noise and take steady next steps without fluff or alarmism.',
              isFinalStep
                ? 'THIS IS THE FINAL STEP. You MUST set "status":"done", "tool":"none", and synthesize the complete, well-structured final report now.'
                : 'If the user asks to generate/draw/create an image and you have NOT yet called generate_image in Previous Tool Observations, you MUST set "status":"continue" and call "tool":"generate_image" with a detailed visual prompt first—NEVER claim an image was generated without calling generate_image. For multi-part or verifiable research tasks, gather sufficient evidence before concluding; once sufficient or no further tool adds value, set "status":"done" and provide a thorough "answer".',
              'Report Structure & Formatting Rules for "answer":',
              '- When summarizing news, headlines, international/world news, or multi-item lists from fetched pages/observations, include ALL distinct items found in the fetched data (such as 8-15+ items if present) rather than arbitrarily truncating or summarizing down to 3 items unless the user explicitly requested a top-3 summary.',
              '- When summarizing news, headlines, international/world news, or multi-item lists from fetched pages/observations, include ALL distinct items found in the fetched data (such as 8-15+ items if present) rather than arbitrarily truncating or summarizing down to 3 items unless the user explicitly requested a top-3 summary.',
              '- Every key claim should be specific and actionable, with exact source URLs listed in "sources".',
              '- Preserving Webpage Images: When fetched observations contain [Extracted Images from Webpage ...] or [Extracted Images from Bookmark ...] or relevant Markdown image links (![alt](url)), actively retain and embed the relevant image links (![alt](url)) inside "answer" alongside the corresponding section/item instead of stripping or ignoring images (never invent image URLs).',
              'Output ONLY valid JSON with this exact schema:',
              '{"status":"continue|done","thought":"brief 1-sentence reasoning","tool":"none|search_vault|get_profile|get_weather|get_fx|get_crypto|read_current_doc|fetch_url|search_images|generate_image|load_skill","args":{},"answer":"structured, accurate final report when status is done","sources":[{"title":"source title","url":"https://..."}]}'
            ].join('\n');

            const userContent = observations.length
              ? (fullTaskInstruction + '\n\nPrevious Tool Observations:\n' + observations.join('\n---\n'))
              : fullTaskInstruction;

            let rawOut = '';
            let lastStepErr = null;
            for (let attempt = 1; attempt <= 2; attempt++) {
              if (myToken !== undefined && myToken !== this.currentRunToken) {
                return { answer: '', sources: [] };
              }
              try {
                rawOut = await LLM.call({
                  providerId: active.providerId,
                  config: active.config,
                  tier: 'slow',
                  system: system,
                  messages: [{ role: 'user', content: userContent }],
                  json: true,
                  timeoutMs: 35000
                });
                lastStepErr = null;
                break;
              } catch (callErr) {
                lastStepErr = callErr;
                Logger.warn('task', 'Agent 步骤模型调用网络异常，准备重试', {
                  id: task.id,
                  step: step,
                  attempt: attempt,
                  error: callErr && callErr.message ? callErr.message : String(callErr)
                });
                if (attempt < 2) {
                  task.stage = t('taskStageEvaluating', { round: step }) + ' (重试中…)';
                  this.persist();
                  this.renderUI();
                  await new Promise(function (resolve) { setTimeout(resolve, 1200); });
                }
              }
            }

            if (lastStepErr) {
              Logger.warn('task', '模型调用网络受阻，按降级策略继续完成任务而不中断', {
                id: task.id,
                step: step,
                obsCount: observations.length,
                error: lastStepErr && lastStepErr.message ? lastStepErr.message : String(lastStepErr)
              });
              if (observations.length > 0) {
                return {
                  answer: '部分外部请求因网络环境受限未能全部完成，以下为已获取资料汇总：\n\n' + observations.join('\n\n---\n\n').slice(0, 12000),
                  sources: this.normalizeSources(collectedSources, '')
                };
              }
              return {
                answer: '外部实时抓取或模型响应当前受限，暂未拿到最新联网核验结果。你可以先结合本地记忆库/已有上下文继续探讨，或稍后重试、补充具体网址/关键词。',
                sources: this.normalizeSources(collectedSources, '')
              };
            }

            if (myToken !== undefined && myToken !== this.currentRunToken) {
              return { answer: '', sources: [] };
            }

            let parsed = null;
            try {
              parsed = LLM.extractJson(rawOut);
            } catch (e) {
              return {
                answer: String(rawOut || '').trim(),
                sources: this.normalizeSources(collectedSources, rawOut)
              };
            }

            const status = String((parsed && parsed.status) || 'done').toLowerCase();
            const toolName = String((parsed && parsed.tool) || 'none').toLowerCase();
            const thought = String((parsed && parsed.thought) || '').trim();
            const ans = String((parsed && parsed.answer) || '').trim();
            const modelSources = Array.isArray(parsed && parsed.sources) ? parsed.sources : [];

            task.agentSteps.push({
              step: step,
              thought: thought.slice(0, 120),
              tool: toolName
            });
            Logger.info('task', 'Agent Loop 步骤完成', { id: task.id, step: step, status: status, tool: toolName });

            if (isFinalStep || status === 'done' || toolName === 'none' || !toolName) {
              const allSources = this.normalizeSources(collectedSources.concat(modelSources), ans + '\n' + rawOut);
              return { answer: ans || rawOut.trim(), sources: allSources };
            }

            // Execute requested local tool and feed observation into next loop iteration
            task.stage = t('taskStageFetching', { round: step }) + ' [' + toolName + ']';
            this.persist();
            this.renderUI();

            let obs = '';
            try {
              obs = await this.runAgentTool(toolName, parsed.args, collectedSources, task.id);
            } catch (toolErr) {
              const tMsg = toolErr && toolErr.message ? toolErr.message : String(toolErr);
              Logger.warn('task', '工具执行异常，继续下一轮循环', { id: task.id, step: step, tool: toolName, error: tMsg });
              obs = '[Tool Error: ' + tMsg + ']';
            }
            const argSummary = JSON.stringify(parsed.args || {}).slice(0, 220);
            observations.push('[Step ' + step + ' Tool: ' + toolName + ' | Args: ' + argSummary + ']\n' + String(obs || '').slice(0, 26000));
          }

          return {
            answer: observations.join('\n\n').slice(0, 2000),
            sources: this.normalizeSources(collectedSources, '')
          };
        },

        // 长文本语音摘要：不限制字数，要求语义完整不断句、关键数据齐全、精炼口语化、去掉客套话
        summarizeForSpeech: async function (task, fullAnswer) {
          const active = Store.getActiveProviderConfig();
          const replyLang = t('llmReplyLang');
          const system = [
            'You are Ayn speaking casually to a friend.',
            'Summarize the given task result in ' + replyLang + ' so it can be read aloud naturally via TTS.',
            'STRICT RULES:',
            '1. Keep it SHORT: 2 to 4 spoken sentences, roughly 80-160 Chinese characters (or 50-90 English words). Every sentence must be grammatically complete and end with proper punctuation—never cut off mid-sentence.',
            '2. Say only the core conclusion first, then at most 2-3 of the most important numbers, dates or names. Drop background, caveats, secondary details, lists of examples and anything the listener can read later in the task detail.',
            '3. ZERO pleasantries, greetings, or filler openings (NEVER say "好的", "为你总结如下", "根据查询结果", "关于某某", "Here is the summary", etc.). Jump straight into the substance like a natural chat.',
            '4. Plain spoken paragraphs only—no URLs, no bullet symbols, no Markdown, no asterisks.'
          ].join('\n');

          const out = await LLM.call({
            providerId: active.providerId,
            config: active.config,
            system: system,
            messages: [{ role: 'user', content: 'Task: ' + task.query + '\n\nFull Result:\n' + fullAnswer.slice(0, 8000) }],
            json: false,
            timeoutMs: 22000
          });

          return this.trimToSentences(this.cleanTextForSpeech(out), TASK_SUMMARY_SOFT_MAX_CHARS);
        },

        // 软上限：超长时只保留前面的完整句子，不会出现半句截断
        trimToSentences: function (text, maxChars) {
          const clean = String(text || '').trim();
          if (clean.length <= maxChars) return clean;
          const sentences = tts.splitSentences(clean);
          let out = '';
          for (let i = 0; i < sentences.length; i++) {
            if (out && (out.length + sentences[i].length) > maxChars) break;
            out += (out ? ' ' : '') + sentences[i];
          }
          return out || clean;
        },

        processNext: function () {
          if (!this.state) return;
          if (!Array.isArray(this.state.runningList)) this.state.runningList = [];
          if (!Store.hasActiveApiKey()) { this.renderUI(); return; }
          while (this.state.runningList.length < (this.maxConcurrent || 3) && this.state.queue.length > 0) {
            const nextTask = this.state.queue.shift();
            this._runSingleTask(nextTask);
          }
          this.renderUI();
        },

        _runSingleTask: async function (task) {
          if (!task) return;
          if (!Array.isArray(this.state.runningList)) this.state.runningList = [];
          const myToken = ++this.currentRunToken;
          task._token = myToken;
          task.status = 'running';
          task.stage = 'Running';
          task.runStartedAt = Date.now();
          this.state.runningList.push(task);
          this.state.running = this.state.runningList[0] || null;
          this.isProcessing = this.state.runningList.length > 0;
          this.appendLog('started', task.title, task.category, 'Execution started');
          this.persist();
          this.renderUI();

          try {
            const execRes = await this.executeWithCurrentModel(task, myToken);
            if (task._cancelled || !this.state.runningList.some(function (x) { return x.id === task.id; })) return;

            const answerText = String(execRes.answer || '').trim();
            const speechCandidate = this.cleanTextForSpeech(answerText);
            let spokenText = '';
            let isLongSummarized = false;

            if (speechCandidate.length > 0 && speechCandidate.length <= TASK_SHORT_SPEAK_MAX_CHARS) {
              spokenText = speechCandidate;
            } else if (speechCandidate.length > TASK_SHORT_SPEAK_MAX_CHARS) {
              isLongSummarized = true;
              task.stage = t('taskStageSummarizingLong');
              this.persist();
              this.renderUI();

              try {
                spokenText = await this.summarizeForSpeech(task, answerText);
              } catch (sumErr) {
                Logger.warn('task', '长文本语音摘要提炼失败，按完整句兜底', { error: sumErr && sumErr.message ? sumErr.message : String(sumErr) });
                const sentences = tts.splitSentences(speechCandidate);
                spokenText = this.trimToSentences(sentences.slice(0, 3).join(' ') || speechCandidate, TASK_SUMMARY_SOFT_MAX_CHARS);
              }
              if (myToken !== this.currentRunToken) return;
            }

            task.status = 'completed';
            task.stage = t('taskStageDone');
            if (task._cancelled || !this.state.runningList.some(function (x) { return x.id === task.id; })) return;
            task.result = answerText;
            task.sources = execRes.sources || [];
            task.spokenSummary = spokenText;
            task.finishedAt = Date.now();

            this.state.runningList = this.state.runningList.filter(function (x) { return x.id !== task.id; });
            this.state.running = this.state.runningList[0] || null;
            this.state.completed = [task].concat(this.state.completed || []).slice(0, 50);
            this.state.unreadCount = (this.state.unreadCount || 0) + 1;
            this.isProcessing = this.state.runningList.length > 0;
            this.appendLog('completed', task.title, task.category, 'Finished');
            this.persist();
            this.renderUI();
            this.enqueueFeedItem(task);

            Logger.info('task', '后台任务执行完成并准备播报', {
              id: task.id,
              title: task.title,
              resultChars: answerText.length,
              spokenChars: spokenText.length,
              sourcesCount: task.sources.length,
              summarized: isLongSummarized
            });

            if (typeof orb !== 'undefined' && orb && orb.celebrate) {
              orb.celebrate();
            }
            const generatedImgs = TransientImageStore.get(task.id);
            if (generatedImgs.length > 0) {
              TransientImageStore.openLightbox(generatedImgs[0].url, task.title || '生成图片');
            }

            if (isLongSummarized) {
              UI.toast(t('taskToastDoneLong', { title: task.title }), 'success');
            } else {
              UI.toast(t('taskToastDoneShort', { title: task.title }), 'success');
            }

            /* Surfaced via TaskFeedPipeline unified Markdown bubble */
          } catch (err) {
            if (myToken !== this.currentRunToken) return;
            const errMsg = err && err.message ? err.message : String(err);
            if (task._cancelled) return;
            task.status = 'error';
            task.stage = t('taskStageError');
            task.result = t('taskStageError') + ': ' + errMsg;
            task.finishedAt = Date.now();
            this.state.runningList = this.state.runningList.filter(function (x) { return x.id !== task.id; });
            this.state.running = this.state.runningList[0] || null;
            this.state.completed = [task].concat(this.state.completed || []).slice(0, 50);
            this.state.unreadCount = (this.state.unreadCount || 0) + 1;
            this.isProcessing = this.state.runningList.length > 0;
            this.appendLog('failed', task.title, task.category, String(errMsg).slice(0, 80));
            this.persist();
            this.renderUI();
            this.enqueueFeedItem(task);
            Logger.error('task', '后台任务执行失败', { id: task.id, title: task.title, error: errMsg });

            UI.toast(t('taskStageError') + ': ' + (task.title || ''), 'error');
            PersonaManager.emit('task_failed', { taskId: task.id, title: task.title, error: String(errMsg).slice(0, 120) });
          }

          const self = this;
          setTimeout(function () { self.processNext(); }, 300);
        },

                activePopoverTab: 'tasks',
        _popoverDocBound: false,

        bindPopoverShellEvents: function () {
          if (this._popoverDocBound) return;
          this._popoverDocBound = true;
          const self = this;
          document.addEventListener('click', function (ev) {
            const wrap = document.getElementById('taskDrawerBackdrop');
            if (!wrap || wrap.classList.contains('hidden')) return;
            const pop = document.getElementById('taskIslandPopover');
            if (pop && pop.contains(ev.target)) return;
            if (ev.target && ev.target.closest && ev.target.closest('#providerTaskPill, #usTaskIslandBtn, #mobileProviderTaskBtn')) return;
            wrap.classList.add('hidden');
          });
          document.querySelectorAll('[data-task-pop-tab]').forEach(function (tabBtn) {
            tabBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              self.activePopoverTab = tabBtn.dataset.taskPopTab === 'log' ? 'log' : 'tasks';
              document.querySelectorAll('[data-task-pop-tab]').forEach(function (b) {
                const act = b.dataset.taskPopTab === self.activePopoverTab;
                b.classList.toggle('is-active', act);
                b.setAttribute('aria-selected', String(act));
              });
              self.renderDrawer();
            });
          });
        },

        togglePopover: function (anchorEl) {
          const wrap = document.getElementById('taskDrawerBackdrop');
          if (wrap && !wrap.classList.contains('hidden')) {
            wrap.classList.add('hidden');
            return;
          }
          this.openDrawer('', anchorEl);
        },

        openDrawer: function (focusTaskId, anchorEl) {
          this.bindPopoverShellEvents();
          this.state.unreadCount = 0;
          this.persist();
          this.highlightedTaskId = focusTaskId || '';
          const wrap = document.getElementById('taskDrawerBackdrop');
          const pop = document.getElementById('taskIslandPopover');
          if (wrap) {
            wrap.classList.remove('hidden');
            if (pop) {
              const targetAnchor = anchorEl ||
                ((typeof UnifiedStudio !== 'undefined' && UnifiedStudio.isOpen && UnifiedStudio.isOpen())
                  ? document.getElementById('usTaskIslandBtn')
                  : document.getElementById('providerTaskPill'));
              if (targetAnchor) {
                const r = targetAnchor.getBoundingClientRect();
                pop.style.top = Math.round(r.bottom + 8) + 'px';
              } else {
                pop.style.top = '58px';
              }
            }
          }
          this.renderUI();
        },

        renderUI: function () {
          const pill = document.getElementById('providerTaskPill');
          const logoSlot = document.getElementById('providerLogoSlot');
          const text = document.getElementById('providerTaskText');
          const badge = document.getElementById('taskPillBadge');
          if (pill && text && badge) {
            const active = Store.getActiveProviderConfig();
            if (logoSlot) logoSlot.innerHTML = getProviderLogoSvg(active.providerId, 14);
            const runList = Array.isArray(this.state.runningList) ? this.state.runningList : (this.state.running ? [this.state.running] : []);
            const runCount = runList.length;
            const running = runList[0] || null;
            const qLen = (this.state.queue || []).length;
            const unread = this.state.unreadCount || 0;

            pill.setAttribute('title', t('taskPillTitle'));
            pill.classList.toggle('is-running', runCount > 0);
            pill.classList.toggle('has-unread', runCount === 0 && unread > 0);

            if (runCount > 0) {
              const activeTitle = running && running.title ? running.title.slice(0, 16) : 'Running';
              text.textContent = runCount > 1
                ? (runCount + ' Tasks Active' + (qLen > 0 ? (' · +' + qLen) : ''))
                : (activeTitle + (qLen > 0 ? (' · +' + qLen) : '…'));
            } else if (unread > 0) {
              text.textContent = active.meta.shortName + ' · ' + unread + ' Done';
            } else {
              text.textContent = active.meta.shortName + ' · Activity';
            }

            if (unread > 0) {
              badge.textContent = String(unread);
              badge.classList.remove('hidden');
            } else {
              badge.classList.add('hidden');
            }

            const mBtn = document.getElementById('mobileProviderTaskBtn');
            const mLogo = document.getElementById('mobileProviderLogoSlot');
            const mText = document.getElementById('mobileProviderTaskText');
            const mBadge = document.getElementById('mobileTaskPillBadge');
            if (mBtn && mText && mBadge) {
              mBtn.setAttribute('title', t('taskPillTitle'));
              mBtn.classList.toggle('is-running', !!running);
              mBtn.classList.toggle('has-unread', !running && unread > 0);
              if (mLogo) mLogo.innerHTML = getProviderLogoSvg(active.providerId, 14);
              mText.textContent = text.textContent;
              if (unread > 0) {
                mBadge.textContent = String(unread);
                mBadge.classList.remove('hidden');
              } else {
                mBadge.classList.add('hidden');
              }
            }
          }

          const drawer = document.getElementById('taskDrawerBackdrop');
          if (drawer && !drawer.classList.contains('hidden')) {
            this.renderDrawer();
          }
          if (typeof UnifiedStudio !== 'undefined' && UnifiedStudio.syncTaskIsland) UnifiedStudio.syncTaskIsland();
          if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.syncOverviewBtnState) WorkModePdfReader.syncOverviewBtnState();
        },

        renderDrawer: function () {
          const self = this;
          const body = document.getElementById('taskDrawerBody');
          const modeBadge = document.getElementById('taskDrawerModeBadge');
          if (!body) return;

          const runList = Array.isArray(this.state.runningList) ? this.state.runningList : (this.state.running ? [this.state.running] : []);
          const queueList = Array.isArray(this.state.queue) ? this.state.queue : [];
          const completedList = Array.isArray(this.state.completed) ? this.state.completed : [];
          const logsList = Array.isArray(this.state.logs) ? this.state.logs : [];

          if (modeBadge) {
            modeBadge.textContent = runList.length ? (runList.length + ' Running') : 'Idle';
          }

          const esc = UI.escapeHtml.bind(UI);
          const fmtDuration = function (item) {
            const start = Number(item.runStartedAt || item.createdAt || 0);
            const end = Number(item.finishedAt || Date.now());
            if (!start || end < start) return '';
            const sec = Math.max(1, Math.round((end - start) / 1000));
            return sec >= 60 ? (Math.floor(sec / 60) + 'm ' + (sec % 60) + 's') : (sec + 's');
          };

          if (this.activePopoverTab === 'log') {
            if (!logsList.length) {
              body.innerHTML = '<div class="task-pop-empty">No activity logs recorded yet.</div>';
              return;
            }
            body.innerHTML =
              '<div class="task-activity-log-list">' +
              logsList.slice(0, 40).map(function (lg) {
                const ts = new Date(lg.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                return '<div class="task-activity-log-row">' +
                  '<span class="task-log-time">' + ts + '</span>' +
                  '<span class="task-log-cat">' + esc(lg.category || 'general') + '</span>' +
                  '<span class="task-log-evt">' + esc(lg.event) + '</span>' +
                  '<span class="task-log-title">' + esc(lg.title) + '</span>' +
                '</div>';
              }).join('') +
              '</div>';
            return;
          }

          const parts = [];

          if (runList.length) {
            parts.push(
              '<div><div class="task-section-title"><span>' + esc(t('taskSecRunningPlain')) + ' (' + runList.length + ')</span></div>' +
              '<div style="display:flex;flex-direction:column;gap:8px;">' +
              runList.map(function (r) {
                return '<div class="task-card is-running" data-task-card-id="' + esc(r.id) + '">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
                    '<span style="font-size:13px;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">' + esc(r.title) + '</span>' +
                    '<span class="task-log-cat">' + esc(r.category || 'general') + '</span>' +
                  '</div>' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--text-secondary);">' +
                    '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(r.stage || t('taskStageRunningPlain')) + '</span>' +
                    '<div style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0;">' +
                      '<span>' + esc(fmtDuration(r)) + '</span>' +
                      '<button type="button" class="us-seg-btn is-danger" data-task-cancel-running="' + esc(r.id) + '">' + esc(t('taskActionCancel')) + '</button>' +
                    '</div>' +
                  '</div>' +
                  '<div class="task-progress-bar" style="height:3px;"><div class="task-progress-indeterminate"></div></div>' +
                '</div>';
              }).join('') +
              '</div></div>'
            );
          }

          if (queueList.length) {
            parts.push(
              '<div><div class="task-section-title"><span>' + esc(t('taskSecQueuedPlain')) + ' (' + queueList.length + ')</span></div>' +
              '<div style="display:flex;flex-direction:column;gap:6px;">' +
              queueList.map(function (q, idx) {
                return '<div class="task-card is-queued" style="padding:8px 12px;">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
                    '<span style="font-size:12.5px;font-weight:500;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (idx + 1) + '. ' + esc(q.title) + '</span>' +
                    '<button type="button" class="us-seg-btn" data-task-remove="' + esc(q.id) + '">' + esc(t('taskActionCancel')) + '</button>' +
                  '</div>' +
                '</div>';
              }).join('') +
              '</div></div>'
            );
          }

          if (completedList.length) {
            parts.push(
              '<div><div class="task-section-title"><span>' + esc(t('taskSecCompletedPlain')) + ' (' + completedList.length + ')</span></div>' +
              '<div style="display:flex;flex-direction:column;gap:8px;">' +
              completedList.slice(0, 20).map(function (c) {
                const isErr = c.status === 'error';
                const dt = new Date(c.finishedAt || c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const snippet = String(c.spokenSummary || c.result || '').replace(/[#*`>]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 96);
                return '<div class="task-card ' + (isErr ? 'is-error' : '') + '" data-task-card-id="' + esc(c.id) + '">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
                    '<span data-task-open-doc="' + esc(c.id) + '" style="font-size:13px;font-weight:600;color:var(--text-primary);cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">' + esc(c.title) + '</span>' +
                    '<span style="font-size:10.5px;color:var(--text-muted);flex-shrink:0;">' + esc(dt) + '</span>' +
                  '</div>' +
                  '<div class="task-card-summary" data-task-open-doc="' + esc(c.id) + '">' + esc(snippet || t('taskSecCompletedPlain')) + '</div>' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:4px;border-top:1px solid var(--hairline);">' +
                    '<div style="display:inline-flex;align-items:center;gap:5px;">' +
                      '<button type="button" class="us-seg-btn" data-task-open-doc="' + esc(c.id) + '">' + esc(t('taskActionRead')) + '</button>' +
                    '</div>' +
                    '<div style="display:inline-flex;align-items:center;gap:5px;">' +
                      '<button type="button" class="us-seg-btn" data-task-rerun="' + esc(c.id) + '">' + esc(t('taskActionRerun')) + '</button>' +
                      '<button type="button" class="us-seg-btn is-danger" data-task-del="' + esc(c.id) + '">' + esc(t('taskActionDelete')) + '</button>' +
                    '</div>' +
                  '</div>' +
                '</div>';
              }).join('') +
              '</div></div>'
            );
          }

          if (!parts.length) {
            parts.push('<div class="task-pop-empty">' + esc(t('taskPopEmpty')) + '</div>');
          }
          body.innerHTML = parts.join('');

          body.querySelectorAll('[data-task-cancel-running]').forEach(function (btn) {
            btn.addEventListener('click', function (ev) { ev.stopPropagation(); self.cancelTask(btn.dataset.taskCancelRunning); });
          });
          body.querySelectorAll('[data-task-remove]').forEach(function (btn) {
            btn.addEventListener('click', function (ev) { ev.stopPropagation(); self.removeQueued(btn.dataset.taskRemove); });
          });
          body.querySelectorAll('[data-task-open-doc]').forEach(function (el) {
            el.addEventListener('click', function (ev) {
              ev.stopPropagation();
              const item = completedList.find(function (x) { return x.id === el.dataset.taskOpenDoc; });
              const wrap = document.getElementById('taskDrawerBackdrop');
              if (wrap) wrap.classList.add('hidden');
              if (item) {
                self.openResultWindow(item.id);
              }
            });
          });
          body.querySelectorAll('[data-task-rerun]').forEach(function (btn) {
            btn.addEventListener('click', function (ev) { ev.stopPropagation(); self.rerunCompleted(btn.dataset.taskRerun); });
          });
          body.querySelectorAll('[data-task-del]').forEach(function (btn) {
            btn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              TransientImageStore.revoke(btn.dataset.taskDel);
              self.deleteCompleted(btn.dataset.taskDel);
            });
          });
        },

        openResultWindow: function (taskId) {
          const hit = (this.state.completed || []).find(function (x) { return x.id === taskId; });
          if (!hit) return;
          this.activeResultWindowTaskId = hit.id;
          const modal = document.getElementById('taskResultWindowModal');
          const titleEl = document.getElementById('taskResultWinTitle');
          const metaEl = document.getElementById('taskResultWinMeta');
          const bodyEl = document.getElementById('taskResultWinBody');
          const fsBtn = document.getElementById('taskResultWinFullscreenBtn');
          const vaultBtn = document.getElementById('taskResultWinVaultBtn');
          const rerunBtn = document.getElementById('taskResultWinRerunBtn');
          const delBtn = document.getElementById('taskResultWinDelBtn');
          const closeBtn = document.getElementById('closeTaskResultWinBtn');
          if (!modal || !bodyEl) return;

          const esc = UI.escapeHtml.bind(UI);
          const dtStr = new Date(hit.finishedAt || hit.createdAt || Date.now()).toLocaleString(getLangConfig().locale);
          if (titleEl) titleEl.textContent = hit.title || t('taskDefaultTitle');
          if (metaEl) metaEl.textContent = dtStr;

          const rawText = String(hit.result || '');
          const extracted = (typeof UI !== 'undefined' && UI.extractBubbleMedia)
            ? UI.extractBubbleMedia(rawText)
            : { text: rawText, mediaItems: [] };
          const allMedia = extracted.mediaItems || [];
          const genImgs = TransientImageStore.get(hit.id) || [];
          const srcs = Array.isArray(hit.sources) ? hit.sources : [];

          const cleanedBody = String(extracted.text || rawText || '').trim();
          const rawBlocks = cleanedBody
            ? cleanedBody.split(/\n{2,}/).map(function (b) { return b.trim(); }).filter(Boolean)
            : [];
          const blocks = rawBlocks.length ? rawBlocks : [cleanedBody || ''];

          const normSources = srcs.map(function (s, i) {
            const u = typeof s === 'string' ? s : (s && s.url ? s.url : '');
            let host = '';
            try { host = new URL(u).hostname.replace(/^www\./i, '').toLowerCase(); } catch (_) { host = ''; }
            const label = (typeof s === 'object' && s.title) ? String(s.title) : (host || u.replace(/^https?:\/\//, ''));
            return { index: i + 1, url: u, host: host, label: label };
          }).filter(function (x) { return /^https?:\/\//i.test(x.url); });

          const anchoredMedia = allMedia.map(function (m, idx) {
            const altLow = String(m.alt || '').toLowerCase();
            let host = '';
            try { host = new URL(m.url).hostname.replace(/^www\./i, '').toLowerCase(); } catch (_) { host = ''; }

            let bestBlockIdx = -1;
            let bestScore = 0;
            for (let bi = 0; bi < blocks.length; bi++) {
              const blkLow = blocks[bi].toLowerCase();
              let score = 0;
              if (host && blkLow.indexOf(host) >= 0) score += 4;
              if (altLow) {
                const tokens = altLow.split(/[\s,，。；;、/|\-_]+/).filter(function (tok) { return tok.length >= 2; });
                for (let ti = 0; ti < tokens.length; ti++) {
                  if (blkLow.indexOf(tokens[ti]) >= 0) score += 2;
                }
              }
              if (score > bestScore) {
                bestScore = score;
                bestBlockIdx = bi;
              }
            }
            if (bestBlockIdx < 0) {
              bestBlockIdx = Math.min(blocks.length - 1, Math.floor((idx * blocks.length) / Math.max(1, allMedia.length)));
            }

            const matchedSrc = normSources.find(function (ns) {
              return (host && ns.host && (ns.host.indexOf(host) >= 0 || host.indexOf(ns.host) >= 0)) ||
                blocks[bestBlockIdx].toLowerCase().indexOf(ns.url.toLowerCase()) >= 0;
            }) || normSources[idx % Math.max(1, normSources.length)] || null;

            return {
              id: 'task_media_' + idx,
              kind: m.kind,
              url: m.url,
              alt: m.alt || '',
              platform: m.platform || '',
              embedUrl: m.embedUrl || '',
              blockIndex: Math.max(0, bestBlockIdx),
              sourceUrl: matchedSrc ? matchedSrc.url : '',
              sourceTitle: matchedSrc ? matchedSrc.label : ''
            };
          });

          const mediaByBlock = new Map();
          anchoredMedia.forEach(function (am) {
            const arr = mediaByBlock.get(am.blockIndex) || [];
            arr.push(am);
            mediaByBlock.set(am.blockIndex, arr);
          });

          const totalVisualCount = anchoredMedia.filter(function (x) { return x.kind === 'image'; }).length + genImgs.length;
          const sections = [];

          sections.push(
            '<div class="task-reader-toolbar">' +
              '<div class="task-reader-nav-pills">' +
                '<button type="button" class="task-reader-jump-btn" data-jump-target="reader-section-body">' + esc(t('taskReaderBodyBtn', { n: blocks.length })) + '</button>' +
                (totalVisualCount > 0
                  ? '<button type="button" class="task-reader-jump-btn" data-jump-target="reader-section-media">' + esc(t('taskReaderMediaBtn', { n: totalVisualCount })) + '</button>'
                  : '') +
                (normSources.length > 0
                  ? '<button type="button" class="task-reader-jump-btn" data-jump-target="reader-section-sources">' + esc(t('taskSourcesTitle')) + ' (' + normSources.length + ')</button>'
                  : '') +
              '</div>' +
            '</div>'
          );

          const streamParts = [];
          for (let b = 0; b < blocks.length; b++) {
            const blockId = 'reader-block-' + b;
            const bMedia = mediaByBlock.get(b) || [];
            let mediaHtml = '';
            if (bMedia.length) {
              const cards = bMedia.map(function (am) {
                if (am.kind === 'image') {
                  const safeSrc = esc(am.url);
                  const safeAlt = esc(am.alt || '关联配图');
                  const srcBadge = am.sourceUrl
                    ? '<a class="task-anchor-link-chip" href="' + esc(am.sourceUrl) + '" target="_blank" rel="noopener noreferrer">来源：' + esc(am.sourceTitle || am.sourceUrl.replace(/^https?:\/\//, '').split('/')[0]) + ' ↗</a>'
                    : '';
                  return (
                    '<div class="task-anchored-card" data-media-anchor-id="' + esc(am.id) + '" data-media-url="' + safeSrc + '">' +
                      '<img class="task-img-thumb" style="max-height:250px;" src="' + safeSrc + '" alt="' + safeAlt + '" data-win-lightbox-url="' + safeSrc + '" data-win-lightbox-cap="' + safeAlt + '" />' +
                      '<div class="task-anchored-meta">' +
                        '<span class="chat-media-cap" title="' + safeAlt + '">' + safeAlt + '</span>' +
                        '<span style="display:inline-flex;align-items:center;gap:6px;">' +
                          srcBadge +
                          '<a class="chat-media-open" href="' + safeSrc + '" target="_blank" rel="noopener noreferrer">原图 ↗</a>' +
                        '</span>' +
                      '</div>' +
                    '</div>'
                  );
                }
                if (typeof UI !== 'undefined' && UI.buildMediaCardHtml) {
                  return UI.buildMediaCardHtml(am);
                }
                return '';
              }).filter(Boolean).join('');
              if (cards) {
                mediaHtml = '<div class="task-anchored-media-list">' + cards + '</div>';
              }
            }

            const jumpFromMediaBtn = bMedia.length
              ? '<span class="task-anchor-link-chip">关联配图 ' + bMedia.length + '</span>'
              : '';

            streamParts.push(
              '<article id="' + esc(blockId) + '" class="task-reader-block" data-block-index="' + b + '">' +
                '<div class="md-content task-reader-prose">' + UI.renderMarkdown(blocks[b]) + '</div>' +
                (jumpFromMediaBtn ? '<div style="display:flex;justify-content:flex-end;">' + jumpFromMediaBtn + '</div>' : '') +
                mediaHtml +
              '</article>'
            );
          }

          if (genImgs.length) {
            streamParts.push(
              '<article id="reader-section-gen-imgs" class="task-reader-block">' +
                '<div style="font-size:12.5px;font-weight:600;color:var(--text-mint);">生成图片预览（仅内存暂存 · 刷新清除）</div>' +
                '<div class="task-search-img-grid">' +
                genImgs.map(function (im, idx) {
                  return (
                    '<div class="task-img-card">' +
                      '<img class="task-img-thumb" style="max-height:260px;" src="' + esc(im.url) + '" data-win-lightbox-url="' + esc(im.url) + '" data-win-lightbox-cap="' + esc(hit.title || '') + '" alt="Generated image ' + (idx + 1) + '" />' +
                      '<div class="task-img-bar">' +
                        '<span>内存暂存</span>' +
                        '<a href="' + esc(im.url) + '" download="ayn-image-' + esc(hit.id) + '-' + (idx + 1) + '.png" class="btn-ghost" style="padding:2px 9px;font-size:11px;text-decoration:none;">下载原图</a>' +
                      '</div>' +
                    '</div>'
                  );
                }).join('') +
                '</div>' +
              '</article>'
            );
          }

          sections.push('<div id="reader-section-body" class="task-reader-stream">' + streamParts.join('') + '</div>');

          const visualIndexItems = anchoredMedia.filter(function (x) { return x.kind === 'image'; });
          if (visualIndexItems.length) {
            sections.push(
              '<div id="reader-section-media" class="task-reader-stream">' +
                '<div class="glass-soft" style="border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:10px;">' +
                  '<div style="font-size:12.5px;font-weight:600;color:var(--text-sky);">图文索引与段落定位 (' + visualIndexItems.length + ')</div>' +
                  '<div class="task-media-index-grid">' +
                  visualIndexItems.map(function (vi, i) {
                    const targetBlockId = 'reader-block-' + vi.blockIndex;
                    return (
                      '<button type="button" class="task-media-index-item" data-scroll-block="' + esc(targetBlockId) + '" data-lightbox-url="' + esc(vi.url) + '" data-lightbox-cap="' + esc(vi.alt || ('配图 #' + (i + 1))) + '">' +
                        '<img class="task-media-index-thumb" src="' + esc(vi.url) + '" alt="' + esc(vi.alt || '配图') + '" />' +
                        '<span style="font-size:11.5px;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(vi.alt || ('配图 #' + (i + 1))) + '</span>' +
                        '<span style="font-size:10.5px;color:var(--text-mint);">定位至第 ' + (vi.blockIndex + 1) + ' 段 ↵</span>' +
                      '</button>'
                    );
                  }).join('') +
                  '</div>' +
                '</div>' +
              '</div>'
            );
          }

          if (normSources.length) {
            sections.push(
              '<div id="reader-section-sources" class="task-reader-stream">' +
                '<div class="glass-soft" style="border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;">' +
                  '<div style="font-size:12px;font-weight:600;color:var(--text-secondary);">' + esc(t('taskSourcesTitle')) + ' (' + normSources.length + ')</div>' +
                  '<div style="display:flex;flex-direction:column;gap:5px;">' +
                  normSources.map(function (ns) {
                    return (
                      '<a class="task-source-chip" style="border-radius:8px;padding:5px 10px;justify-content:flex-start;" href="' + esc(ns.url) + '" target="_blank" rel="noopener noreferrer" title="' + esc(ns.url) + '">' +
                        '<span style="color:var(--text-muted);">[' + ns.index + ']</span> ' +
                        '<span style="overflow:hidden;text-overflow:ellipsis;">' + esc(ns.label) + ' · ' + esc(ns.url) + '</span>' +
                      '</a>'
                    );
                  }).join('') +
                  '</div>' +
                '</div>' +
              '</div>'
            );
          }

          bodyEl.innerHTML = sections.join('');
          if (typeof UI !== 'undefined' && UI.bindBubbleMediaEvents) {
            UI.bindBubbleMediaEvents(bodyEl);
          }

          const highlightBlock = function (blockId) {
            const target = blockId ? document.getElementById(blockId) : null;
            if (!target) return;
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.add('is-anchor-target');
            setTimeout(function () {
              target.classList.remove('is-anchor-target');
            }, 1600);
          };

          bodyEl.querySelectorAll('[data-jump-target]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const tid = btn.getAttribute('data-jump-target');
              const sec = tid ? document.getElementById(tid) : null;
              if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
          });

          bodyEl.querySelectorAll('[data-scroll-block]').forEach(function (cardBtn) {
            cardBtn.addEventListener('click', function () {
              const bId = cardBtn.getAttribute('data-scroll-block');
              highlightBlock(bId);
            });
          });

          bodyEl.querySelectorAll('img[data-win-lightbox-url]').forEach(function (imgEl) {
            imgEl.addEventListener('click', function (ev) {
              ev.stopPropagation();
              TransientImageStore.openLightbox(imgEl.dataset.winLightboxUrl, imgEl.dataset.winLightboxCap || '');
            });
            imgEl.addEventListener('error', function () {
              const card = imgEl.closest('.task-anchored-card, .task-img-card, .task-media-index-item');
              const u = imgEl.getAttribute('src') || '';
              if (card) {
                const link = /^https?:\/\//i.test(u)
                  ? ('<a class="chat-media-open" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">在新窗口打开 ↗</a>')
                  : '';
                card.innerHTML = '<div class="chat-media-fallback"><span>外链受限或暂无法直接加载</span>' + link + '</div>';
              }
            });
          });

          bodyEl.querySelectorAll('.task-media-index-thumb').forEach(function (thImg) {
            thImg.addEventListener('error', function () {
              thImg.style.display = 'none';
            });
          });

          const setFullscreen = function (active) {
            const on = !!active;
            const fsTip = on ? t('pdfFullscreenExit') : t('pdfFullscreenEnter');
            modal.classList.toggle('is-fullscreen', on);
            if (fsBtn) {
              fsBtn.classList.toggle('is-active', on);
              fsBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
              fsBtn.setAttribute('title', fsTip);
              fsBtn.setAttribute('aria-label', fsTip);
            }
          };
          setFullscreen(false);
          if (fsBtn) {
            fsBtn.onclick = function () {
              setFullscreen(!modal.classList.contains('is-fullscreen'));
            };
          }
          const winExportPdfBtn = document.getElementById('taskResultWinExportPdfBtn');
          if (winExportPdfBtn) {
            winExportPdfBtn.setAttribute('title', t('summaryExportPdfBtn'));
            winExportPdfBtn.setAttribute('aria-label', t('summaryExportPdfBtn'));
          }

          const self = this;
          const impDocBtn = document.getElementById('taskResultWinImportDocBtn');
          if (impDocBtn) {
            const lbl = t('taskQuoteToDocsBtn');
            impDocBtn.innerHTML =
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>' +
              '<span>' + esc(lbl) + '</span>';
            impDocBtn.title = lbl;
            impDocBtn.setAttribute('aria-label', lbl);
            impDocBtn.onclick = function () {
              if (typeof UnifiedStudio !== 'undefined' && UnifiedStudio.importTaskAsDoc) {
                UnifiedStudio.importTaskAsDoc(hit, false);
                UI.toast(t('taskQuotedToDocsToast', { title: hit.title || t('taskDefaultTitle') }), 'success');
              }
            };
          }
          if (vaultBtn) {
            vaultBtn.setAttribute('title', t('taskBtnVault'));
            vaultBtn.setAttribute('aria-label', t('taskBtnVault'));
            vaultBtn.onclick = function () { self.saveToVault(hit.id); };
          }
          if (rerunBtn) {
            rerunBtn.setAttribute('title', t('taskBtnRerun'));
            rerunBtn.setAttribute('aria-label', t('taskBtnRerun'));
            rerunBtn.onclick = function () {
              setFullscreen(false);
              modal.classList.add('hidden');
              self.rerunCompleted(hit.id);
            };
          }
          if (delBtn) {
            delBtn.setAttribute('title', t('taskBtnDelete'));
            delBtn.setAttribute('aria-label', t('taskBtnDelete'));
            delBtn.onclick = function () {
              setFullscreen(false);
              modal.classList.add('hidden');
              TransientImageStore.revoke(hit.id);
              self.deleteCompleted(hit.id);
            };
          }
          if (closeBtn) {
            closeBtn.setAttribute('title', t('summaryCloseBtn'));
            closeBtn.setAttribute('aria-label', t('summaryCloseBtn'));
            closeBtn.onclick = function () {
              setFullscreen(false);
              modal.classList.add('hidden');
            };
          }
          modal.onclick = function (ev) {
            if (ev.target === modal) {
              setFullscreen(false);
              modal.classList.add('hidden');
            }
          };

          modal.classList.remove('hidden');
        }
      };
