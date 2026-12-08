'use strict';

/* ============================================================================
       * 9. 真实麦克风 AnalyserNode 音量表、Web Speech STT 与 TTS
       * ============================================================================ */
      class MicLevelMeter {
        constructor(onLevel) {
          this.onLevel = onLevel;
          this.stream = null;
          this.audioCtx = null;
          this.analyser = null;
          this.rafId = 0;
          this.data = null;
          this.smooth = 0;
        }

        async start() {
          if (this.stream) return true;
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            Logger.warn('mic', '当前浏览器不支持 getUserMedia');
            return false;
          }
          try {
            this.stream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
            });
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            this.audioCtx = new AudioCtx();
            const src = this.audioCtx.createMediaStreamSource(this.stream);
            this.analyser = this.audioCtx.createAnalyser();
            this.analyser.fftSize = 256;
            src.connect(this.analyser);
            this.data = new Uint8Array(this.analyser.frequencyBinCount);

            const self = this;
            function sample() {
              if (!self.analyser) return;
              self.analyser.getByteTimeDomainData(self.data);
              let sum = 0;
              for (let i = 0; i < self.data.length; i++) {
                const v = (self.data[i] - 128) / 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / self.data.length);
              const target = Math.min(1, rms * 4.5);
              self.smooth = self.smooth * 0.72 + target * 0.28;
              self.onLevel(self.smooth);
              self.rafId = requestAnimationFrame(sample);
            }
            this.rafId = requestAnimationFrame(sample);
            Logger.info('mic', '麦克风已开启并接入实时音量检测');
            return true;
          } catch (e) {
            Logger.error('mic', '麦克风开启失败', { error: e && e.message ? e.message : String(e) });
            this.stop();
            return false;
          }
        }

        stop() {
          if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
          }
          this.analyser = null;
          this.smooth = 0;
          try { this.onLevel(0); } catch (e) { /* 忽略 */ }
          if (this.stream) {
            try {
              this.stream.getTracks().forEach(function (tr) { tr.stop(); });
            } catch (e) { /* 忽略 */ }
            this.stream = null;
          }
          if (this.audioCtx) {
            try {
              if (this.audioCtx.state !== 'closed') {
                this.audioCtx.close().catch(function () { });
              }
            } catch (e) { /* 忽略 */ }
            this.audioCtx = null;
          }
        }
      }

      class SpeechRecognizer {
        constructor(handlers) {
          const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
          this.supported = !!SR;
          this.SR = SR;
          this.recognition = null;
          this.active = false;
          this.starting = false;
          this.failCount = 0;
          this.lastStartAt = 0;
          this.lastActivityAt = 0;
          this.heardInCycle = false;
          this.lang = 'zh-CN';
          this.fallbackLangs = [];
          this.activeLang = 'zh-CN';
          this.patienceMs = 250;
          this.buffer = '';
          this.flushTimer = null;
          this.restartTimer = null;
          this._uttStartAt = 0;
          this._uttFirstResultAt = 0;
          this._uttLastFinalAt = 0;
          this._uttFlushDelayMs = 0;
          this.onSpeechStart = handlers.onSpeechStart;
          this.onInterim = handlers.onInterim;
          this.onFinal = handlers.onFinal;
          this.onError = handlers.onError;
          this.onFatalStop = handlers.onFatalStop;
          this.localModeCache = {};
        }

        configure(opts) {
          const nextLang = (opts && opts.lang) || 'zh-CN';
          const langChanged = this.lang !== nextLang;
          this.lang = nextLang;
          this.patienceMs = (opts && opts.patienceMs) || 250;
          if (this.recognition && langChanged && this.active) {
            this.stop();
            this.start();
          }
        }

        start() {
          if (!this.supported) return false;
          if (this.active && (this.recognition || this.starting)) return true;
          clearTimeout(this.restartTimer);
          this.active = true;
          this.starting = false;
          this.failCount = 0;
          this.fallbackLangs = [this.lang, 'zh-CN', ''].filter(function (v, i, arr) {
            return arr.indexOf(v) === i;
          });
          this.activeLang = this.fallbackLangs.shift();
          this.spawn();
          return true;
        }

        // 浏览器原生 isFinal 已完成静音收尾，不再做本地正则猜测与二次延迟

        flushBufferNow() {
          if (this.flushTimer) {
            clearTimeout(this.flushTimer);
            this.flushTimer = null;
          }
          const text = this.buffer.trim();
          this.buffer = '';
          if (text) {
            const now = performance.now();
            const totalMs = this._uttStartAt ? Math.round(now - this._uttStartAt) : 0;
            const firstResultMs = (this._uttStartAt && this._uttFirstResultAt) ? Math.round(this._uttFirstResultAt - this._uttStartAt) : 0;
            const recognizeMs = (this._uttStartAt && this._uttLastFinalAt) ? Math.round(this._uttLastFinalAt - this._uttStartAt) : 0;
            const flushWaitMs = this._uttLastFinalAt ? Math.round(now - this._uttLastFinalAt) : 0;
            console.log(
              '[Ayn:STT] 识别提交 | 总耗时: ' + totalMs + 'ms | 首字响应: ' + firstResultMs + 'ms | 开口→Final: ' + recognizeMs + 'ms | 语尾等待(flushTimer): ' + flushWaitMs + 'ms (设定 ' + (this._uttFlushDelayMs || 0) + 'ms) | 文本:',
              text
            );
            this._uttStartAt = 0;
            this._uttFirstResultAt = 0;
            this._uttLastFinalAt = 0;
            this._uttFlushDelayMs = 0;
            if (this.onInterim) this.onInterim('');
            if (this.onFinal) this.onFinal(text);
          } else {
            this._uttStartAt = 0;
            this._uttFirstResultAt = 0;
            this._uttLastFinalAt = 0;
            this._uttFlushDelayMs = 0;
          }
        }

        async resolveLocalMode(lang) {
          if (!this.SR || !lang) return false;
          if (Object.prototype.hasOwnProperty.call(this.localModeCache, lang)) {
            return this.localModeCache[lang];
          }
          if (typeof this.SR.available !== 'function') {
            this.localModeCache[lang] = false;
            return false;
          }
          try {
            const opts = { langs: [lang], processLocally: true };
            const status = await this.SR.available(opts);
            Logger.info('stt', '检测端侧本地语音包状态', { lang: lang, status: status });
            if (status === 'available') {
              this.localModeCache[lang] = true;
              return true;
            }
            if (status === 'downloadable' && typeof this.SR.install === 'function') {
              Logger.info('stt', '正在尝试安装端侧本地语音包', { lang: lang });
              const installed = await this.SR.install(opts);
              this.localModeCache[lang] = !!installed;
              Logger.info('stt', '端侧本地语音包安装结果', { lang: lang, installed: !!installed });
              return !!installed;
            }
          } catch (e) {
            Logger.warn('stt', '检测端侧本地语音包异常，将回退默认识别模式', {
              lang: lang,
              error: e && e.message ? e.message : String(e)
            });
          }
          this.localModeCache[lang] = false;
          return false;
        }

        async spawn() {
          if (!this.active || !this.SR || this.starting || this.recognition) return;
          this.starting = true;
          this.heardInCycle = false;
          const self = this;

          let useLocal = false;
          if (IS_CHROME && this.activeLang) {
            useLocal = await this.resolveLocalMode(this.activeLang);
            if (!this.active) {
              this.starting = false;
              return;
            }
          }

          try {
            const rec = new this.SR();
            if (this.activeLang) {
              rec.lang = this.activeLang;
            }
            if (useLocal && 'processLocally' in rec) {
              rec.processLocally = true;
            }
            rec.continuous = true;
            rec.interimResults = true;
            rec.maxAlternatives = 1;

            rec.onstart = function () {
              self.starting = false;
              const now = Date.now();
              self.lastStartAt = now;
              self.lastActivityAt = now;
              Logger.info('stt', '识别实例已启动', {
                lang: self.activeLang || 'browser-default',
                processLocally: !!rec.processLocally
              });
            };

            rec.onaudiostart = function () {
              Logger.info('stt', '已捕获音频输入流');
            };

            rec.onspeechstart = function () {
              self.heardInCycle = true;
              if (!self._uttStartAt) self._uttStartAt = performance.now();
              if (self.onSpeechStart) self.onSpeechStart();
            };

            rec.onresult = function (ev) {
              const perfNow = performance.now();
              if (!self._uttStartAt) self._uttStartAt = perfNow;
              if (!self._uttFirstResultAt) self._uttFirstResultAt = perfNow;
              self.lastResultAt = Date.now();
              self.heardInCycle = true;
              self.failCount = 0;
              self.lastActivityAt = Date.now();
              let interim = '';
              let finalChunk = '';
              for (let i = ev.resultIndex; i < ev.results.length; i++) {
                const res = ev.results[i];
                const txt = res[0] ? res[0].transcript : '';
                if (res.isFinal) {
                  finalChunk += txt;
                } else {
                  interim += txt;
                }
              }
              if (finalChunk.trim()) {
                self.buffer = (self.buffer + ' ' + finalChunk.trim()).trim();
                self._uttLastFinalAt = perfNow;
              }
              const preview = (self.buffer + ' ' + interim).trim();
              if (self.buffer && !interim.trim()) {
                // isFinal 零延迟直接提交，取消二次 flushTimer 等待
                self._uttFlushDelayMs = 0;
                self.flushBufferNow();
              } else if (preview) {
                if (self.onSpeechStart) self.onSpeechStart();
                if (self.onInterim) self.onInterim(preview);
              }
            };

            rec.onerror = function (ev) {
              self.starting = false;
              const errCode = ev && ev.error ? ev.error : 'unknown';
              Logger.warn('stt', '识别回调报错', { error: errCode, heardInCycle: self.heardInCycle });

              if (errCode === 'no-speech' || errCode === 'aborted') {
                return;
              }

              if (errCode === 'language-not-supported') {
                if (self.fallbackLangs.length > 0) {
                  self.activeLang = self.fallbackLangs.shift();
                  Logger.warn('stt', '当前语言不受支持，尝试降级语言重试', { nextLang: self.activeLang || 'browser-default' });
                  return;
                }
                self.active = false;
                if (self.onFatalStop) self.onFatalStop(errCode);
                if (self.onError) {
                  self.onError(t('sttLangUnsupported'));
                }
                return;
              }

              self.failCount++;
              if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
                self.active = false;
                if (self.onFatalStop) self.onFatalStop(errCode);
                if (self.onError) self.onError(t('sttPermDenied'));
                return;
              }

              if (self.failCount >= 3 || errCode === 'audio-capture') {
                self.active = false;
                if (self.onFatalStop) self.onFatalStop(errCode);
                if (self.onError) {
                  self.onError(diagText(errCode));
                }
              }
            };

            rec.onend = function () {
              const durationMs = self.lastStartAt ? (Date.now() - self.lastStartAt) : 0;
              self.starting = false;
              self.recognition = null;
              Logger.info('stt', '识别实例结束', {
                active: self.active,
                durationMs: durationMs,
                heardInCycle: self.heardInCycle,
                failCount: self.failCount
              });

              if (!self.active) {
                self.flushBufferNow();
                return;
              }

              // 若未听到任何声音且在 900ms 内快速结束，视为不稳定重连周期，熔断防死循环
              if (!self.heardInCycle && durationMs > 0 && durationMs < 900) {
                self.failCount++;
                if (self.failCount >= 3) {
                  self.active = false;
                  meter.stop();
                  if (self.onFatalStop) self.onFatalStop('rapid-end');
                  if (self.onError) {
                    self.onError(t('sttRapidEnd'));
                  }
                  return;
                }
              }

              if (self.buffer && !self.flushTimer) {
                self.flushBufferNow();
              }

              const delay = Math.min(2500, 450 + self.failCount * 600);
              clearTimeout(self.restartTimer);
              self.restartTimer = setTimeout(function () {
                if (self.active && !self.recognition && !self.starting) {
                  self.spawn();
                }
              }, delay);
            };

            this.recognition = rec;
            rec.start();
          } catch (e) {
            this.starting = false;
            this.active = false;
            Logger.error('stt', '调用 rec.start() 抛异常', { error: e && e.message ? e.message : String(e) });
            if (self.onFatalStop) self.onFatalStop('start-exception');
            if (self.onError) {
              self.onError(t('sttStartFail', { err: e && e.message ? e.message : String(e) }));
            }
          }
        }

        clearBuffer() {
          if (this.flushTimer) {
            clearTimeout(this.flushTimer);
            this.flushTimer = null;
          }
          this.buffer = '';
          this._uttStartAt = 0;
          this._uttFirstResultAt = 0;
          this._uttLastFinalAt = 0;
          this._uttFlushDelayMs = 0;
        }

        refresh(reason) {
          if (!this.supported || !this.active) return false;
          Logger.info('stt', '刷新语音识别实例以防止 Chrome 假死', { reason: reason || 'post-speak' });
          clearTimeout(this.restartTimer);
          this.clearBuffer();
          this.starting = false;
          this.failCount = 0;
          if (this.recognition) {
            const oldRec = this.recognition;
            this.recognition = null;
            try {
              oldRec.onstart = null;
              oldRec.onaudiostart = null;
              oldRec.onspeechstart = null;
              oldRec.onresult = null;
              oldRec.onerror = null;
              oldRec.onend = null;
              oldRec.abort();
            } catch (e) { /* 忽略 */ }
          }
          const self = this;
          this.restartTimer = setTimeout(function () {
            if (self.active && !self.recognition && !self.starting) {
              self.spawn();
            }
          }, 260);
          return true;
        }

        ensureRunning(forceChromeRefresh, reason) {
          if (!this.supported) return false;
          if (!this.active || (!this.recognition && !this.starting)) {
            Logger.info('stt', '检测到语音识别未运行，自动恢复倾听');
            return this.start();
          }
          if (forceChromeRefresh && IS_CHROME && window.location.protocol !== 'file:') {
            return this.refresh(reason || 'chrome-post-speak');
          }
          return true;
        }

        stop() {
          this.active = false;
          this.starting = false;
          this.failCount = 0;
          this.lastStartAt = 0;
          this.heardInCycle = false;
          if (this.flushTimer) {
            clearTimeout(this.flushTimer);
            this.flushTimer = null;
          }
          clearTimeout(this.restartTimer);
          this.buffer = '';
          if (this.recognition) {
            const rec = this.recognition;
            this.recognition = null;
            try {
              rec.onstart = null;
              rec.onaudiostart = null;
              rec.onspeechstart = null;
              rec.onresult = null;
              rec.onerror = null;
              rec.onend = null;
              rec.abort();
            } catch (e) { /* 忽略 */ }
          }
        }
      }

      class SpeechSpeaker {
        constructor() {
          this.supported = typeof window.speechSynthesis !== 'undefined';
          this.voicePolicy = 'zh_male_bilingual';
          this.defaultPitch = 0.96;
        }

        // 跨系统音色打分：优先本机中文男声（支持中英混读），无男声时回退本机中英混读音色，再按语言与首项兜底
        scoreVoice(voice, targetLang) {
          if (!voice || voice.localService !== true) return -9999;
          const name = String(voice.name || '');
          const lang = String(voice.lang || '');
          const lowerName = name.toLowerCase();
          const lowerLang = lang.toLowerCase();
          const isZh = lowerLang.indexOf('zh') === 0 || /中文|普通话|国语|粤语|汉语|tingting|xiaoxiao|meijia|huihui|kangkang|yunxi|binbin|li-?mu|han\b/i.test(name);
          const prefLang = String(targetLang || 'zh-CN').toLowerCase();
          const prefPrefix = prefLang.split('-')[0];

          const isExplicitFemale = /\b(female|woman|girl)\b|女声|女|tingting|xiaoxiao|meijia|huihui|yaoyao|lili|sinji|yu-shu/i.test(name);
          const knownMalePatterns = [
            { re: /yunxi|云希/i, bonus: 140 },
            { re: /kangkang|康康/i, bonus: 125 },
            { re: /binbin|彬彬/i, bonus: 120 },
            { re: /li-?mu|李牧/i, bonus: 115 },
            { re: /\bhan\b|翰/i, bonus: 110 },
            { re: /\bmale\b|男声|男/i, bonus: 95 }
          ];

          let maleScore = 0;
          if (!isExplicitFemale) {
            for (let i = 0; i < knownMalePatterns.length; i++) {
              if (knownMalePatterns[i].re.test(name)) {
                maleScore = Math.max(maleScore, knownMalePatterns[i].bonus);
              }
            }
          }

          let score = 0;
          if (isZh) {
            score += 300;
            if (lowerLang === 'zh-cn' || lowerLang === 'zh-hans') score += 25;
            else if (lowerLang.indexOf('zh') === 0) score += 15;
            score += maleScore;
            if (!maleScore && !isExplicitFemale) score += 10;
          } else {
            if (lowerLang === prefLang) score += 120;
            else if (prefPrefix && lowerLang.indexOf(prefPrefix) === 0) score += 80;
            score += Math.round(maleScore * 0.4);
          }
          return score;
        }

        listVoices(targetLang) {
          if (!this.supported) return [];
          try {
            const all = window.speechSynthesis.getVoices() || [];
            const localOnly = all.filter(function (v) { return v && v.localService === true; });
            const self = this;
            return localOnly.slice().sort(function (a, b) {
              const diff = self.scoreVoice(b, targetLang) - self.scoreVoice(a, targetLang);
              if (diff !== 0) return diff;
              return String(a.name || '').localeCompare(String(b.name || ''));
            });
          } catch (e) {
            return [];
          }
        }

        pickLocalVoice(voiceName, lang) {
          const voices = this.listVoices(lang);
          if (!voices.length) return null;
          return voices[0];
        }

        resolveUtteranceLang(voice, preferredLang) {
          if (voice && voice.lang) {
            const vLang = String(voice.lang);
            if (/^zh/i.test(vLang)) return vLang;
          }
          return preferredLang || 'zh-CN';
        }

        splitSentences(text) {
          const clean = String(text || '').replace(/\s+/g, ' ').trim();
          if (!clean) return [];
          const parts = clean.match(/[^。！？!?；;\n]+[。！？!?；;\n]?/g) || [clean];
          return parts.map(function (s) { return s.trim(); }).filter(Boolean);
        }

        cancel() {
          if (this.supported) {
            try { window.speechSynthesis.cancel(); } catch (e) { /* 忽略 */ }
          }
        }

        speakSentence(text, opts) {
          const self = this;
          return new Promise(function (resolve) {
            if (!self.supported || !text) return resolve();
            let settled = false;
            let guardTimer = null;
            function finish() {
              if (settled) return;
              settled = true;
              if (guardTimer) clearTimeout(guardTimer);
              resolve();
            }
            try {
              const rate = Math.min(1.5, Math.max(0.6, Number(opts && opts.rate) || 1.0));
              const pitch = Math.min(1.4, Math.max(0.75, Number(opts && opts.pitch) || self.defaultPitch));
              const utter = new SpeechSynthesisUtterance(text);
              const hit = self.pickLocalVoice(opts && opts.voiceName, opts && opts.lang);
              utter.lang = self.resolveUtteranceLang(hit, opts && opts.lang);
              utter.rate = rate;
              utter.pitch = pitch;
              if (hit) utter.voice = hit;
              utter.onend = finish;
              utter.onerror = finish;
              // 兜底防止 Chrome 偶发丢失 utter.onend 导致永久卡在 speaking 状态
              const maxWaitMs = Math.max(5000, Math.round((text.length * 420) / rate) + 2500);
              guardTimer = setTimeout(function () {
                Logger.warn('tts', '播报结束回调超时，自动释放播报状态', { chars: text.length });
                finish();
              }, maxWaitMs);
              window.speechSynthesis.speak(utter);
            } catch (e) {
              finish();
            }
          });
        }
      }
