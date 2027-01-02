'use strict';

function _tbLang5() {
  const raw = String((typeof getLangCode === 'function' ? getLangCode() : '') || (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.language) || 'en').toLowerCase();
  if (raw.indexOf('zh-tw') === 0 || raw.indexOf('zh-hk') === 0 || raw.indexOf('zh-hant') === 0) return 'zh-TW';
  if (raw.indexOf('zh') === 0) return 'zh-CN';
  if (raw.indexOf('ja') === 0) return 'ja';
  if (raw.indexOf('ko') === 0) return 'ko';
  if (raw.indexOf('fr') === 0) return 'fr';
  if (raw.indexOf('es') === 0) return 'es';
  return 'en';
}
function _tbTr(map) {
  return map[_tbLang5()] || map['en'] || '';
}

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
              if (cntEl) cntEl.textContent = '(' + clean.length + _tbTr({ 'zh-CN': ' 字', 'zh-TW': ' 字', 'en': ' chars', 'ja': ' 文字', 'ko': '자', 'fr': ' car.', 'es': ' car.' }) + ')';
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
          if (selBox) selBox.textContent = _tbTr({ 'zh-CN': '在左侧划选一段文字，Ayuni 会帮你解读、总结或一起探讨。', 'zh-TW': '在左側劃選一段文字，Ayuni 會幫你解讀、總結或一起探討。', 'en': 'Highlight any passage on the left to explain, summarize, or discuss with Ayuni.', 'ja': '左側のテキストを選択すると、Ayuni が解説・要約・議論をサポートします。', 'ko': '왼쪽에서 텍스트를 선택하면 Ayuni가 해설, 요약 및 토론을 도와드립니다.', 'fr': 'Sélectionnez un passage à gauche pour l’expliquer, le résumer ou en discuter avec Ayuni.', 'es': 'Selecciona un pasaje a la izquierda para explicarlo, resumirlo o comentarlo con Ayuni.' });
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
            txtEl.textContent = _tbTr({ 'zh-CN': '阅读静默已达 ' + totalMins + ' 分钟，是否继续保持当前阅读对话？', 'zh-TW': '閱讀靜默已達 ' + totalMins + ' 分鐘，是否繼續保持目前閱讀對話？', 'en': 'Reading session idle for ' + totalMins + ' min. Keep this conversation active?', 'ja': '閲覧モードが ' + totalMins + ' 分間無操作です。現在の会話を続けますか？', 'ko': '읽기 세션이 ' + totalMins + '분 동안 유휴 상태입니다. 대화를 계속할까요?', 'fr': 'Session de lecture inactive depuis ' + totalMins + ' min. Maintenir cette conversation active ?', 'es': 'Sesión de lectura inactiva durante ' + totalMins + ' min. ¿Mantener activa esta conversación?' });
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
          if (metaEl) metaEl.textContent = entry.text.length + _tbTr({ 'zh-CN': ' 字', 'zh-TW': ' 字', 'en': ' chars', 'ja': ' 文字', 'ko': '자', 'fr': ' car.', 'es': ' car.' });
          if (selBox) selBox.textContent = isTextModeNow
            ? _tbTr({ 'zh-CN': '在左侧划选一段文字，或在下方直接输入问题与 Ayuni 探讨。', 'zh-TW': '在左側劃選一段文字，或在下方直接輸入問題與 Ayuni 探討。', 'en': 'Highlight text on the left or type a question below to discuss with Ayuni.', 'ja': '左側のテキストを選択するか、下に質問を入力して Ayuni と議論できます。', 'ko': '왼쪽에서 텍스트를 선택하거나 아래에 질문을 입력해 Ayuni와 대화하세요.', 'fr': 'Sélectionnez un passage à gauche ou posez une question ci-dessous pour discuter avec Ayuni.', 'es': 'Selecciona texto a la izquierda o escribe una pregunta abajo para hablar con Ayuni.' })
            : _tbTr({ 'zh-CN': '在左侧划选一段文字，Ayuni 会用语音帮你解读、总结或一起探讨。', 'zh-TW': '在左側劃選一段文字，Ayuni 會用語音幫你解讀、總結或一起探討。', 'en': 'Highlight text on the left and Ayuni will explain or discuss it aloud.', 'ja': '左側のテキストを選択すると、Ayuni が音声で解説・要約します。', 'ko': '왼쪽에서 텍스트를 선택하면 Ayuni가 음성으로 해설하고 요약해 드립니다.', 'fr': 'Sélectionnez un passage à gauche et Ayuni l’expliquera à voix haute.', 'es': 'Selecciona texto a la izquierda y Ayuni lo explicará en voz alta.' });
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
              system: 'You are Ayuni in Reading & Work Mode helping the user understand a document. Respond in ' + t('llmReplyLang') + ' using clear natural language without Markdown or emojis. Document context: ' + docContext,
              messages: [{ role: 'user', content: userPrompt }]
            });
            if (resBox) resBox.textContent = reply;
            const nowTs = Date.now();
            let userTurnLabel = '';
            if (qText && targetText) {
              userTurnLabel = '[' + _tbTr({'zh-CN':'阅读探讨','zh-TW':'閱讀探討','en':'Reading Discussion','ja':'読書ディスカッション','ko':'독서 토론','fr':'Discussion lecture','es':'Debate de lectura'}) + ' · ' + docName + '] ' + qText + ' ｜ ' + _tbTr({'zh-CN':'选段：','zh-TW':'選段：','en':'Excerpt: ','ja':'抜粋：','ko':'발췌: ','fr':'Extrait : ','es':'Extracto: '}) + targetText.slice(0, 300);
            } else if (qText) {
              userTurnLabel = '[' + _tbTr({'zh-CN':'阅读提问','zh-TW':'閱讀提問','en':'Reading Question','ja':'読書質問','ko':'독서 질문','fr':'Question lecture','es':'Pregunta de lectura'}) + ' · ' + docName + '] ' + qText;
            } else {
              userTurnLabel = '[' + _tbTr({'zh-CN':'阅读选段解读','zh-TW':'閱讀選段解讀','en':'Excerpt Explanation','ja':'抜粋の解説','ko':'발췌 해설','fr':'Explication d’extrait','es':'Explicación de extracto'}) + ' · ' + docName + '] ' + targetText.slice(0, 400);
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
              const docName = (self.currentDoc && self.currentDoc.fileName) ? self.currentDoc.fileName : _tbTr({'zh-CN':'当前文档','zh-TW':'目前文件','en':'Current Document','ja':'現在のドキュメント','ko':'현재 문서','fr':'Document actuel','es':'Documento actual'});
              const selPart = String(self.selectedText || '').trim();
              const docExcerpt = (self.currentDoc && self.currentDoc.text) ? self.currentDoc.text.slice(0, 12000) : '';
              const taskTitle = (_tbTr({'zh-CN':'文档任务 · ','zh-TW':'文件任務 · ','en':'Doc Task · ','ja':'文書タスク · ','ko':'문서 작업 · ','fr':'Tâche doc · ','es':'Tarea doc · '}) + q).slice(0, 32);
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
              if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(e) : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process'))) return;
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
            const _tmpNote = _tbTr({'zh-CN':'（仅内存暂存，刷新后清除）','zh-TW':'（僅記憶體暫存，重新整理後清除）','en':' (Memory only · cleared on refresh)','ja':'（メモリ一時保存・更新で消去）','ko':' (메모리 임시 저장 · 새로고침 시 삭제)','fr':' (Mémoire temporaire · effacé au rechargement)','es':' (Solo en memoria · se borra al recargar)'});
            const _imgPrev = _tbTr({'zh-CN':'图片预览','zh-TW':'圖片預覽','en':'Image Preview','ja':'画像プレビュー','ko':'이미지 미리보기','fr':'Aperçu de l’image','es':'Vista previa'});
            cap.textContent = caption
              ? (isTransientBlob ? (caption + _tmpNote) : caption)
              : (isTransientBlob ? (_imgPrev + _tmpNote) : _imgPrev);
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
        extractReadableTextFromHtml: function (htmlStr, baseUrl, withImages) {
          const raw = String(htmlStr || '');
          if (!raw.trim()) return '';
          if (typeof DOMParser !== 'undefined') {
            try {
              const doc = new DOMParser().parseFromString(raw, 'text/html');
              if (doc && doc.body) {
                const imgLines = [];
                if (withImages) {
                  let baseObj = null;
                  try { baseObj = baseUrl ? new URL(String(baseUrl)) : null; } catch (_) {}
                  const seenImg = new Set();
                  const addHtmlImg = function (rawSrc, altTxt) {
                    if (imgLines.length >= 10) return;
                    const s = String(rawSrc || '').trim();
                    if (!s || /^(?:data:|blob:|javascript:|#)/i.test(s)) return;
                    let abs = s;
                    if (!/^https?:\/\//i.test(abs)) {
                      if (abs.indexOf('//') === 0) abs = 'https:' + abs;
                      else if (baseObj) {
                        try { abs = new URL(abs, baseObj.href).href; } catch (_) { return; }
                      } else return;
                    }
                    const low = abs.toLowerCase();
                    if (seenImg.has(abs) || /\/(?:favicon|sprite|spacer|pixel|tracking|beacon|1x1|blank|analytics)\b|\.ico(?:\?|$)/i.test(low)) return;
                    if (/\.svg(?:\?|$)/i.test(low) && /(?:icon|logo|badge|arrow|chevron)/i.test(low + ' ' + String(altTxt || ''))) return;
                    seenImg.add(abs);
                    const alt = String(altTxt || 'Webpage image').replace(/[\[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Webpage image';
                    imgLines.push('![' + alt + '](' + abs + ')');
                  };
                  doc.querySelectorAll('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"], meta[name="twitter:image:src"]').forEach(function (mEl) {
                    addHtmlImg(mEl.getAttribute('content'), 'Featured image');
                  });
                }

                doc.querySelectorAll('script, style, noscript, iframe, svg, canvas, nav, footer, header, aside, form').forEach(function (el) {
                  el.remove();
                });
                const title = (doc.title || '').trim();
                const mainEl = doc.querySelector('article, main, [role="main"], .post-content, .article-content, .entry-content, #content') || doc.body;
                if (withImages) {
                  let baseObj2 = null;
                  try { baseObj2 = baseUrl ? new URL(String(baseUrl)) : null; } catch (_) {}
                  const seenSet2 = new Set(imgLines);
                  mainEl.querySelectorAll('img').forEach(function (imgEl) {
                    if (imgLines.length >= 10) return;
                    const wAttr = parseInt(imgEl.getAttribute('width') || '0', 10);
                    const hAttr = parseInt(imgEl.getAttribute('height') || '0', 10);
                    if ((wAttr > 0 && wAttr < 40) || (hAttr > 0 && hAttr < 40)) return;
                    let src = imgEl.getAttribute('data-src') || imgEl.getAttribute('data-original') || imgEl.getAttribute('data-lazy-src') || imgEl.getAttribute('src') || '';
                    if (!src || /^data:/i.test(src)) {
                      const ss = imgEl.getAttribute('data-srcset') || imgEl.getAttribute('srcset') || '';
                      if (ss) src = ss.split(',')[0].trim().split(/\s+/)[0] || '';
                    }
                    src = String(src || '').trim();
                    if (!src || /^(?:data:|blob:|javascript:|#)/i.test(src)) return;
                    let abs = src;
                    if (!/^https?:\/\//i.test(abs)) {
                      if (abs.indexOf('//') === 0) abs = 'https:' + abs;
                      else if (baseObj2) {
                        try { abs = new URL(abs, baseObj2.href).href; } catch (_) { return; }
                      } else return;
                    }
                    const low = abs.toLowerCase();
                    if (/\/(?:favicon|sprite|spacer|pixel|tracking|beacon|1x1|blank|analytics)\b|\.ico(?:\?|$)/i.test(low)) return;
                    const alt = String(imgEl.getAttribute('alt') || imgEl.getAttribute('title') || 'Webpage image').replace(/[\[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Webpage image';
                    if (/\.svg(?:\?|$)/i.test(low) && /(?:icon|logo|badge|arrow|chevron)/i.test(low + ' ' + alt)) return;
                    const line = '![' + alt + '](' + abs + ')';
                    if (!seenSet2.has(line) && imgLines.every(function (x) { return x.indexOf('(' + abs + ')') < 0; })) {
                      seenSet2.add(line);
                      imgLines.push(line);
                    }
                  });
                }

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
                const imgSuffix = imgLines.length ? ('\n\n## Images\n' + imgLines.join('\n')) : '';
                const combined = blocks.join('\n').replace(/\n{3,}/g, '\n\n').trim();
                if (combined.length >= 40) return combined + imgSuffix;
                const fallbackTxt = String(mainEl.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
                if (fallbackTxt.length >= 40) return (title ? ('# ' + title + '\n\n') : '') + fallbackTxt + imgSuffix;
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
                ? this.extractReadableTextFromHtml(rawBody, rawUrl, !!opts.withImages)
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
                ? this.extractReadableTextFromHtml(aoRaw, rawUrl, !!opts.withImages)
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
          if (!Array.isArray(this.state.queue)) this.state.queue = [];
          if (!Array.isArray(this.state.logs)) this.state.logs = [];
          if (!Array.isArray(this.state.feedPool)) this.state.feedPool = [];

          // Deduplicate legacy `state.running` against `state.runningList` before recovery
          if (this.state.running) {
            const legacyId = this.state.running.id;
            const alreadyInRun = legacyId && this.state.runningList.some(function (x) { return x && x.id === legacyId; });
            if (!alreadyInRun) {
              this.state.runningList.push(this.state.running);
            }
            this.state.running = null;
          }

          if (this.state.runningList.length) {
            const seenIds = {};
            const recovered = [];
            this.state.runningList.forEach(function (r) {
              if (!r) return;
              if (r.id) {
                if (seenIds[r.id]) return;
                seenIds[r.id] = true;
              }
              recovered.push(Object.assign({}, r, { status: 'queued', stage: 'Recovered' }));
            });
            const dedupedQueue = this.state.queue.filter(function (q) {
              if (!q) return false;
              if (q.id && seenIds[q.id]) return false;
              if (q.id) seenIds[q.id] = true;
              return true;
            });
            this.state.runningList = [];
            this.state.queue = recovered.concat(dedupedQueue);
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

        getExpectedMaxRounds: function (task) {
          const baseMax = Math.max(4, Number(typeof TASK_MAX_RESEARCH_ROUNDS !== 'undefined' ? TASK_MAX_RESEARCH_ROUNDS : 4) || 4);
          const isSb = Boolean(
            task && (
              String(task.category || '').toLowerCase() === 'sandbox' ||
              (typeof LinuxSandboxAPI !== 'undefined' && LinuxSandboxAPI.isSandboxTask && LinuxSandboxAPI.isSandboxTask(task))
            )
          );
          return isSb ? Math.max(6, baseMax) : baseMax;
        },

        formatRoundProgress: function (task) {
          if (!task) return '';
          const maxR = Number(task.maxRounds) > 0 ? Math.floor(Number(task.maxRounds)) : this.getExpectedMaxRounds(task);
          if (!maxR || maxR <= 0) return '';
          const rawCur = Number(task.round) || 0;
          const curR = rawCur > 0 ? Math.min(Math.floor(rawCur), maxR) : 1;
          return _tbTr({
            'zh-CN': '第 ' + curR + '/' + maxR + ' 轮',
            'zh-TW': '第 ' + curR + '/' + maxR + ' 輪',
            'en': 'Round ' + curR + '/' + maxR,
            'ja': '第 ' + curR + '/' + maxR + ' ラウンド',
            'ko': curR + '/' + maxR + ' 라운드',
            'fr': 'Tour ' + curR + '/' + maxR,
            'es': 'Ronda ' + curR + '/' + maxR
          });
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
              message: _tbTr({ 'zh-CN': '当前使用的模型不支持生成图片，请在「设置 → 模型与密钥」中切换为 GPT (OpenAI) 或 Gemini 后再试。', 'zh-TW': '目前使用的模型不支援產生圖片，請在「設定 → 模型與金鑰」中切換為 GPT (OpenAI) 或 Gemini 後再試。', 'en': 'The current model does not support image generation. Switch to GPT (OpenAI) or Gemini in Settings → Model & Keys.', 'ja': '現在のモデルは画像生成に対応していません。「設定 → モデルとキー」で GPT (OpenAI) または Gemini に切り替えてください。', 'ko': '현재 모델은 이미지 생성을 지원하지 않습니다. 「설정 → 모델 및 키」에서 GPT (OpenAI) 또는 Gemini로 전환하세요.', 'fr': 'Le modèle actuel ne prend pas en charge la génération d’images. Passez à GPT (OpenAI) ou Gemini dans Paramètres → Modèle et clés.', 'es': 'El modelo actual no admite la generación de imágenes. Cambia a GPT (OpenAI) o Gemini en Configuración → Modelo y claves.' })
            };
          }
          if (!key) {
            return { ok: false, message: _tbTr({ 'zh-CN': '未配置当前厂商的 API Key，无法生成图片。', 'zh-TW': '未設定目前廠商的 API Key，無法產生圖片。', 'en': 'API Key not configured for this provider. Cannot generate image.', 'ja': 'このプロバイダーの API Key が未設定のため画像を生成できません。', 'ko': '현재 제공업체의 API Key가 설정되지 않아 이미지를 생성할 수 없습니다.', 'fr': 'Clé API non configurée pour ce fournisseur. Impossible de générer l’image.', 'es': 'Clave API no configurada para este proveedor. No se puede generar la imagen.' }) };
          }

          const cleanPrompt = String(prompt || '').trim();
          if (!cleanPrompt) {
            return { ok: false, message: _tbTr({ 'zh-CN': '缺少图片描述提示词。', 'zh-TW': '缺少圖片描述提示詞。', 'en': 'Missing image prompt.', 'ja': '画像生成プロンプトが不足しています。', 'ko': '이미지 생성 프롬프트가 비어 있습니다.', 'fr': 'Description de l’image manquante.', 'es': 'Falta la descripción de la imagen.' }) };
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
            const tryModels = (typeof AyuniModelsConfig !== 'undefined' && typeof AyuniModelsConfig.getImageModels === 'function') ? AyuniModelsConfig.getImageModels('openai') : ['gpt-image-1', 'dall-e-3'];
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
            const imgModel = (typeof AyuniModelsConfig !== 'undefined' && typeof AyuniModelsConfig.getImageModels === 'function') ? AyuniModelsConfig.getImageModels('gemini') : 'gemini-2.5-flash-image';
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
            return { ok: false, message: _tbTr({ 'zh-CN': 'Gemini 未返回图片数据，请检查模型权限或稍后重试。', 'zh-TW': 'Gemini 未回傳圖片資料，請檢查模型權限或稍後重試。', 'en': 'Gemini returned no image data. Check model permissions or try again later.', 'ja': 'Gemini から画像データが返されませんでした。権限を確認するか再試行してください。', 'ko': 'Gemini가 이미지 데이터를 반환하지 않았습니다. 모델 권한을 확인하거나 다시 시도하세요.', 'fr': 'Gemini n’a renvoyé aucune donnée d’image. Vérifiez les autorisations du modèle ou réessayez.', 'es': 'Gemini no devolvió datos de imagen. Comprueba los permisos del modelo o inténtalo más tarde.' }) };
          }

          return { ok: false, message: _tbTr({ 'zh-CN': '不支持的生图服务商。', 'zh-TW': '不支援的生圖服務商。', 'en': 'Unsupported image generation provider.', 'ja': '未対応の画像生成プロバイダーです。', 'ko': '지원되지 않는 이미지 생성 제공업체입니다.', 'fr': 'Fournisseur de génération d’images non pris en charge.', 'es': 'Proveedor de generación de imágenes no compatible.' }) };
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
              const allDocs = (typeof SessionDocStore !== 'undefined' && SessionDocStore.getAll) ? SessionDocStore.getAll() : [];
              const curDoc = (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.currentDoc) ? WorkModePdfReader.currentDoc : null;
              if (curDoc && curDoc.text && !allDocs.some(function (d) { return d.id === curDoc.id; })) {
                allDocs.push(curDoc);
              }
              if (!allDocs.length) return 'No uploaded document is currently cached in this conversation.';
              const kw = String(a.query || a.keyword || '').trim().toLowerCase();
              if (kw) {
                const matched = [];
                for (let di = 0; di < allDocs.length; di++) {
                  const d = allDocs[di];
                  const full = String(d.text || '');
                  const idx = full.toLowerCase().indexOf(kw);
                  if (idx !== -1 || String(d.fileName || '').toLowerCase().indexOf(kw) !== -1) {
                    const startPos = idx !== -1 ? Math.max(0, idx - 400) : 0;
                    matched.push('[Doc: ' + d.fileName + '] Excerpt:\n' + full.slice(startPos, Math.min(full.length, startPos + 2000)));
                  }
                }
                if (matched.length) return matched.join('\n\n');
              }
              return allDocs.map(function (d, i) {
                const full = String(d.text || '');
                const sliceLen = Math.max(1200, Math.floor(6000 / allDocs.length));
                return '[Doc ' + (i + 1) + ': ' + d.fileName + ' (' + full.length + ' chars)]\n' + full.slice(0, sliceLen);
              }).join('\n\n');
            }

            if (name === 'fetch_url') {
              const rawUrl = String(a.url || '').trim();
              if (!/^https?:\/\//i.test(rawUrl)) return 'Invalid URL (must start with http:// or https://).';
              const fStart = Date.now();
              try {
                const fetched = await WebFetcher.fetchReadableUrl(rawUrl, { timeoutMs: 12000, withImages: true });
                if (!fetched || !fetched.ok) {
                  Logger.warn('task', '抓取网页失败', {
                    url: rawUrl,
                    status: (fetched && fetched.status) ? fetched.status : 0,
                    source: (fetched && fetched.source) || 'none',
                    elapsedMs: Date.now() - fStart
                  });
                  return '[Fetch Notice: ' + rawUrl + ' | status=' + (fetched && fetched.status ? fetched.status : 0) + '] Unable to retrieve this specific URL directly right now. Do NOT guess or fabricate page contents; try another public source/URL or answer helpfully from verified context while clearly noting what was unverified.';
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
                  Logger.warn('task', '抓取网页正文过短', { url: rawUrl, source: fetched.source || '', chars: txt.length, elapsedMs: Date.now() - fStart });
                  return '[Webpage: ' + rawUrl + '] Minimal or empty text retrieved; do not guess missing details—check other relevant sources or provide a grounded response with clear scope boundaries.';
                }
                const titleLine = dedupedLines.find(function (ln) { return ln.length >= 4 && ln.length <= 100 && !/^https?:\/\//i.test(ln); });
                const hostLabel = rawUrl.replace(/^https?:\/\//i, '').split('/')[0];
                const cleanTitle = titleLine ? titleLine.replace(/^#+\s*/, '').slice(0, 80) : hostLabel;
                if (Array.isArray(collectedSources)) {
                  collectedSources.push({ title: cleanTitle, url: rawUrl });
                }
                const imgSection = pageImages.length
                  ? ('\n\n[Extracted Images from Webpage (' + pageImages.length + ') — embed the most relevant 1-3 in your Markdown report via ![alt](url)]:\n' + pageImages.map(function (im, idx) {
                      return (idx + 1) + '. ![' + im.alt + '](' + im.url + ')';
                    }).join('\n'))
                  : '';
                Logger.info('task', '抓取网页完成', {
                  url: rawUrl,
                  source: fetched.source || '',
                  chars: txt.length,
                  images: pageImages.length,
                  elapsedMs: Date.now() - fStart
                });
                return '[Webpage: ' + rawUrl + ' | Title: ' + cleanTitle + ' | Source: ' + (fetched.source || 'web') + ' | Images: ' + pageImages.length + ']\n' + txt.slice(0, 5500) + imgSection;
              } catch (fetchErr) {
                Logger.warn('task', '抓取网页异常', { url: rawUrl, elapsedMs: Date.now() - fStart, error: fetchErr && fetchErr.message ? fetchErr.message : String(fetchErr) });
                return '[Fetch Notice: ' + rawUrl + '] Request timed out or blocked. Try another source or note it as unverified.';
              }
            }

            if (name === 'web_search') {
              const rawQ = String(a.query || a.q || a.keyword || '').trim();
              if (!rawQ) return 'Missing search query for web_search.';
              if (typeof RealtimeDataService === 'undefined' || !RealtimeDataService.executeQuery) {
                return 'Web search service is unavailable.';
              }
              const limit = Math.min(8, Math.max(1, Number(a.limit) || 6));
              const res = await RealtimeDataService.executeQuery({ service: 'web_search', query: rawQ, limit: limit });
              // Note: Do NOT push unvisited search directory URLs into collectedSources.
              // Only actually fetched pages (fetch_url) or links explicitly cited in the final report belong in Reference Links.
              return res && res.ok
                ? (res.contextLine + '\n[Tip: Use fetch_url on the most relevant official/article URL(s) above to read full verified details before writing your report.]')
                : ('Web search for "' + rawQ + '" returned no live results (' + ((res && res.spokenFallback) || 'empty') + '). Try another query, fetch_url directly on official URLs, or answer from verified context and bookmarks.');
            }

            if (name === 'search_images') {
              const fallbackTask = (taskId && this.findTaskSnapshotById) ? this.findTaskSnapshotById(taskId) : null;
              const rawQ = String(a.query || a.q || a.keyword || (fallbackTask && fallbackTask.query) || '').trim();
              if (!rawQ) return 'Missing search query for search_images.';
              const limit = Math.min(4, Math.max(1, Number(a.limit) || 3));
              const found = [];
              const seen = new Set();

              const isImgUrl = function (u) {
                const s = String(u || '').trim();
                if (!/^https?:\/\//i.test(s)) return false;
                if (typeof UI !== 'undefined' && UI.isSafeMediaUrl && !UI.isSafeMediaUrl(s, 'image')) return false;
                const clean = s.split('#')[0].split('?')[0].toLowerCase();
                if (/\/(?:favicon|sprite|pixel|1x1|blank)\b|\.ico$/i.test(clean)) return false;
                if (/\.(png|jpe?g|gif|webp|avif|bmp|svg)$/.test(clean)) return true;
                return /(images\.unsplash\.com|images\.pexels\.com|upload\.wikimedia\.org|i\.imgur\.com|picsum\.photos|live\.staticflickr\.com)/i.test(s);
              };

              const addImg = function (url, alt, sourceUrl) {
                if (found.length >= limit) return;
                const cleanU = String(url || '').trim().replace(/[),.;!?]+$/, '');
                if (!isImgUrl(cleanU) || seen.has(cleanU)) return;
                seen.add(cleanU);
                found.push({
                  url: cleanU,
                  alt: String(alt || rawQ).replace(/[\[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || rawQ,
                  sourceUrl: /^https?:\/\//i.test(String(sourceUrl || '')) ? String(sourceUrl).trim() : cleanU
                });
              };

              // Channel 1: Wikimedia Commons API (free, zero-key, CORS-enabled structured JSON)
              try {
                const wmUrl = 'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=' + (limit * 3) +
                  '&gsrsearch=' + encodeURIComponent(rawQ) + '&prop=imageinfo&iiprop=url|mime&iiurlwidth=1200&format=json&origin=*';
                const wmResp = await WebFetcher.fetchWithTimeout(wmUrl, { headers: { 'Accept': 'application/json' } }, 5500);
                if (wmResp && wmResp.ok) {
                  const wmData = await wmResp.json();
                  const pages = (wmData && wmData.query && wmData.query.pages) ? Object.values(wmData.query.pages) : [];
                  for (let pi = 0; pi < pages.length && found.length < limit; pi++) {
                    const pg = pages[pi];
                    const info = (pg && Array.isArray(pg.imageinfo) && pg.imageinfo[0]) ? pg.imageinfo[0] : null;
                    if (!info) continue;
                    const mime = String(info.mime || '').toLowerCase();
                    if (mime && !/^image\/(jpeg|png|webp|gif|svg\+xml)/.test(mime)) continue;
                    const imgUrl = info.thumburl || info.url || '';
                    const cleanTitle = String(pg.title || rawQ).replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '');
                    if (imgUrl) addImg(imgUrl, cleanTitle, info.descriptionurl || imgUrl);
                  }
                }
              } catch (wmErr) {
                Logger.debug('task.search_images', 'Wikimedia Commons 搜图未命中', { error: wmErr && wmErr.message ? wmErr.message : String(wmErr) });
              }

              // Channel 2: Openverse API (free, zero-key, CORS-enabled public CC image search)
              if (found.length < limit) {
                try {
                  const ovUrl = 'https://api.openverse.org/v1/images/?q=' + encodeURIComponent(rawQ) + '&page_size=' + (limit * 2);
                  const ovResp = await WebFetcher.fetchWithTimeout(ovUrl, { headers: { 'Accept': 'application/json' } }, 5500);
                  if (ovResp && ovResp.ok) {
                    const ovData = await ovResp.json();
                    const resList = (ovData && Array.isArray(ovData.results)) ? ovData.results : [];
                    for (let oi = 0; oi < resList.length && found.length < limit; oi++) {
                      const item = resList[oi];
                      const u = (item && (item.url || item.thumbnail)) || '';
                      if (u) addImg(u, (item && item.title) || rawQ, (item && item.foreign_landing_url) || u);
                    }
                  }
                } catch (ovErr) {
                  Logger.debug('task.search_images', 'Openverse 搜图未命中', { error: ovErr && ovErr.message ? ovErr.message : String(ovErr) });
                }
              }

              // Channel 3: WebFetcher with withImages: true fallback
              if (found.length < limit) {
                try {
                  const fetched = await WebFetcher.fetchReadableUrl('https://www.bing.com/images/search?q=' + encodeURIComponent(rawQ), {
                    timeoutMs: 6500,
                    withImages: true
                  });
                  if (fetched && fetched.ok && fetched.text) {
                    const mdImgRe = /!\[([^\]]{0,120})\]\((https?:\/\/[^)\s]+)\)/gi;
                    let m;
                    while ((m = mdImgRe.exec(fetched.text)) !== null && found.length < limit) {
                      addImg(m[2], m[1] || rawQ, m[2]);
                    }
                  }
                } catch (_) {}
              }

              Logger.info('task', '图片检索完成', { query: rawQ, count: found.length });
              if (!found.length) {
                return 'Image search for "' + rawQ + '" found 0 verified public image URLs. Do NOT fabricate image links.';
              }
              if (Array.isArray(collectedSources)) {
                found.forEach(function (it) {
                  collectedSources.push({ title: 'Image: ' + it.alt, url: it.sourceUrl });
                });
              }
              return '[Verified Public Images for "' + rawQ + '" (' + found.length + ') — embed via ![alt](url)]:\n' + found.map(function (it, i) {
                return (i + 1) + '. ![' + it.alt + '](' + it.url + ')';
              }).join('\n');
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

            if (name.indexOf('get_') === 0 && typeof RealtimeDataService !== 'undefined' && typeof ServiceRegistry !== 'undefined') {
              const dynSrvId = name.slice(4);
              const dynSrv = ServiceRegistry.getById ? ServiceRegistry.getById(dynSrvId) : null;
              if (dynSrv) {
                const dynRes = await RealtimeDataService.executeQuery(Object.assign({ service: dynSrvId }, a));
                return dynRes.ok ? dynRes.contextLine : (dynSrvId + ' lookup failed: ' + (dynRes.spokenFallback || 'error'));
              }
            }

            if (name === 'linux_exec' || name === 'linux_write_file' || name === 'linux_read_file' || name === 'linux_list_files' || name === 'linux_export_file') {
              if (typeof LinuxSandboxAPI === 'undefined' || !LinuxSandboxAPI.isConfigured()) {
                return 'Linux sandbox is not configured.';
              }
              try {
                if (name === 'linux_exec') {
                  const res = await LinuxSandboxAPI.exec({
                    command: String(a.command || ''),
                    cwd: a.cwd || '/workspace',
                    timeoutMs: a.timeoutMs,
                    taskId: taskId
                  });
                  return '[exitCode=' + res.exitCode + (res.timedOut ? ' TIMED_OUT' : '') + ']\nSTDOUT:\n' + (res.stdout || '(empty)') + (res.stderr ? ('\nSTDERR:\n' + res.stderr) : '');
                }
                if (name === 'linux_write_file') {
                  const res = await LinuxSandboxAPI.writeFile({ path: a.path, content: a.content, taskId: taskId });
                  return 'Wrote ' + res.bytes + ' bytes to ' + res.path;
                }
                if (name === 'linux_read_file') {
                  const res = await LinuxSandboxAPI.readFile({ path: a.path, offset: a.offset, maxChars: a.maxChars, taskId: taskId });
                  return '[File ' + res.path + ' | chars ' + res.offset + '..' + (res.offset + (res.content || '').length) + '/' + res.totalChars + ']\n' + (res.content || '');
                }
                if (name === 'linux_list_files') {
                  const res = await LinuxSandboxAPI.listFiles({ path: a.path || '/workspace', taskId: taskId });
                  return '[Dir ' + res.path + ']\n' + JSON.stringify(res.entries || []);
                }
                if (name === 'linux_export_file') {
                  const res = await LinuxSandboxAPI.exportFile({ path: a.path, filename: a.filename, taskId: taskId });
                  const isImg = /^image\//i.test(String(res.mime || ''));
                  const _dlLbl = _tbTr({'zh-CN':'下载','zh-TW':'下載','en':'Download','ja':'ダウンロード','ko':'다운로드','fr':'Télécharger','es':'Descargar'});
                  const mdPreview = isImg
                    ? ('![' + res.fileName + '](' + res.inlineUrl + ')\n[' + _dlLbl + ' ' + res.fileName + '](' + res.downloadUrl + ')')
                    : ('[' + _dlLbl + ' ' + res.fileName + ' (' + res.size + ' B)](' + res.downloadUrl + ')');
                  return 'Exported successfully! Include this exact Markdown in your final answer:\n' + mdPreview;
                }
              } catch (sbErr) {
                if (sbErr && (sbErr.code === 'AUTH_REQUIRED' || sbErr.code === 'USERNAME_REQUIRED')) {
                  return sbErr.code + ': Linux 沙箱需要登录并注册专属 @username 后才能使用。请提示用户点击右上角完成登录与 @username 注册后再重试。';
                }
                return 'Linux sandbox error: ' + (sbErr && sbErr.message ? sbErr.message : String(sbErr));
              }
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

        isTaskAborted: function (task, myToken) {
          if (!task || task._cancelled) return true;
          if (myToken !== undefined && task._token !== myToken) return true;
          if (!this.state || !Array.isArray(this.state.runningList)) return true;
          return !this.state.runningList.some(function (x) { return x && x.id === task.id; });
        },

        executeWithCurrentModel: async function (task, myToken) {
          const active = Store.getActiveProviderConfig();
          const replyLang = t('llmReplyLang');
          const isSandboxTaskNow = Boolean(
            task && (
              String(task.category || '').toLowerCase() === 'sandbox' ||
              (typeof LinuxSandboxAPI !== 'undefined' && LinuxSandboxAPI.isSandboxTask && LinuxSandboxAPI.isSandboxTask(task))
            )
          );
          const baseMaxSteps = Math.max(4, Number(TASK_MAX_RESEARCH_ROUNDS) || 4);
          const maxSteps = isSandboxTaskNow ? Math.max(6, baseMaxSteps) : baseMaxSteps;
          const collectedSources = [];
          const observations = [];
          task.round = 0;
          task.maxRounds = maxSteps;
          task.agentSteps = [];

          // 轻量书签目录（仅暴露标题、标签与 URL，由模型自主判断是否需要调用 fetch_url 抓取，不再盲抓无关网页）
          let bookmarkCatalogText = '';
          if (typeof BookmarkStore !== 'undefined' && BookmarkStore.getEnabled) {
            const enabledBookmarks = BookmarkStore.getEnabled().slice(0, 12);
            if (enabledBookmarks.length > 0) {
              bookmarkCatalogText = '[User Bookmarks Catalog — call fetch_url on any URL below ONLY if relevant to this task]:\n' +
                enabledBookmarks.map(function (bm, idx) {
                  return (idx + 1) + '. [' + (bm.tag || 'Web') + '] ' + (bm.title || bm.url) + ' — ' + bm.url + (bm.note ? (' (' + bm.note + ')') : '');
                }).join('\n');
            }
          }

          const self = this;

          // 检测模型是否误把内部工具标记（如 DeepSeek DSML）、未解析 XML 工具块或裸 JSON 片段当正文吐出
          const isMalformedToolLeak = function (txt) {
            const s = String(txt || '').trim();
            if (!s) return true;
            if (/<\s*[｜|]\s*DSML\s*[｜|]/i.test(s)) return true;
            if (/<\s*\/?\s*(?:tool_calls?|function_calls?)\b/i.test(s)) return true;
            if (s.length < 1500 && /<\s*invoke\s+name\s*=/i.test(s)) return true;
            if ((s[0] === '{' && s[s.length - 1] === '}') || (s[0] === '[' && s[s.length - 1] === ']')) {
              if (s.length < 600) return true;
              try { JSON.parse(s); return true; } catch (_) {}
            }
            return false;
          };

          const getBackgroundTools = function () {
            const enabledSrvIds = (typeof ServiceRegistry !== 'undefined' && ServiceRegistry.getEnabled)
              ? ServiceRegistry.getEnabled().map(function (s) { return String(s.id || '').toLowerCase(); })
              : ['web_search', 'weather', 'fx', 'crypto', 'stock'];
            const tools = [
              {
                name: 'search_vault',
                description: 'Search the user\'s local Memory Vault cards for past notes, preferences, or archived context.',
                parameters: {
                  type: 'object',
                  properties: {
                    query: { type: 'string', description: 'Search keywords (empty string returns recent memories).' }
                  }
                }
              },
              {
                name: 'get_profile',
                description: 'Read the user\'s long-term profile, focus topics, and preferences.',
                parameters: { type: 'object', properties: {} }
              },
              {
                name: 'read_current_doc',
                description: 'Read an excerpt from the PDF or TXT document currently open in the reader.',
                parameters: {
                  type: 'object',
                  properties: {
                    query: { type: 'string', description: 'Optional keyword to locate relevant section.' }
                  }
                }
              },
              {
                name: 'fetch_url',
                description: 'Fetch clean readable full text AND extracted images from a specific public web URL (e.g. official pricing, privacy, docs, or review pages). Prefer calling fetch_url in parallel across multiple targets.',
                parameters: {
                  type: 'object',
                  properties: {
                    url: { type: 'string', description: 'Full http:// or https:// URL to fetch.' }
                  },
                  required: ['url']
                }
              },
              {
                name: 'search_images',
                description: 'Search free public image libraries (Wikimedia Commons / Openverse) for verified candidate image URLs to illustrate your report.',
                parameters: {
                  type: 'object',
                  properties: {
                    query: { type: 'string', description: 'Concise English or topical image search keywords.' },
                    limit: { type: 'number', description: 'Max images (1-4).' }
                  },
                  required: ['query']
                }
              }
            ];

            if (typeof LinuxSandboxAPI !== 'undefined' && LinuxSandboxAPI.isConfigured && LinuxSandboxAPI.isConfigured() && (!LinuxSandboxAPI.isSandboxReady || LinuxSandboxAPI.isSandboxReady())) {
              tools.push(
                {
                  name: 'linux_exec',
                  description: 'Execute a shell/Python command inside the user-isolated, internet-enabled Linux sandbox container (preinstalled: python3, pandas, numpy, matplotlib, openpyxl, pillow, pypdf, ffmpeg, pandoc, poppler-utils, fonts-noto-cjk). Outbound internet IS enabled: you can fetch public APIs/files via curl or Python urllib/requests, and install lightweight packages on demand via `pip install --quiet <pkg>`. Use /workspace as working directory. Proactively use this tool whenever exact computation, API/data fetching, chart plotting, QR codes, or file generation helps fulfill the user request—never wait for the user to mention "sandbox".',
                  parameters: {
                    type: 'object',
                    properties: {
                      command: { type: 'string', description: 'Shell command to execute.' },
                      cwd: { type: 'string', description: 'Working directory (default /workspace).' },
                      timeoutMs: { type: 'number', description: 'Timeout in ms (default 60000, max 300000).' }
                    },
                    required: ['command']
                  }
                },
                {
                  name: 'linux_write_file',
                  description: 'Write a text/code/data file into the Linux sandbox container (default under /workspace).',
                  parameters: {
                    type: 'object',
                    properties: {
                      path: { type: 'string', description: 'File path (e.g. /workspace/analyze.py or data.csv).' },
                      content: { type: 'string', description: 'Full text content to write.' }
                    },
                    required: ['path', 'content']
                  }
                },
                {
                  name: 'linux_read_file',
                  description: 'Read a text file from the Linux sandbox container.',
                  parameters: {
                    type: 'object',
                    properties: {
                      path: { type: 'string', description: 'File path to read.' },
                      offset: { type: 'number', description: 'Character offset (default 0).' },
                      maxChars: { type: 'number', description: 'Max chars to read (default 16000).' }
                    },
                    required: ['path']
                  }
                },
                {
                  name: 'linux_list_files',
                  description: 'List files and directories inside the Linux sandbox container.',
                  parameters: {
                    type: 'object',
                    properties: {
                      path: { type: 'string', description: 'Directory path (default /workspace).' }
                    }
                  }
                },
                {
                  name: 'linux_export_file',
                  description: 'Export a generated file (PNG/PDF/CSV/XLSX/DOCX/ZIP) from the Linux sandbox to R2 and return a 24h signed downloadUrl & inlineUrl. ALWAYS include the returned Markdown link/image in your final report.',
                  parameters: {
                    type: 'object',
                    properties: {
                      path: { type: 'string', description: 'Sandbox file path to export (e.g. /workspace/chart.png).' },
                      filename: { type: 'string', description: 'Optional clean download filename.' }
                    },
                    required: ['path']
                  }
                }
              );
            }

            if (enabledSrvIds.indexOf('web_search') >= 0) {
              tools.push({
                name: 'web_search',
                description: 'Free public web search returning top candidate titles, URLs, and snippets. Use to discover competitors, recent updates, or unknown URLs, then call fetch_url on the best URLs for verified details.',
                parameters: {
                  type: 'object',
                  properties: {
                    query: { type: 'string', description: 'Focused search query.' },
                    limit: { type: 'number', description: 'Result count (1-8, default 6).' }
                  },
                  required: ['query']
                }
              });
            }
            if (enabledSrvIds.indexOf('weather') >= 0) {
              tools.push({
                name: 'get_weather',
                description: 'Fetch live weather forecast via Open-Meteo.',
                parameters: {
                  type: 'object',
                  properties: {
                    city: { type: 'string', description: 'City name.' },
                    days: { type: 'number', description: 'Forecast days (1-7).' }
                  },
                  required: ['city']
                }
              });
            }
            if (enabledSrvIds.indexOf('fx') >= 0) {
              tools.push({
                name: 'get_fx',
                description: 'Fetch live currency exchange rate via Frankfurter.',
                parameters: {
                  type: 'object',
                  properties: {
                    from: { type: 'string', description: 'Source currency code (e.g. USD).' },
                    to: { type: 'string', description: 'Target currency code (e.g. CNY).' },
                    amount: { type: 'number', description: 'Amount to convert.' }
                  },
                  required: ['from', 'to']
                }
              });
            }
            if (enabledSrvIds.indexOf('crypto') >= 0) {
              tools.push({
                name: 'get_crypto',
                description: 'Fetch live cryptocurrency price via CoinGecko.',
                parameters: {
                  type: 'object',
                  properties: {
                    coin: { type: 'string', description: 'Coin id or symbol (e.g. bitcoin, ETH).' },
                    vs: { type: 'string', description: 'Quote currency (default usd).' }
                  },
                  required: ['coin']
                }
              });
            }
            if (enabledSrvIds.indexOf('stock') >= 0) {
              tools.push({
                name: 'get_stock',
                description: 'Fetch live stock price quotes.',
                parameters: {
                  type: 'object',
                  properties: {
                    symbols: { type: 'array', items: { type: 'string' }, description: 'Ticker symbols (e.g. ["AAPL","NVDA"]).' }
                  },
                  required: ['symbols']
                }
              });
            }
            if (active.providerId === 'openai' || active.providerId === 'gemini') {
              tools.push({
                name: 'generate_image',
                description: 'Generate an AI image and attach it to this task card (supported on OpenAI and Gemini).',
                parameters: {
                  type: 'object',
                  properties: {
                    prompt: { type: 'string', description: 'Detailed visual description prompt.' },
                    aspect_ratio: { type: 'string', enum: ['1:1', '16:9', '9:16'], description: 'Image aspect ratio.' }
                  },
                  required: ['prompt']
                }
              });
            }
            return tools;
          };

          const buildFullInstruction = function () {
            const extras = []
              .concat(task.notes || [])
              .concat(task.extraQueries || [])
              .filter(Boolean);
            return extras.length
              ? (task.query + '\nAdditional user instructions / supplements: ' + extras.join('; '))
              : task.query;
          };

          const buildResearchSystemPrompt = function (stepNum, isFinalSynthesis) {
            const maxToolRounds = Math.max(1, maxSteps - 1);
            const remainingToolRounds = Math.max(0, maxToolRounds - (stepNum || 1));
            const budgetLine = isFinalSynthesis
              ? 'FINAL REPORT SYNTHESIS: All research rounds are complete. Write the complete, thorough, well-structured Markdown report directly now. Never output tool tags, DSML, or JSON wrappers.'
              : ('Current Research Budget: Round ' + stepNum + ' of ' + maxSteps + ' (' + remainingToolRounds + ' tool-calling round(s) remaining after this one before mandatory final report synthesis). Plan your parallel tool calls so you cover ALL subjects/competitors in the user\'s request cleanly rather than spending every round on only one item.');
            return [
              'You are Ayuni\'s autonomous background research & analysis agent.',
              'Execute the user\'s task thoroughly, accurately, and factually in ' + replyLang + '.',
              budgetLine,
              'Capabilities & Evidence Guidelines:',
              '- You can invoke up to 6 tools in parallel in a single turn. Batch independent lookups together (for example, fetching multiple official competitor pricing/privacy pages or running complementary queries simultaneously).',
              '- Ground factual claims, numbers, dates, and comparisons in verified tool observations or local vault/doc context; cross-check across sources and explicitly note any items that could not be verified live instead of fabricating facts.',
              '- If external fetches fail or return sparse data, never give up with an empty response—combine all verified observations, local memory/profile context, and clear analytical structure while noting unverified items transparently.',
              '- Autonomous Linux Sandbox Execution: When linux_exec / linux_export_file are available, proactively use them WITHOUT waiting for the user to mention "sandbox" or "Python" whenever the task benefits from fetching public APIs/URLs (internet is enabled), exact numerical/statistical computation, generating data charts (matplotlib with Noto Sans CJK SC for Chinese), QR codes (can `pip install --quiet qrcode` on demand), format conversion, or creating downloadable files (XLSX/CSV/PDF/DOCX/ZIP/PNG). Always export generated artifacts via linux_export_file and embed the returned Markdown image/download link verbatim in your final report.',
              '- If the user asks to generate/draw/create artistic/photorealistic imagery and generate_image is available, call generate_image first before concluding.',
              'Output Formatting & Visual Guidelines:',
              '- Write the final report directly in rich, well-structured Markdown (clear H2/H3 sections, comparison tables, concise bullets, key takeaways, and next steps). Never wrap the report in JSON or code fences.',
              '- Visual Enrichment: Whenever fetched observations include [Extracted Images from Webpage ...] or [Verified Public Images ...], actively select and embed the most relevant 1–4 image links using standard Markdown `![alt](url)` inside the matching sections (never invent or guess image URLs).',
              '- When summarizing news, headlines, or multi-item lists from fetched data, include ALL distinct items found (8–15+ items if present) rather than truncating to 3 unless requested.'
            ].join('\n');
          };

          // 智能注水式均衡压缩：过滤空结果/重复抓取/失败噪音，把节省出的配额全部倾斜给真正包含价格与特性数据的官网正文，并完整保留图片链接
          const buildBalancedObservationsDigest = function (totalBudget) {
            if (!observations.length) return '';
            const useful = [];
            const failedNotes = [];
            const seenKey = new Set();

            for (let i = 0; i < observations.length; i++) {
              const rawItem = String(observations[i] || '').trim();
              if (!rawItem) continue;
              // 过滤无信息量的本地空查询
              if (/No matching records found in local Memory Vault\.|No PDF or TXT document is currently open|No user profile configured/i.test(rawItem)) {
                continue;
              }
              // 抓取失败或空壳页浓缩为一行提示，不再霸占整页配额
              if (/\[Fetch Notice:|Minimal or empty text retrieved|returned no live results|Already fetched in Step/i.test(rawItem)) {
                const headLine = rawItem.split('\n')[0] || '';
                const failLine = (rawItem.split('\n')[1] || '').slice(0, 140);
                failedNotes.push(headLine + ' -> ' + failLine);
                continue;
              }
              // 同一工具+同参数去重（优先保留较长版本）
              const firstLine = rawItem.split('\n')[0] || '';
              const keyMatch = firstLine.match(/Tool:\s*([^\s|]+)\s*\|\s*Args:\s*(.+?)\]/);
              const dedupeKey = keyMatch ? (keyMatch[1] + '::' + keyMatch[2]).toLowerCase() : ('idx_' + i);
              if (seenKey.has(dedupeKey)) continue;
              seenKey.add(dedupeKey);

              const imgMarkerIdx = rawItem.indexOf('\n\n[Extracted Images from Webpage');
              const bodyPart = imgMarkerIdx >= 0 ? rawItem.slice(0, imgMarkerIdx) : rawItem;
              const imgPart = imgMarkerIdx >= 0 ? rawItem.slice(imgMarkerIdx, imgMarkerIdx + 800) : '';
              useful.push({ body: bodyPart, img: imgPart, len: bodyPart.length + imgPart.length });
            }

            if (!useful.length) {
              return failedNotes.length ? ('Failed / Empty Lookups:\n' + failedNotes.join('\n')) : '';
            }

            // Water-filling 配额分配：短条目按实际长度占用，剩余配额全部均匀分给长网页（确保官网定价页都能拿到 3000-5500 字完整数据）
            const sortedIdx = useful.map(function (_, idx) { return idx; }).sort(function (a, b) {
              return useful[a].len - useful[b].len;
            });
            const alloc = new Array(useful.length);
            let remainingBudget = totalBudget;
            for (let k = 0; k < sortedIdx.length; k++) {
              const idx = sortedIdx[k];
              const leftCount = sortedIdx.length - k;
              const fairShare = Math.max(800, Math.floor(remainingBudget / leftCount));
              const give = Math.min(useful[idx].len, fairShare);
              alloc[idx] = give;
              remainingBudget = Math.max(0, remainingBudget - give);
            }

            const outParts = [];
            for (let i = 0; i < useful.length; i++) {
              const item = useful[i];
              const budget = alloc[i] || 1000;
              let b = item.body;
              const bLimit = Math.max(500, budget - item.img.length);
              if (b.length > bLimit) {
                b = b.slice(0, bLimit) + '\n[... trimmed ...]';
              }
              outParts.push(b + item.img);
            }
            if (failedNotes.length) {
              outParts.push('[Unavailable / Skipped Lookups Summary]\n' + failedNotes.slice(0, 10).join('\n'));
            }
            return outParts.join('\n---\n').slice(0, totalBudget + 3000);
          };

          // ── 干净单轮纯 Markdown 成稿引擎（放开推理模型输出上限 + 截断检测/自动续写 + 慢脑→快脑弹性容错） ──
          const runFinalMarkdownSynthesis = async function (extraHint) {
            if (self.isTaskAborted(task, myToken)) return '';
            task.round = maxSteps;
            task.stage = t('taskStageSummarizing');
            self.persist();
            self.renderUI();

            const synthMaxTokens = (active.providerId === 'anthropic') ? 8192 : 0; // 非 Anthropic 不人为限死 8192，避免思考型模型 reasoning_content 耗光正文配额

            const buildSynthPrompt = function (budgetChars) {
              const digest = buildBalancedObservationsDigest(budgetChars);
              return [
                buildFullInstruction(),
                bookmarkCatalogText ? ('\n\n' + bookmarkCatalogText) : '',
                digest
                  ? ('\n\nVerified Tool Observations Collected (' + observations.length + ' raw calls, deduplicated & prioritized):\n' + digest)
                  : '\n\n(No external tool observations were retrieved; answer thoughtfully using verified knowledge and clearly note any live figures that need verification.)',
                extraHint ? ('\n\nNote: ' + extraHint) : ''
              ].join('');
            };

            const attempts = [
              { label: 'slow-stream-36k', tier: 'slow', stream: true,  budget: 36000, maxTokens: synthMaxTokens, timeoutMs: 95000 },
              { label: 'fast-stream-32k', tier: 'fast', stream: true,  budget: 32000, maxTokens: synthMaxTokens, timeoutMs: 70000 },
              { label: 'fast-stream-18k', tier: 'fast', stream: true,  budget: 18000, maxTokens: synthMaxTokens, timeoutMs: 60000 },
              { label: 'fast-call-14k',   tier: 'fast', stream: false, budget: 14000, maxTokens: synthMaxTokens, timeoutMs: 45000 }
            ];

            let bestTruncated = '';

            for (let ai = 0; ai < attempts.length; ai++) {
              if (self.isTaskAborted(task, myToken)) return '';
              const plan = attempts[ai];
              const synthUser = buildSynthPrompt(plan.budget);
              try {
                let outTxt = '';
                let finishReason = '';
                let reasoningChars = 0;

                if (plan.stream && typeof LLM !== 'undefined' && typeof LLM.callStreamWithTools === 'function') {
                  const synthRes = await LLM.callStreamWithTools(
                    {
                      providerId: active.providerId,
                      config: active.config,
                      tier: plan.tier,
                      system: buildResearchSystemPrompt(maxSteps, true),
                      messages: [{ role: 'user', content: synthUser }],
                      tools: [],
                      maxTokens: plan.maxTokens,
                      timeoutMs: plan.timeoutMs,
                      _noToolFallback: true
                    },
                    null,
                    function () { return self.isTaskAborted(task, myToken); }
                  );
                  outTxt = String((synthRes && synthRes.text) || '').trim();
                  finishReason = String((synthRes && synthRes.finishReason) || '').toLowerCase();
                  reasoningChars = (synthRes && synthRes.reasoningChars) || 0;
                } else {
                  const plainOut = await LLM.call({
                    providerId: active.providerId,
                    config: active.config,
                    tier: plan.tier,
                    system: buildResearchSystemPrompt(maxSteps, true),
                    messages: [{ role: 'user', content: synthUser }],
                    json: false,
                    maxTokens: plan.maxTokens,
                    timeoutMs: plan.timeoutMs
                  });
                  outTxt = String(plainOut || '').trim();
                }

                const metaInfo = { chars: outTxt.length, reasoningChars: reasoningChars, finishReason: finishReason || '-' };
                const isLengthCut = (finishReason === 'length' || finishReason === 'max_tokens');

                if (outTxt && !isMalformedToolLeak(outTxt)) {
                  // 若因触碰输出上限在很短处被截断（常见于思考链吃光配额），绝不当作成功，立刻切下一档（如快脑非推理模型）
                  if (isLengthCut && outTxt.length < 1500) {
                    if (outTxt.length > bestTruncated.length) bestTruncated = outTxt;
                    Logger.warn('task', '最终报告因输出上限在前半段被截断，切换下一级容错', Object.assign({
                      id: task.id,
                      plan: plan.label
                    }, metaInfo));
                    continue;
                  }

                  // 若已写出较长正文（>=1500字）但在末尾触碰上限，自动补发 1 次无缝续写把报告收尾完整
                  if (isLengthCut && outTxt.length >= 1500) {
                    Logger.info('task', '报告末尾触及输出上限，发起自动续写补齐', Object.assign({ id: task.id, plan: plan.label }, metaInfo));
                    try {
                      const contRes = await LLM.callStreamWithTools(
                        {
                          providerId: active.providerId,
                          config: active.config,
                          tier: 'fast',
                          system: buildResearchSystemPrompt(maxSteps, true),
                          messages: [
                            { role: 'user', content: synthUser },
                            { role: 'assistant', content: outTxt },
                            { role: 'user', content: 'Continue seamlessly from the exact character where your report was cut off. Do NOT repeat earlier sections; complete all remaining tables, comparisons, and conclusions cleanly in Markdown.' }
                          ],
                          tools: [],
                          maxTokens: synthMaxTokens,
                          timeoutMs: 60000,
                          _noToolFallback: true
                        },
                        null,
                        function () { return self.isTaskAborted(task, myToken); }
                      );
                      const contTxt = String((contRes && contRes.text) || '').trim();
                      if (contTxt && !isMalformedToolLeak(contTxt)) {
                        outTxt = outTxt + '\n' + contTxt;
                        metaInfo.continuedChars = contTxt.length;
                        metaInfo.chars = outTxt.length;
                      }
                    } catch (_) {}
                  }

                  Logger.info('task', '最终报告合成成功', Object.assign({ id: task.id, plan: plan.label, sources: observations.length }, metaInfo));
                  return outTxt;
                }

                Logger.warn('task', '最终报告合成返回空正文或畸形内容，切换下一级容错', Object.assign({
                  id: task.id,
                  plan: plan.label,
                  snippet: outTxt.slice(0, 80)
                }, metaInfo));
              } catch (synthErr) {
                Logger.warn('task', '最终报告合成异常，切换下一级容错', {
                  id: task.id,
                  plan: plan.label,
                  error: synthErr && synthErr.message ? synthErr.message : String(synthErr)
                });
              }
            }

            if (bestTruncated) return bestTruncated;
            const srcLines = collectedSources.slice(0, 12).map(function (s, idx) {
              return (idx + 1) + '. [' + (s.title || s.url) + '](' + s.url + ')';
            }).join('\n');
            return _tbTr({
              'zh-CN': '本次已完成外部资料采集（共 {n} 份记录），但最终报告合成阶段因模型超时或响应异常未能生成完整正文，请点击右上角「重跑」重试。',
              'zh-TW': '本次已完成外部資料採集（共 {n} 份記錄），但最終報告合成階段因模型逾時或回應異常未能生成完整正文，請點擊右上角「重跑」重試。',
              'en': 'Collected {n} external observation(s), but final report synthesis timed out or failed. Click "Rerun" in the top-right to retry.',
              'ja': '外部データ（{n}件）を取得しましたが、最終レポートの生成がタイムアウトまたは失敗しました。右上の「再実行」をお試しください。',
              'ko': '외부 자료 {n}건을 수집했으나 최종 보고서 생성이 시간 초과되었거나 실패했습니다. 오른쪽 상단의 "다시 실행"을 눌러 재시도하세요.',
              'fr': '{n} observation(s) collectée(s), mais la synthèse finale a expiré ou échoué. Cliquez sur « Relancer » en haut à droite.',
              'es': 'Se recopilaron {n} observacion(es), pero la síntesis final falló o agotó el tiempo. Haz clic en «Reintentar» arriba a la derecha.'
            }).replace('{n}', String(observations.length)) +
              (srcLines ? ('\n\n### ' + _tbTr({'zh-CN':'已采集参考来源','zh-TW':'已採集參考來源','en':'Collected Sources','ja':'取得済み参照ソース','ko':'수집된 참고 출처','fr':'Sources collectées','es':'Fuentes recopiladas'}) + '\n' + srcLines) : '');
          };

          // ==================================================================
          // 路径 A：原生并行 Tool Calling 循环（Rounds 1..maxSteps-1 自主取数，终轮干净纯 Markdown 成稿）
          // ==================================================================
          if (typeof LLM !== 'undefined' && typeof LLM.callStreamWithTools === 'function') {
            const bgTools = getBackgroundTools();
            const initialUserMsg = bookmarkCatalogText
              ? (buildFullInstruction() + '\n\n' + bookmarkCatalogText)
              : buildFullInstruction();
            const convMessages = [{ role: 'user', content: initialUserMsg }];
            const fetchedUrlStepMap = {};
            let useLegacyFallback = false;
            let lastNonEmptyText = '';
            const maxToolSteps = Math.max(1, maxSteps - 1);

            for (let step = 1; step <= maxToolSteps; step++) {
              if (this.isTaskAborted(task, myToken)) {
                return { answer: '', sources: [] };
              }
              task.round = step;
              task.stage = t('taskStageEvaluating', { round: step + '/' + maxSteps });
              this.persist();
              this.renderUI();

              // 若中途用户通过 action="append" 追补了新要求，同步提醒模型
              if (step > 1 && task.merged) {
                const latestInstr = buildFullInstruction();
                if (convMessages[0] && convMessages[0].role === 'user' && convMessages[0].content.indexOf(latestInstr) < 0) {
                  convMessages.push({ role: 'user', content: 'Updated task instruction with user supplement:\n' + latestInstr });
                }
              }

              let stepRes = null;
              let lastErr = null;
              for (let attempt = 1; attempt <= 2; attempt++) {
                if (this.isTaskAborted(task, myToken)) return { answer: '', sources: [] };
                try {
                  stepRes = await LLM.callStreamWithTools(
                    {
                      providerId: active.providerId,
                      config: active.config,
                      tier: 'slow',
                      system: buildResearchSystemPrompt(step, false),
                      messages: convMessages,
                      tools: bgTools,
                      toolChoice: 'auto',
                      maxTokens: (active.providerId === 'anthropic') ? 8192 : 0,
                      timeoutMs: 75000
                    },
                    null,
                    function () { return self.isTaskAborted(task, myToken); }
                  );
                  lastErr = null;
                  break;
                } catch (callErr) {
                  lastErr = callErr;
                  Logger.warn('task', '原生工具研究步骤网络异常，准备重试', {
                    id: task.id,
                    step: step,
                    attempt: attempt,
                    error: callErr && callErr.message ? callErr.message : String(callErr)
                  });
                  if (attempt < 2) {
                    task.stage = t('taskStageEvaluating', { round: step + '/' + maxSteps }) + ' ' + _tbTr({'zh-CN':'(重试中…)','zh-TW':'(重試中…)','en':'(Retrying…)','ja':'(再試行中…)','ko':'(재시도 중…)','fr':'(Nouvelle tentative…)','es':'(Reintentando…)'});
                    this.persist();
                    this.renderUI();
                    await new Promise(function (resolve) { setTimeout(resolve, 1200); });
                  }
                }
              }

              if (this.isTaskAborted(task, myToken)) return { answer: '', sources: [] };

              if (lastErr) {
                const synthOnErr = observations.length > 0 ? await runFinalMarkdownSynthesis('Some external steps failed; synthesize thoroughly from all available verified observations.') : '';
                if (synthOnErr) {
                  return { answer: synthOnErr, sources: this.normalizeSources(collectedSources, synthOnErr) };
                }
                if (observations.length > 0) {
                  return {
                    answer: _tbTr({'zh-CN':'部分外部请求因网络受限未能全部完成，以下为已获取资料汇总：','zh-TW':'部分外部請求因網路受限未能全部完成，以下為已取得資料彙總：','en':'Some external requests could not complete due to network limits. Summary of collected data:','ja':'一部の外部リクエストがネットワーク制限により完了できませんでした。取得済みデータの概要：','ko':'네트워크 제한으로 일부 외부 요청을 완료하지 못했습니다. 수집된 자료 요약:','fr':'Certaines requêtes externes n’ont pas pu aboutir. Résumé des données collectées :','es':'Algunas solicitudes externas no pudieron completarse. Resumen de datos recopilados:'}) + '\n\n' + observations.join('\n\n---\n\n').slice(0, 12000),
                    sources: this.normalizeSources(collectedSources, '')
                  };
                }
                return {
                  answer: _tbTr({'zh-CN':'外部实时抓取或模型响应当前受限，暂未拿到最新联网核验结果。请稍后重试或补充具体网址与关键词。','zh-TW':'外部即時抓取或模型回應目前受限，暫未取得最新聯網核驗結果。請稍後重試或補充具體網址與關鍵字。','en':'External fetching or model response is currently limited. Please retry later or provide specific URLs/keywords.','ja':'外部データの取得またはモデル応答が一時的に制限されています。しばらくしてから再試行するか、具体的なURL・キーワードを指定してください。','ko':'외부 실시간 조회 또는 모델 응답이 일시적으로 제한되었습니다. 잠시 후 다시 시도하거나 구체적인 URL/키워드를 입력해 주세요.','fr':'La récupération externe ou la réponse du modèle est actuellement limitée. Veuillez réessayer plus tard ou préciser une URL/des mots-clés.','es':'La consulta externa o la respuesta del modelo está limitada actualmente. Inténtalo más tarde o proporciona URLs/palabras clave específicas.'}),
                  sources: this.normalizeSources(collectedSources, '')
                };
              }

              // 若当前模型不支持原生 tools（如老旧 Ollama 模型），自动回退到加固版兼容循环
              if (step === 1 && stepRes && stepRes.fallbackPlainChat && !(stepRes.toolCalls && stepRes.toolCalls.length)) {
                Logger.info('task', '慢脑模型不支持原生 Tool Calling，切换至兼容研究循环', { id: task.id });
                useLegacyFallback = true;
                break;
              }

              const stepText = String((stepRes && stepRes.text) || '').trim();
              const stepCalls = (stepRes && Array.isArray(stepRes.toolCalls)) ? stepRes.toolCalls : [];
              if (stepText && !isMalformedToolLeak(stepText) && stepCalls.length === 0) {
                lastNonEmptyText = stepText;
              }

              task.agentSteps.push({
                step: step,
                thought: stepCalls.length
                  ? ('Parallel tools: ' + stepCalls.map(function (c) { return c.name; }).join(', ')).slice(0, 120)
                  : 'Synthesized final report',
                tool: stepCalls.length ? stepCalls.map(function (c) { return c.name; }).join(',') : 'none'
              });
              Logger.info('task', '原生 Agent Loop 步骤完成', {
                id: task.id,
                step: step,
                tools: stepCalls.map(function (c) { return c.name; }),
                textLen: stepText.length
              });

              // 模型主动停止调工具：校验输出非泄漏标记且未被 length 截断成短残稿，否则自动走干净纯 Markdown 合成兜底
              if (stepCalls.length === 0) {
                const stepFin = String((stepRes && stepRes.finishReason) || '').toLowerCase();
                const isShortLengthCut = (stepFin === 'length' || stepFin === 'max_tokens') && stepText.length < 1500;
                if (stepText && !isMalformedToolLeak(stepText) && !isShortLengthCut) {
                  return {
                    answer: stepText,
                    sources: this.normalizeSources(collectedSources, stepText)
                  };
                }
                Logger.warn('task', '检测到空正文或原始工具标记泄漏，触发干净纯 Markdown 合成兜底', { id: task.id, step: step, snippet: stepText.slice(0, 100) });
                const rescued = await runFinalMarkdownSynthesis();
                const finalOut = rescued || lastNonEmptyText || _tbTr({'zh-CN':'最终报告合成失败，请点击右上角重跑重试。','zh-TW':'最終報告合成失敗，請點擊右上角重跑重試。','en':'Final report synthesis failed. Please click Rerun to retry.','ja':'最終レポートの生成に失敗しました。右上の再実行をお試しください。','ko':'최종 보고서 생성에 실패했습니다. 오른쪽 상단의 다시 실행을 눌러 재시도하세요.','fr':'Échec de la synthèse du rapport final. Cliquez sur Relancer pour réessayer.','es':'Error al sintetizar el informe final. Haz clic en Reintentar.'});
                return {
                  answer: finalOut,
                  sources: this.normalizeSources(collectedSources, finalOut)
                };
              }

              // 并行执行本轮模型请求的全部工具（最多 6 个），同步裁剪 assistantMessage.toolCalls 防止 tool_call_id 数量错位
              const batchCalls = stepCalls.slice(0, 6);
              task.stage = t('taskStageFetching', { round: step + '/' + maxSteps }) + ' [' + batchCalls.map(function (c) { return c.name; }).join(', ') + ']';
              this.persist();
              this.renderUI();

              const toolResults = await Promise.all(batchCalls.map(async function (tc) {
                let obsText = '';
                try {
                  const normFetchUrl = (tc.name === 'fetch_url' && tc.args && tc.args.url)
                    ? String(tc.args.url).trim().replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase()
                    : '';
                  if (normFetchUrl && fetchedUrlStepMap[normFetchUrl]) {
                    obsText = '[Notice: Already fetched in Step ' + fetchedUrlStepMap[normFetchUrl] + '. Reuse the previously fetched observation instead of re-fetching the same URL.]';
                  } else {
                    if (normFetchUrl) fetchedUrlStepMap[normFetchUrl] = step;
                    obsText = await self.runAgentTool(tc.name, tc.args || {}, collectedSources, task.id);
                  }
                } catch (toolErr) {
                  const tMsg = toolErr && toolErr.message ? toolErr.message : String(toolErr);
                  Logger.warn('task', '并行工具执行异常，继续研究', { id: task.id, step: step, tool: tc.name, error: tMsg });
                  obsText = '[Tool Error: ' + tMsg + ']';
                }
                const trimmedObs = String(obsText || '').slice(0, 8000);
                const argSummary = JSON.stringify(tc.args || {}).slice(0, 200);
                observations.push('[Step ' + step + ' Tool: ' + tc.name + ' | Args: ' + argSummary + ']\n' + trimmedObs);
                return {
                  id: tc.id,
                  name: tc.name,
                  content: trimmedObs
                };
              }));

              if (this.isTaskAborted(task, myToken)) return { answer: '', sources: [] };

              convMessages.push({
                role: 'assistant',
                content: isMalformedToolLeak(stepText) ? '' : stepText,
                toolCalls: batchCalls
              });
              convMessages.push({ role: 'tool_results', results: toolResults });
            }

            // 终轮（Round maxSteps）：统一走干净单轮纯 Markdown 合成，彻底杜绝 DSML 泄漏与 tools:[] 400 报错
            if (!useLegacyFallback) {
              task.round = maxSteps;
              const finalRescued = await runFinalMarkdownSynthesis();
              const finalText = finalRescued || lastNonEmptyText || _tbTr({'zh-CN':'最终报告合成失败，请点击右上角重跑重试。','zh-TW':'最終報告合成失敗，請點擊右上角重跑重試。','en':'Final report synthesis failed. Please click Rerun to retry.','ja':'最終レポートの生成に失敗しました。右上の再実行をお試しください。','ko':'최종 보고서 생성에 실패했습니다. 오른쪽 상단의 다시 실행을 눌러 재시도하세요.','fr':'Échec de la synthèse du rapport final. Cliquez sur Relancer pour réessayer.','es':'Error al sintetizar el informe final. Haz clic en Reintentar.'});
              return {
                answer: finalText,
                sources: this.normalizeSources(collectedSources, finalText)
              };
            }
          }

          // ==================================================================
          // 路径 B：兼容降级循环（仅用于不支持原生 Tool Calling 的旧模型）
          // ==================================================================
          const srvToolLines = (typeof ServiceRegistry !== 'undefined' && ServiceRegistry.getAgentToolSpec)
            ? ServiceRegistry.getAgentToolSpec()
            : [
                '- web_search: {"query":"search keywords","limit":6} — free live web search.',
                '- get_weather: {"city":"city name","days":1} — live weather via Open-Meteo.',
                '- get_fx: {"from":"USD","to":"CNY","amount":1} — live exchange rate via Frankfurter.',
                '- get_crypto: {"coin":"bitcoin","vs":"usd"} — live crypto price via CoinGecko.',
                '- get_stock: {"symbols":["AAPL","NVDA"]} — live stock price quote.'
              ].join('\n');
          const toolsSpec = [
            'Available local tools you may call when external/local info is genuinely needed:',
            '- search_vault: {"query":"keywords"} — search user\'s local Memory Vault cards.',
            '- get_profile: {} — read user\'s long-term profile & preferences.',
            srvToolLines,
            '- read_current_doc: {"query":"optional keyword"} — read excerpt from the currently open PDF/TXT document.',
            '- fetch_url: {"url":"https://..."} — fetch clean text content of a specific public web URL.',
            '- search_images: {"query":"search keywords","limit":3} — search public image libraries for verified image URLs.',
            '- generate_image: {"prompt":"detailed visual prompt","aspect_ratio":"1:1|16:9|9:16"} — generate an image (OpenAI/Gemini only).'
          ].filter(Boolean).join('\n');

          for (let step = 1; step <= maxSteps; step++) {
            if (this.isTaskAborted(task, myToken)) return { answer: '', sources: [] };
            task.round = step;
            const isFinalStep = (step === maxSteps);
            task.stage = isFinalStep ? t('taskStageSummarizing') : t('taskStageEvaluating', { round: step + '/' + maxSteps });
            this.persist();
            this.renderUI();

            if (isFinalStep) {
              const synthFinal = await runFinalMarkdownSynthesis();
              if (synthFinal) {
                return { answer: synthFinal, sources: this.normalizeSources(collectedSources, synthFinal) };
              }
            }

            const system = [
              'You are Ayuni\'s multi-step background Agent Loop executor (Step ' + step + '/' + maxSteps + ').',
              'Execute the user\'s task thoroughly, accurately, and factually in ' + replyLang + '.',
              toolsSpec,
              'Output ONLY valid JSON with this exact schema:',
              '{"status":"continue|done","thought":"brief 1-sentence reasoning","tool":"none|search_vault|get_profile|web_search|get_weather|get_fx|get_crypto|get_stock|read_current_doc|fetch_url|search_images|generate_image","args":{},"answer":"structured, accurate final report when status is done","sources":[{"title":"source title","url":"https://..."}]}'
            ].join('\n');

            const userContent = [
              buildFullInstruction(),
              bookmarkCatalogText ? ('\n\n' + bookmarkCatalogText) : '',
              observations.length ? ('\n\nPrevious Tool Observations:\n' + observations.join('\n---\n')) : ''
            ].join('');

            let rawOut = '';
            try {
              rawOut = await LLM.call({
                providerId: active.providerId,
                config: active.config,
                tier: 'slow',
                system: system,
                messages: [{ role: 'user', content: userContent }],
                json: true,
                timeoutMs: 40000
              });
            } catch (callErr) {
              const rescued = await runFinalMarkdownSynthesis();
              return {
                answer: rescued || observations.join('\n\n').slice(0, 8000) || _tbTr({'zh-CN':'外部请求受限，请稍后重试。','zh-TW':'外部請求受限，請稍後重試。','en':'External request limited. Please retry later.','ja':'外部リクエストが制限されています。しばらくしてから再試行してください。','ko':'외부 요청이 제한되었습니다. 잠시 후 다시 시도해 주세요.','fr':'Requête externe limitée. Veuillez réessayer plus tard.','es':'Solicitud externa limitada. Inténtalo más tarde.'}),
                sources: this.normalizeSources(collectedSources, rescued || '')
              };
            }

            if (this.isTaskAborted(task, myToken)) return { answer: '', sources: [] };

            let parsed = null;
            try {
              parsed = LLM.extractJson(rawOut);
            } catch (e) {
              if (!isMalformedToolLeak(rawOut) && String(rawOut || '').trim().length >= 40) {
                return { answer: String(rawOut || '').trim(), sources: this.normalizeSources(collectedSources, rawOut) };
              }
              const rescued = await runFinalMarkdownSynthesis();
              return { answer: rescued || String(rawOut || '').trim(), sources: this.normalizeSources(collectedSources, rescued || rawOut) };
            }

            const status = String((parsed && parsed.status) || 'done').toLowerCase();
            const toolName = String((parsed && parsed.tool) || 'none').toLowerCase();
            const ans = String((parsed && parsed.answer) || '').trim();
            const modelSources = Array.isArray(parsed && parsed.sources) ? parsed.sources : [];

            if (isFinalStep || status === 'done' || toolName === 'none' || !toolName) {
              if (ans && !isMalformedToolLeak(ans)) {
                const allSources = this.normalizeSources(collectedSources.concat(modelSources), ans);
                return { answer: ans, sources: allSources };
              }
              const rescued = await runFinalMarkdownSynthesis();
              const finalAns = rescued || ans || observations.join('\n\n').slice(0, 8000);
              return { answer: finalAns, sources: this.normalizeSources(collectedSources.concat(modelSources), finalAns) };
            }

            task.stage = t('taskStageFetching', { round: step + '/' + maxSteps }) + ' [' + toolName + ']';
            this.persist();
            this.renderUI();
            let obs = '';
            try {
              obs = await this.runAgentTool(toolName, parsed.args, collectedSources, task.id);
            } catch (toolErr) {
              obs = '[Tool Error: ' + (toolErr && toolErr.message ? toolErr.message : String(toolErr)) + ']';
            }
            observations.push('[Step ' + step + ' Tool: ' + toolName + ' | Args: ' + JSON.stringify(parsed.args || {}).slice(0, 200) + ']\n' + String(obs || '').slice(0, 12000));
          }

          const finalFallback = await runFinalMarkdownSynthesis();
          return {
            answer: finalFallback || observations.join('\n\n').slice(0, 8000),
            sources: this.normalizeSources(collectedSources, finalFallback || '')
          };
        },

        // 长文本语音摘要：不限制字数，要求语义完整不断句、关键数据齐全、精炼口语化、去掉客套话
        summarizeForSpeech: async function (task, fullAnswer) {
          const active = Store.getActiveProviderConfig();
          const replyLang = t('llmReplyLang');
          const system = [
            'You are Ayuni speaking casually to a friend.',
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
          if (task.id && this.state.runningList.some(function (x) { return x && x.id === task.id; })) {
            return;
          }
          const myToken = ++this.currentRunToken;
          task._token = myToken;
          task.status = 'running';
          task.maxRounds = this.getExpectedMaxRounds(task);
          task.round = 1;
          task.stage = t('taskStageEvaluating', { round: '1/' + task.maxRounds });
          task.runStartedAt = Date.now();
          this.state.runningList.push(task);
          this.state.running = this.state.runningList[0] || null;
          this.isProcessing = this.state.runningList.length > 0;
          this.appendLog('started', task.title, task.category, 'Execution started');
          this.persist();
          this.renderUI();

          try {
            const execRes = await this.executeWithCurrentModel(task, myToken);
            if (this.isTaskAborted(task, myToken)) return;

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
              if (this.isTaskAborted(task, myToken)) return;
            }

            task.status = 'completed';
            task.stage = t('taskStageDone');
            if (this.isTaskAborted(task, myToken)) return;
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
              TransientImageStore.openLightbox(generatedImgs[0].url, task.title || _tbTr({'zh-CN':'生成图片','zh-TW':'生成圖片','en':'Generated Image','ja':'生成画像','ko':'생성된 이미지','fr':'Image générée','es':'Imagen generada'}));
            }

            if (isLongSummarized) {
              UI.toast(t('taskToastDoneLong', { title: task.title }), 'success');
            } else {
              UI.toast(t('taskToastDoneShort', { title: task.title }), 'success');
            }

            /* Surfaced via TaskFeedPipeline unified Markdown bubble */
          } catch (err) {
            if (this.isTaskAborted(task, myToken)) return;
            const errMsg = err && err.message ? err.message : String(err);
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

            const taskTipBase = _tbTr({ 'zh-CN': '任务', 'zh-TW': '任務', 'en': 'Tasks', 'ja': 'タスク', 'ko': '작업', 'fr': 'Tâches', 'es': 'Tareas' });
            const taskTipLive = runCount > 0
              ? (taskTipBase + ' · ' + runCount + _tbTr({ 'zh-CN': ' 运行中', 'zh-TW': ' 執行中', 'en': ' Running', 'ja': ' 実行中', 'ko': ' 실행 중', 'fr': ' en cours', 'es': ' en curso' }))
              : (unread > 0 ? (taskTipBase + ' · ' + unread + _tbTr({ 'zh-CN': ' 新完成', 'zh-TW': ' 新完成', 'en': ' Done', 'ja': ' 完了', 'ko': ' 완료', 'fr': ' terminé', 'es': ' listo' })) : taskTipBase);
            pill.setAttribute('data-tip', taskTipLive);
            pill.setAttribute('aria-label', taskTipLive);
            pill.removeAttribute('title');
            pill.classList.toggle('is-running', runCount > 0);
            pill.classList.toggle('has-unread', runCount === 0 && unread > 0);

            if (runCount > 0) {
              const activeTitle = running && running.title ? running.title.slice(0, 16) : 'Running';
              const runMaxR = running ? (Number(running.maxRounds) || this.getExpectedMaxRounds(running)) : 0;
              const runCurR = running ? Math.max(1, Math.min(Number(running.round) || 1, runMaxR || 1)) : 0;
              const roundTag = runMaxR > 0 ? (' · ' + runCurR + '/' + runMaxR) : '…';
              text.textContent = runCount > 1
                ? (runCount + ' Tasks Active' + (qLen > 0 ? (' · +' + qLen) : ''))
                : (activeTitle + roundTag + (qLen > 0 ? (' · +' + qLen) : ''));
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
          if (typeof UI !== 'undefined' && typeof UI.renderOsTasksSpace === 'function') UI.renderOsTasksSpace();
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
                      '<span class="mono" style="font-size:11px;font-weight:600;color:var(--text-primary);">' + esc(self.formatRoundProgress(r)) + '</span>' +
                      '<span>' + esc(fmtDuration(r)) + '</span>' +
                      '<button type="button" class="os-icon-btn is-danger" data-task-cancel-running="' + esc(r.id) + '" data-tip="' + esc(t('taskActionCancel')) + '" data-tip-align="right" aria-label="' + esc(t('taskActionCancel')) + '"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg></button>' +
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
                    '<span style="font-size:13px;font-weight:500;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (idx + 1) + '. ' + esc(q.title) + '</span>' +
                    '<button type="button" class="os-icon-btn is-danger" data-task-remove="' + esc(q.id) + '" data-tip="' + esc(t('taskActionCancel')) + '" data-tip-align="right" aria-label="' + esc(t('taskActionCancel')) + '"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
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
                    '<span style="font-size:11px;color:var(--text-muted);flex-shrink:0;font-variant-numeric:tabular-nums;">' + esc(dt) + '</span>' +
                  '</div>' +
                  '<div class="task-card-summary" data-task-open-doc="' + esc(c.id) + '">' + esc(snippet || t('taskSecCompletedPlain')) + '</div>' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:4px;border-top:1px solid var(--hairline);">' +
                    '<div style="display:inline-flex;align-items:center;gap:4px;">' +
                      '<button type="button" class="os-icon-btn" data-task-open-doc="' + esc(c.id) + '" data-tip="' + esc(t('taskActionRead')) + '" aria-label="' + esc(t('taskActionRead')) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg></button>' +
                    '</div>' +
                    '<div style="display:inline-flex;align-items:center;gap:4px;">' +
                      '<button type="button" class="os-icon-btn" data-task-rerun="' + esc(c.id) + '" data-tip="' + esc(t('taskActionRerun')) + '" aria-label="' + esc(t('taskActionRerun')) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg></button>' +
                      '<button type="button" class="os-icon-btn is-danger" data-task-del="' + esc(c.id) + '" data-tip="' + esc(t('taskActionDelete')) + '" data-tip-align="right" aria-label="' + esc(t('taskActionDelete')) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg></button>' +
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

        activeCustomDoc: null,

        openTaskRef: function (taskId, opts) {
          const tid = String(taskId || '').trim();
          if (!tid) return false;

          // 1. Completed task -> open standalone result window directly
          const compHit = (this.state && Array.isArray(this.state.completed))
            ? this.state.completed.find(function (x) { return x && x.id === tid; })
            : null;
          if (compHit) {
            this.openResultWindow(tid);
            return true;
          }

          // 2. Running or queued task -> toast & jump to Tasks space
          const runningList = (this.state && Array.isArray(this.state.runningList)) ? this.state.runningList : [];
          const isRunning = runningList.some(function (x) { return x && x.id === tid; }) ||
            (this.state && this.state.running && this.state.running.id === tid);
          const isQueued = (this.state && Array.isArray(this.state.queue)) &&
            this.state.queue.some(function (x) { return x && x.id === tid; });
          if (isRunning || isQueued) {
            if (typeof UI !== 'undefined') {
              if (typeof UI.switchOsSpace === 'function') UI.switchOsSpace('tasks');
              if (typeof UI.toast === 'function') {
                UI.toast(
                  isRunning
                    ? _tbTr({ 'zh-CN': '该任务仍在后台运行中，已为你切换至任务进度', 'zh-TW': '該任務仍在背景執行中，已為你切換至任務進度', 'en': 'Task is still running in the background', 'ja': 'タスクはバックグラウンドで実行中です。進捗画面へ移動しました', 'ko': '작업이 백그라운드에서 실행 중입니다. 작업 화면으로 이동했습니다', 'fr': 'La tâche s’exécute toujours en arrière-plan', 'es': 'La tarea sigue ejecutándose en segundo plano' })
                    : _tbTr({ 'zh-CN': '该任务仍在排队中，已为你切换至任务队列', 'zh-TW': '該任務仍在排隊中，已為你切換至任務佇列', 'en': 'Task is still queued', 'ja': 'タスクは待機キューに入っています', 'ko': '작업이 대기열에 있습니다', 'fr': 'La tâche est toujours en file d’attente', 'es': 'La tarea sigue en cola' }),
                  'info'
                );
              }
            }
            return false;
          }

          // 3. Fallback: search archived tasks inside opts.archivedTasks or AppState.memories
          const extraArchived = (opts && Array.isArray(opts.archivedTasks)) ? opts.archivedTasks : [];
          let archHit = extraArchived.find(function (x) { return x && x.id === tid; }) || null;
          if (!archHit && typeof AppState !== 'undefined' && Array.isArray(AppState.memories)) {
            for (let i = 0; i < AppState.memories.length; i++) {
              const m = AppState.memories[i];
              if (m && Array.isArray(m.archivedTasks)) {
                const found = m.archivedTasks.find(function (x) { return x && x.id === tid; });
                if (found) { archHit = found; break; }
              }
            }
          }
          if (archHit && typeof this.openDocumentWindow === 'function') {
            this.openDocumentWindow({
              title: archHit.title || t('taskDefaultTitle'),
              markdown: String(archHit.result || archHit.spokenSummary || '').trim() || _tbTr({ 'zh-CN': '（无正文内容）', 'zh-TW': '（無正文內容）', 'en': '(Empty)', 'ja': '（本文なし）', 'ko': '(내용 없음)', 'fr': '(Vide)', 'es': '(Vacío)' }),
              badge: _tbTr({ 'zh-CN': '任务结果', 'zh-TW': '任務結果', 'en': 'Task Result', 'ja': 'タスク結果', 'ko': '작업 결과', 'fr': 'Résultat de tâche', 'es': 'Resultado de tarea' }),
              createdAt: archHit.finishedAt || archHit.createdAt || Date.now(),
              sources: Array.isArray(archHit.sources) ? archHit.sources : [],
              filePrefix: 'Ayuni-task'
            });
            return true;
          }

          // 4. Deleted or missing
          if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
            UI.toast(_tbTr({ 'zh-CN': '该任务结果已不存在或已被删除', 'zh-TW': '該任務結果已不存在或已被刪除', 'en': 'This task result no longer exists', 'ja': 'このタスク結果は存在しないか削除されています', 'ko': '이 작업 결과가 존재하지 않거나 삭제되었습니다', 'fr': 'Ce résultat de tâche n’existe plus', 'es': 'Este resultado de tarea ya no existe' }), 'warn');
          }
          return false;
        },

        openResultWindow: function (taskId) {
          const hit = (this.state.completed || []).find(function (x) { return x.id === taskId; });
          if (!hit) return;
          this.activeCustomDoc = null;
          this.activeResultWindowTaskId = hit.id;
          const badgeEl = document.getElementById('taskResBadge');
          if (badgeEl) badgeEl.textContent = (typeof t === 'function' && t('taskResultBadge') !== 'taskResultBadge') ? t('taskResultBadge') : _tbTr({'zh-CN':'任务结果','zh-TW':'任務結果','en':'Task Result','ja':'タスク結果','ko':'작업 결과','fr':'Résultat','es':'Resultado'});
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
                  const safeAlt = esc(am.alt || _tbTr({'zh-CN':'关联配图','zh-TW':'關聯配圖','en':'Related Image','ja':'関連画像','ko':'관련 이미지','fr':'Image associée','es':'Imagen relacionada'}));
                  const srcBadge = am.sourceUrl
                    ? '<a class="task-anchor-link-chip" href="' + esc(am.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(_tbTr({'zh-CN':'来源：','zh-TW':'來源：','en':'Source: ','ja':'出典：','ko':'출처: ','fr':'Source : ','es':'Fuente: '})) + esc(am.sourceTitle || am.sourceUrl.replace(/^https?:\/\//, '').split('/')[0]) + ' ↗</a>'
                    : '';
                  return (
                    '<div class="task-anchored-card" data-media-anchor-id="' + esc(am.id) + '" data-media-url="' + safeSrc + '">' +
                      '<img class="task-img-thumb" style="max-height:250px;" referrerpolicy="no-referrer" src="' + safeSrc + '" alt="' + safeAlt + '" data-win-lightbox-url="' + safeSrc + '" data-win-lightbox-cap="' + safeAlt + '" />' +
                      '<div class="task-anchored-meta">' +
                        '<span class="chat-media-cap" title="' + safeAlt + '">' + safeAlt + '</span>' +
                        '<span style="display:inline-flex;align-items:center;gap:6px;">' +
                          srcBadge +
                          '<a class="chat-media-open" href="' + safeSrc + '" target="_blank" rel="noopener noreferrer">' + esc(_tbTr({'zh-CN':'原图 ↗','zh-TW':'原圖 ↗','en':'Original ↗','ja':'元画像 ↗','ko':'원본 ↗','fr':'Original ↗','es':'Original ↗'})) + '</a>' +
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
              ? '<span class="task-anchor-link-chip">' + esc(_tbTr({'zh-CN':'关联配图 ','zh-TW':'關聯配圖 ','en':'Related Images ','ja':'関連画像 ','ko':'관련 이미지 ','fr':'Images associées ','es':'Imágenes relacionadas '})) + bMedia.length + '</span>'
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
                '<div style="font-size:13px;font-weight:600;color:var(--text-primary);">' + esc(_tbTr({'zh-CN':'生成图片（临时预览）','zh-TW':'生成圖片（臨時預覽）','en':'Generated Images (Temporary)','ja':'生成画像（一時プレビュー）','ko':'생성된 이미지 (임시)','fr':'Images générées (Temporaire)','es':'Imágenes generadas (Temporal)'})) + '</div>' +
                '<div class="task-search-img-grid">' +
                genImgs.map(function (im, idx) {
                  return (
                    '<div class="task-img-card">' +
                      '<img class="task-img-thumb" style="max-height:260px;" referrerpolicy="no-referrer" src="' + esc(im.url) + '" data-win-lightbox-url="' + esc(im.url) + '" data-win-lightbox-cap="' + esc(hit.title || '') + '" alt="Generated image ' + (idx + 1) + '" />' +
                      '<div class="task-img-bar">' +
                        '<span>' + esc(_tbTr({'zh-CN':'内存暂存','zh-TW':'記憶體暫存','en':'In memory','ja':'メモリ保存','ko':'메모리 저장','fr':'En mémoire','es':'En memoria'})) + '</span>' +
                        '<a href="' + esc(im.url) + '" download="ayn-image-' + esc(hit.id) + '-' + (idx + 1) + '.png" class="btn-ghost" style="padding:2px 9px;font-size:11px;text-decoration:none;">' + esc(_tbTr({'zh-CN':'下载原图','zh-TW':'下載原圖','en':'Download','ja':'ダウンロード','ko':'다운로드','fr':'Télécharger','es':'Descargar'})) + '</a>' +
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
                '<details class="task-media-index-details">' +
                  '<summary class="task-media-index-summary">' +
                    '<span>' + esc(_tbTr({'zh-CN':'图片索引','zh-TW':'圖片索引','en':'Image Index','ja':'画像一覧','ko':'이미지 목록','fr':'Index des images','es':'Índice de imágenes'})) + ' (' + visualIndexItems.length + ')</span>' +
                    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
                  '</summary>' +
                  '<div class="task-media-index-grid">' +
                  visualIndexItems.map(function (vi, i) {
                    const targetBlockId = 'reader-block-' + vi.blockIndex;
                    return (
                      '<button type="button" class="task-media-index-item" data-scroll-block="' + esc(targetBlockId) + '" data-lightbox-url="' + esc(vi.url) + '" data-lightbox-cap="' + esc(vi.alt || (_tbTr({'zh-CN':'配图 #','zh-TW':'配圖 #','en':'Image #','ja':'画像 #','ko':'이미지 #','fr':'Image #','es':'Imagen #'}) + (i + 1))) + '">' +
                        '<img class="task-media-index-thumb" referrerpolicy="no-referrer" src="' + esc(vi.url) + '" alt="' + esc(vi.alt || _tbTr({'zh-CN':'配图','zh-TW':'配圖','en':'Image','ja':'画像','ko':'이미지','fr':'Image','es':'Imagen'})) + '" />' +
                        '<span style="font-size:12px;font-weight:500;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(vi.alt || (_tbTr({'zh-CN':'配图 #','zh-TW':'配圖 #','en':'Image #','ja':'画像 #','ko':'이미지 #','fr':'Image #','es':'Imagen #'}) + (i + 1))) + '</span>' +
                        '<span style="font-size:11px;color:var(--text-secondary);font-variant-numeric:tabular-nums;">' + esc(_tbTr({'zh-CN':'第 {n} 段','zh-TW':'第 {n} 段','en':'Section {n}','ja':'第 {n} 段落','ko':'{n}번째 문단','fr':'Section {n}','es':'Sección {n}'}).replace('{n}', String(vi.blockIndex + 1))) + '</span>' +
                      '</button>'
                    );
                  }).join('') +
                  '</div>' +
                '</details>' +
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
                const _openLbl = _tbTr({ 'zh-CN': '在新窗口打开 ↗', 'zh-TW': '在新視窗開啟 ↗', 'en': 'Open in new tab ↗', 'ja': '新しいタブで開く ↗', 'ko': '새 탭에서 열기 ↗', 'fr': 'Ouvrir dans un nouvel onglet ↗', 'es': 'Abrir en nueva pestaña ↗' });
                const _fbLbl = _tbTr({ 'zh-CN': '外链受限或暂无法直接加载', 'zh-TW': '外連受限或暫無法直接載入', 'en': 'External image restricted or failed to load', 'ja': '外部画像の読み込みが制限されています', 'ko': '외부 이미지가 제한되었거나 불러올 수 없습니다', 'fr': 'Image externe restreinte ou impossible à charger', 'es': 'Imagen externa restringida o no disponible' });
                const link = /^https?:\/\//i.test(u)
                  ? ('<a class="chat-media-open" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(_openLbl) + '</a>')
                  : '';
                card.innerHTML = '<div class="chat-media-fallback"><span>' + esc(_fbLbl) + '</span>' + link + '</div>';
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
            const _writingEnabled = !!(typeof window !== 'undefined' && window.AYN_ENABLE_WRITING_STUDIO === true);
            impDocBtn.classList.toggle('hidden', !_writingEnabled);
            if (_writingEnabled) {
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
          }
          if (vaultBtn) {
            vaultBtn.classList.remove('hidden');
            vaultBtn.setAttribute('title', t('taskBtnVault'));
            vaultBtn.setAttribute('aria-label', t('taskBtnVault'));
            vaultBtn.onclick = function () { self.saveToVault(hit.id); };
          }
          if (rerunBtn) {
            rerunBtn.classList.remove('hidden');
            rerunBtn.setAttribute('title', t('taskBtnRerun'));
            rerunBtn.setAttribute('aria-label', t('taskBtnRerun'));
            rerunBtn.onclick = function () {
              setFullscreen(false);
              modal.classList.add('hidden');
              self.rerunCompleted(hit.id);
            };
          }
          if (delBtn) {
            delBtn.classList.remove('hidden');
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
        },

        openDocumentWindow: function (docOpts) {
          const opts = docOpts || {};
          const titleStr = String(opts.title || t('pdfReportTitle') || 'Ayuni Document').trim();
          const mdText = String(opts.markdown || '').trim();
          const badgeText = String(opts.badge || _tbTr({ 'zh-CN': '对话成稿', 'zh-TW': '對話成稿', 'en': 'Document', 'ja': 'ドキュメント', 'ko': '문서', 'fr': 'Document', 'es': 'Documento' })).trim();
          const createdTs = Number(opts.createdAt) || Date.now();
          this.activeResultWindowTaskId = '__custom_doc__';
          this.activeCustomDoc = {
            id: '__custom_doc__',
            title: titleStr,
            result: mdText,
            sources: Array.isArray(opts.sources) ? opts.sources : [],
            filePrefix: String(opts.filePrefix || 'Ayuni-doc')
          };

          const modal = document.getElementById('taskResultWindowModal');
          const badgeEl = document.getElementById('taskResBadge');
          const titleEl = document.getElementById('taskResultWinTitle');
          const metaEl = document.getElementById('taskResultWinMeta');
          const bodyEl = document.getElementById('taskResultWinBody');
          const fsBtn = document.getElementById('taskResultWinFullscreenBtn');
          const impDocBtn = document.getElementById('taskResultWinImportDocBtn');
          const vaultBtn = document.getElementById('taskResultWinVaultBtn');
          const rerunBtn = document.getElementById('taskResultWinRerunBtn');
          const delBtn = document.getElementById('taskResultWinDelBtn');
          const closeBtn = document.getElementById('closeTaskResultWinBtn');
          const winExportPdfBtn = document.getElementById('taskResultWinExportPdfBtn');
          if (!modal || !bodyEl) return;

          const dtStr = new Date(createdTs).toLocaleString(getLangConfig().locale);
          if (badgeEl) badgeEl.textContent = badgeText;
          if (titleEl) titleEl.textContent = titleStr;
          if (metaEl) metaEl.textContent = dtStr;

          let displayMd = mdText;
          const leadingH1 = displayMd.match(/^#\s+(.+?)(?:\n+|$)/);
          if (leadingH1) {
            const normH1 = leadingH1[1].replace(/[*_`~#\s]+/g, '').toLowerCase();
            const normTitle = titleStr.replace(/[*_`~#\s]+/g, '').toLowerCase();
            if (normH1 && normTitle && (normH1 === normTitle || normTitle.indexOf(normH1) === 0 || normH1.indexOf(normTitle) === 0)) {
              displayMd = displayMd.slice(leadingH1[0].length).trim();
            }
          }
          const renderedHtml = (typeof UI !== 'undefined' && UI.renderMarkdown)
            ? UI.renderMarkdown(displayMd)
            : UI.escapeHtml(displayMd).replace(/\n/g, '<br>');
          bodyEl.innerHTML =
            '<div class="task-reader-stream">' +
              '<div class="task-reader-block">' +
                '<div class="task-reader-prose md-content">' + renderedHtml + '</div>' +
              '</div>' +
            '</div>';
          if (typeof UI !== 'undefined' && UI.bindBubbleMediaEvents) UI.bindBubbleMediaEvents(bodyEl);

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
          if (winExportPdfBtn) {
            winExportPdfBtn.setAttribute('title', t('summaryExportPdfBtn'));
            winExportPdfBtn.setAttribute('aria-label', t('summaryExportPdfBtn'));
          }
          if (impDocBtn) impDocBtn.classList.add('hidden');
          if (vaultBtn) {
            if (opts.allowSaveMemory) {
              vaultBtn.classList.remove('hidden');
              vaultBtn.disabled = false;
              vaultBtn.setAttribute('title', t('taskBtnVault'));
              vaultBtn.setAttribute('aria-label', t('taskBtnVault'));
              vaultBtn.onclick = function () {
                if (typeof AppState === 'undefined' || typeof Store === 'undefined') return;
                const pts = String(mdText || '').split(/\n+/).map(function (s) { return s.replace(/^[-*•#\d.\s>]+/, '').trim(); }).filter(Boolean).slice(0, 5);
                const card = {
                  id: 'mem_doc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                  createdAt: Date.now(),
                  title: titleStr,
                  topic: badgeText || _tbTr({ 'zh-CN': '对话成稿', 'zh-TW': '對話成稿', 'en': 'Document', 'ja': 'ドキュメント', 'ko': '문서', 'fr': 'Document', 'es': 'Documento' }),
                  points: pts.length ? pts : [_tbTr({ 'zh-CN': '由对话成稿存入记忆时间轴。', 'zh-TW': '由對話成稿存入記憶時間軸。', 'en': 'Saved from generated document.', 'ja': '生成ドキュメントからメモリへ保存されました。', 'ko': '생성된 문서에서 메모리 타임라인으로 저장되었습니다.', 'fr': 'Enregistré depuis le document généré.', 'es': 'Guardado desde el documento generado.' })],
                  todos: [],
                  transcript: [{ role: 'assistant', text: mdText.slice(0, 14000), at: Date.now() }],
                  archivedTasks: []
                };
                AppState.memories = Store.saveMemories([card].concat(AppState.memories || []));
                vaultBtn.disabled = true;
                if (typeof UI !== 'undefined') {
                  if (UI.renderVaultTab) UI.renderVaultTab();
                  if (UI.activeOsSpace === 'memory' && UI.renderOsMemorySpace) UI.renderOsMemorySpace();
                  if (UI.toast) UI.toast(_tbTr({ 'zh-CN': '已存入记忆时间轴', 'zh-TW': '已存入記憶時間軸', 'en': 'Saved to Memory Timeline', 'ja': 'メモリタイムラインに保存しました', 'ko': '메모리 타임라인에 저장되었습니다', 'fr': 'Enregistré dans la chronologie Mémoire', 'es': 'Guardado en la línea temporal de Memoria' }), 'success');
                }
              };
            } else {
              vaultBtn.classList.add('hidden');
              vaultBtn.onclick = null;
            }
          }
          if (rerunBtn) rerunBtn.classList.add('hidden');
          if (delBtn) delBtn.classList.add('hidden');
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
