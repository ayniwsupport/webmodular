'use strict';

/* ============================================================================
       * 9.7 免费实时数据查询服务（天气 Open-Meteo / 汇率 Frankfurter / 币市 CoinGecko）
       * ============================================================================ */
      const BUILTIN_QUERY_SERVICES = (window.AYN_SERVICES_CONFIG && Array.isArray(window.AYN_SERVICES_CONFIG.services))
        ? window.AYN_SERVICES_CONFIG.services
        : [
            { id: 'web_search', nameKey: 'srvWebSearchName', descKey: 'srvWebSearchDesc', kind: 'web_search', enabled: true },
            { id: 'weather', nameKey: 'srvWeatherName', descKey: 'srvWeatherDesc', kind: 'weather', enabled: true },
            { id: 'fx', nameKey: 'srvFxName', descKey: 'srvFxDesc', kind: 'fx', enabled: true },
            { id: 'crypto', nameKey: 'srvCryptoName', descKey: 'srvCryptoDesc', kind: 'crypto', enabled: true },
            { id: 'stock', name: '实时股票行情', description: '查询美股及常见股票最新价格与涨跌幅（支持定时任务自动查询）', kind: 'stock', enabled: true }
          ];

      const ServiceRegistry = {
        cache: null,

        getAll: function () {
          if (Array.isArray(this.cache)) return this.cache;
          let savedMap = {};
          try {
            const raw = safeGetItem(STORAGE_KEYS.SERVICES);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                parsed.forEach(function (item) {
                  if (item && item.id) {
                    savedMap[String(item.id).toLowerCase()] = item.enabled !== false;
                  }
                });
              }
            }
          } catch (e) { /* ignore */ }
          this.cache = BUILTIN_QUERY_SERVICES.map(function (s) {
            const hasSaved = Object.prototype.hasOwnProperty.call(savedMap, s.id);
            return Object.assign({}, s, { enabled: hasSaved ? savedMap[s.id] : true });
          });
          return this.cache;
        },

        save: function (list) {
          const map = {};
          (Array.isArray(list) ? list : []).forEach(function (item) {
            if (item && item.id) {
              map[String(item.id).toLowerCase()] = item.enabled !== false;
            }
          });
          const clean = BUILTIN_QUERY_SERVICES.map(function (s) {
            const hasSaved = Object.prototype.hasOwnProperty.call(map, s.id);
            return Object.assign({}, s, { enabled: hasSaved ? map[s.id] : (s.enabled !== false) });
          });
          this.cache = clean;
          safeSetItem(STORAGE_KEYS.SERVICES, JSON.stringify(clean.map(function (x) {
            return { id: x.id, enabled: x.enabled !== false };
          })));
          return clean;
        },

        getEnabled: function () {
          return this.getAll().filter(function (s) { return s.enabled !== false; });
        },

        getById: function (id) {
          const needle = String(id || '').trim().toLowerCase();
          if (!needle) return null;
          return this.getAll().find(function (s) {
            return s.id.toLowerCase() === needle;
          }) || null;
        },

        toggle: function (id, enabled) {
          const list = this.getAll().slice();
          const hit = list.find(function (s) { return s.id === id; });
          if (hit) {
            hit.enabled = !!enabled;
            this.save(list);
          }
          return hit || null;
        },

        getPromptSpec: function () {
          const enabledIds = this.getEnabled().map(function (s) { return s.id; });
          if (!enabledIds.length) return '';
          const lines = [];
          if (enabledIds.indexOf('weather') >= 0) {
            lines.push('  * Weather: [[QUERY:{"service":"weather","city":"city name","days":1}]]');
          }
          if (enabledIds.indexOf('fx') >= 0) {
            lines.push('  * FX / Currency: [[QUERY:{"service":"fx","from":"USD","to":"CNY","amount":1}]]');
          }
          if (enabledIds.indexOf('crypto') >= 0) {
            lines.push('  * Crypto: [[QUERY:{"service":"crypto","coin":"bitcoin","vs":"usd"}]]');
          }
          if (enabledIds.indexOf('stock') >= 0) {
            lines.push('  * Stock: [[QUERY:{"service":"stock","symbols":["AAPL","NVDA"]}]]');
          }
          if (!lines.length) return '';
          return [
            'Live Real-Time Query & Broadcast (Weather / FX / Crypto / Stock — immediate spoken broadcast, NOT background task queue):',
            '- Whenever the user asks about current/today weather, currency exchange rates, cryptocurrency prices, or live stock quotes (matching an enabled service below), do NOT send it to [[TASK:...]]; instead append ONE exact hidden marker at the very end so Ayn can fetch live data and broadcast immediately:',
            lines.join('\n'),
            '- Do NOT output [[QUERY:...]] for casual chat or general non-live questions.'
          ].join('\n');
        },

        getAgentToolSpec: function () {
          const enabledIds = this.getEnabled().map(function (s) { return s.id; });
          const specs = [];
          if (enabledIds.indexOf('web_search') >= 0) {
            specs.push('- web_search: {"query":"search keywords","limit":6} — free live web search (DuckDuckGo / Bing RSS fallback) returning top titles, URLs, and snippets.');
          }
          if (enabledIds.indexOf('weather') >= 0) {
            specs.push('- get_weather: {"city":"city name","days":1} — live weather via Open-Meteo.');
          }
          if (enabledIds.indexOf('fx') >= 0) {
            specs.push('- get_fx: {"from":"USD","to":"CNY","amount":1} — live exchange rate via Frankfurter.');
          }
          if (enabledIds.indexOf('crypto') >= 0) {
            specs.push('- get_crypto: {"coin":"bitcoin","vs":"usd"} — live crypto price via CoinGecko.');
          }
          if (enabledIds.indexOf('stock') >= 0) {
            specs.push('- get_stock: {"symbols":["AAPL","NVDA"]} — live stock price quote.');
          }
          return specs.join('\n');
        }
      };

      const RealtimeDataService = {
        TTL: {
          weather: 8 * 60 * 1000,   // 8 分钟
          fx: 20 * 60 * 1000,        // 20 分钟
          crypto: 45 * 1000,       // 45 秒（防 CoinGecko 公共接口 429）
          stock: 60 * 1000,        // 60 秒股票行情缓存
          web_search: 5 * 60 * 1000 // 5 分钟免费联网搜索缓存
        },
        cache: new Map(),
        inflight: new Map(),

        CURRENCY_ALIAS: {
          '人民币': 'CNY', 'rmb': 'CNY', '元': 'CNY', '块': 'CNY', 'yuan': 'CNY', 'cny': 'CNY',
          '美元': 'USD', '美金': 'USD', '刀': 'USD', 'usd': 'USD', 'dollar': 'USD',
          '欧元': 'EUR', 'eur': 'EUR', 'euro': 'EUR',
          '日元': 'JPY', '日圆': 'JPY', 'jpy': 'JPY', 'yen': 'JPY',
          '港币': 'HKD', '港元': 'HKD', 'hkd': 'HKD',
          '韩元': 'KRW', '韩圜': 'KRW', 'krw': 'KRW',
          '英镑': 'GBP', 'gbp': 'GBP',
          '澳元': 'AUD', 'aud': 'AUD',
          '加元': 'CAD', 'cad': 'CAD',
          '瑞郎': 'CHF', '法郎': 'CHF', 'chf': 'CHF',
          '新台币': 'TWD', '台币': 'TWD', 'twd': 'TWD',
          '新加坡元': 'SGD', '新元': 'SGD', 'sgd': 'SGD'
        },

        COIN_ALIAS: {
          'btc': 'bitcoin', '比特币': 'bitcoin', '大饼': 'bitcoin', 'bitcoin': 'bitcoin',
          'eth': 'ethereum', '以太坊': 'ethereum', '以太': 'ethereum', '姨太': 'ethereum', 'ethereum': 'ethereum',
          'sol': 'solana', '索拉纳': 'solana', 'solana': 'solana',
          'bnb': 'binancecoin', '币安币': 'binancecoin', 'binancecoin': 'binancecoin',
          'xrp': 'ripple', '瑞波': 'ripple', '瑞波币': 'ripple', 'ripple': 'ripple',
          'doge': 'dogecoin', '狗币': 'dogecoin', '狗狗币': 'dogecoin', 'dogecoin': 'dogecoin',
          'ada': 'cardano', '艾达': 'cardano', 'cardano': 'cardano',
          'trx': 'tron', '波场': 'tron', 'tron': 'tron',
          'link': 'chainlink', '链环': 'chainlink', 'chainlink': 'chainlink',
          'avax': 'avalanche-2', '雪崩': 'avalanche-2',
          'dot': 'polkadot', '波卡': 'polkadot',
          'ltc': 'litecoin', '莱特': 'litecoin', '莱特币': 'litecoin',
          'ton': 'the-open-network', 'toncoin': 'the-open-network',
          'sui': 'sui', 'usdt': 'tether', '泰达币': 'tether', 'usdc': 'usd-coin'
        },

        normalizeCurrency: function (raw, fallback) {
          const s = String(raw || '').trim();
          if (!s) return fallback;
          const lower = s.toLowerCase();
          if (this.CURRENCY_ALIAS[lower]) return this.CURRENCY_ALIAS[lower];
          if (this.CURRENCY_ALIAS[s]) return this.CURRENCY_ALIAS[s];
          const codeMatch = s.toUpperCase().match(/[A-Z]{3}/);
          if (codeMatch) return codeMatch[0];
          return fallback;
        },

        normalizeCoinId: function (raw) {
          const s = String(raw || '').trim().toLowerCase();
          if (!s) return 'bitcoin';
          if (this.COIN_ALIAS[s]) return this.COIN_ALIAS[s];
          const cleaned = s.replace(/[^a-z0-9-]/g, '');
          return this.COIN_ALIAS[cleaned] || cleaned || 'bitcoin';
        },

        weatherCodeDesc: function (code) {
          const c = Number(code);
          const wx = (t('rt') && t('rt').wx) || I18N['zh-CN'].rt.wx;
          if (c === 0) return wx.clear;
          if (c === 1) return wx.mainlyClear;
          if (c === 2) return wx.partlyCloudy;
          if (c === 3) return wx.overcast;
          if (c === 45 || c === 48) return wx.fog;
          if (c >= 51 && c <= 57) return wx.drizzle;
          if (c >= 61 && c <= 67) return wx.rain;
          if (c >= 71 && c <= 77) return wx.snow;
          if (c >= 80 && c <= 82) return wx.showers;
          if (c >= 85 && c <= 86) return wx.snowShowers;
          if (c >= 95) return wx.thunder;
          return wx.unknown;
        },

        fetchJsonWithTimeout: async function (url, timeoutMs) {
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          let timer = null;
          let timedOut = false;
          if (controller) {
            timer = setTimeout(function () {
              timedOut = true;
              controller.abort();
            }, timeoutMs || 9000);
          }
          try {
            const res = await fetch(url, controller ? { signal: controller.signal } : {});
            if (!res.ok) {
              const err = new Error('HTTP ' + res.status);
              err.status = res.status;
              throw err;
            }
            return await res.json();
          } catch (e) {
            if (timedOut || (e && e.name === 'AbortError')) {
              const tErr = new Error('REQUEST_TIMEOUT');
              tErr.code = 'TIMEOUT';
              throw tErr;
            }
            throw e;
          } finally {
            if (timer) clearTimeout(timer);
          }
        },

        // 重试：仅对超时 / 网络错误 / 5xx 重试一次（429 与 4xx 不重试）
        fetchJsonRetry: async function (url, timeouts) {
          let lastErr = null;
          for (let i = 0; i < timeouts.length; i++) {
            try {
              return await this.fetchJsonWithTimeout(url, timeouts[i]);
            } catch (e) {
              lastErr = e;
              const retryable = (e && e.code === 'TIMEOUT') || !(e && e.status) || (e && e.status >= 500);
              if (!retryable || i === timeouts.length - 1) throw e;
              Logger.warn('data', '实时接口请求失败，准备重试', { url: url.split('?')[0], attempt: i + 1, error: e && e.message ? e.message : String(e) });
              await new Promise(function (r) { setTimeout(r, 350); });
            }
          }
          throw lastErr;
        },

        DEADLINE: { weather: 12000, fx: 9000, crypto: 9000, stock: 10000, web_search: 15000 },
        STALE_MAX: { weather: 3 * 3600 * 1000, fx: 48 * 3600 * 1000, crypto: 10 * 60 * 1000, stock: 30 * 60 * 1000 },
        PERSIST_KEY: 'ayn_rt_cache_v1',
        GEO_KEY: 'ayn_geo_cache_v1',
        geoCache: {},

        loadPersisted: function () {
          try {
            const o = JSON.parse(localStorage.getItem(this.PERSIST_KEY) || '{}');
            Object.keys(o).forEach(function (k) { RealtimeDataService.cache.set(k, o[k]); });
          } catch (e) { /* 忽略 */ }
          try { this.geoCache = JSON.parse(localStorage.getItem(this.GEO_KEY) || '{}') || {}; } catch (e) { this.geoCache = {}; }
        },
        savePersisted: function () {
          try {
            const entries = [];
            this.cache.forEach(function (v, k) { if (k.indexOf('weather:') === 0 || k.indexOf('fx:') === 0) entries.push([k, v]); });
            entries.sort(function (a, b) { return b[1].fetchedAt - a[1].fetchedAt; });
            const o = {};
            entries.slice(0, 30).forEach(function (e) { o[e[0]] = e[1]; });
            localStorage.setItem(this.PERSIST_KEY, JSON.stringify(o));
          } catch (e) { /* 忽略 */ }
        },

        getCachedOrFetch: async function (cacheKey, ttlMs, fetcher) {
          const now = Date.now();
          const kind = cacheKey.split(':')[0];
          const hit = this.cache.get(cacheKey);
          if (hit && (now - hit.fetchedAt) <= ttlMs) {
            Logger.debug('data', '命中实时查询短时缓存', { key: cacheKey, ageSec: Math.round((now - hit.fetchedAt) / 1000) });
            return { value: hit.value, fromCache: true, stale: false, ageSec: Math.round((now - hit.fetchedAt) / 1000) };
          }
          if (this.inflight.has(cacheKey)) {
            Logger.debug('data', '合并同键并发请求', { key: cacheKey });
            return await this.inflight.get(cacheKey);
          }

          const self = this;
          const staleMax = this.STALE_MAX[kind] || 0;
          // 有可用的旧数据时只等 5 秒，超时就先用旧数据，避免用户干等
          const hasStale = !!(hit && hit.value && (now - hit.fetchedAt) <= staleMax);
          const deadlineMs = hasStale ? 5000 : (this.DEADLINE[kind] || 10000);
          const p = (async function () {
            try {
              // 整体截止时间：超过后直接走旧数据兜底，不再让用户干等
              const val = await Promise.race([
                fetcher(),
                new Promise(function (_, rej) {
                  setTimeout(function () { const te = new Error('REQUEST_TIMEOUT'); te.code = 'TIMEOUT'; rej(te); }, deadlineMs);
                })
              ]);
              self.cache.set(cacheKey, { value: val, fetchedAt: Date.now() });
              self.savePersisted();
              return { value: val, fromCache: false, stale: false, ageSec: 0 };
            } catch (err) {
              const age = hit ? (Date.now() - hit.fetchedAt) : 0;
              if (hit && hit.value && age <= staleMax) {
                Logger.warn('data', '实时接口请求异常，降级使用缓存旧数据', {
                  key: cacheKey,
                  ageSec: Math.round(age / 1000),
                  error: err && err.message ? err.message : String(err)
                });
                return { value: hit.value, fromCache: true, stale: true, ageSec: Math.round(age / 1000) };
              }
              throw err;
            } finally {
              self.inflight.delete(cacheKey);
            }
          })();

          this.inflight.set(cacheKey, p);
          return await p;
        },

        // 地名解析：本地持久缓存 30 天，命中后天气查询只需 1 次网络请求
        resolvePlace: async function (cityRaw, isZh) {
          const gk = cityRaw.toLowerCase() + '|' + (isZh ? 'zh' : 'en');
          const hit = this.geoCache[gk];
          if (hit && Date.now() - hit.at < 30 * 24 * 3600 * 1000) return hit.place;
          const geoBase = (window.AYN_SERVICES_CONFIG && window.AYN_SERVICES_CONFIG.endpoints && window.AYN_SERVICES_CONFIG.endpoints.weatherGeo) || 'https://geocoding-api.open-meteo.com/v1/search';
          const geoUrl = geoBase + '?name=' +
            encodeURIComponent(cityRaw) + '&count=3&language=' + (isZh ? 'zh' : 'en');
          const geoData = await this.fetchJsonRetry(geoUrl, [3500, 5500]);
          const results = (geoData && Array.isArray(geoData.results)) ? geoData.results : [];
          if (!results.length) {
            const e = new Error('CITY_NOT_FOUND');
            e.code = 'NOT_FOUND';
            throw e;
          }
          const r = results[0];
          const place = { latitude: r.latitude, longitude: r.longitude, name: r.name, country: r.country || '' };
          this.geoCache[gk] = { at: Date.now(), place: place };
          try { localStorage.setItem(this.GEO_KEY, JSON.stringify(this.geoCache)); } catch (e) { /* 忽略 */ }
          return place;
        },

        queryWeather: async function (payload) {
          const cityRaw = String((payload && (payload.city || payload.query || payload.location)) || '').trim();
          if (!cityRaw) {
            const me = new Error('MISSING_CITY');
            me.code = 'MISSING';
            throw me;
          }
          const days = Math.min(7, Math.max(1, Number(payload && payload.days) || 1));
          const key = 'weather:' + cityRaw.toLowerCase() + ':' + days;
          const self = this;

          return await this.getCachedOrFetch(key, this.TTL.weather, async function () {
            const isZh = getLangCode().indexOf('zh') === 0;
            const place = await self.resolvePlace(cityRaw, isZh);
            const wxBase = (window.AYN_SERVICES_CONFIG && window.AYN_SERVICES_CONFIG.endpoints && window.AYN_SERVICES_CONFIG.endpoints.weatherForecast) || 'https://api.open-meteo.com/v1/forecast';
          const wxUrl = wxBase + '?latitude=' + encodeURIComponent(place.latitude) +
              '&longitude=' + encodeURIComponent(place.longitude) +
              '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
              '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=' + days;
            const wxData = await self.fetchJsonRetry(wxUrl, [5000, 7000]);
            const cur = wxData && wxData.current ? wxData.current : {};
            const daily = wxData && wxData.daily ? wxData.daily : {};
            const list = [];
            const n = Array.isArray(daily.time) ? daily.time.length : 0;
            for (let i = 0; i < n; i++) {
              list.push({
                date: daily.time[i],
                condition: self.weatherCodeDesc(daily.weather_code ? daily.weather_code[i] : undefined),
                max: daily.temperature_2m_max ? daily.temperature_2m_max[i] : undefined,
                min: daily.temperature_2m_min ? daily.temperature_2m_min[i] : undefined,
                pop: daily.precipitation_probability_max ? daily.precipitation_probability_max[i] : undefined
              });
            }
            return {
              placeName: place.name + (place.country ? ('，' + place.country) : ''),
              temp: cur.temperature_2m,
              feelsLike: cur.apparent_temperature,
              humidity: cur.relative_humidity_2m,
              wind: cur.wind_speed_10m,
              condition: self.weatherCodeDesc(cur.weather_code),
              maxTemp: list.length ? list[0].max : undefined,
              minTemp: list.length ? list[0].min : undefined,
              pop: list.length ? list[0].pop : undefined,
              list: list,
              days: days
            };
          });
        },

        queryFx: async function (payload) {
          const from = this.normalizeCurrency(payload && (payload.from || payload.base), 'USD');
          const to = this.normalizeCurrency(payload && (payload.to || payload.quote || payload.target), 'CNY');
          const rawAmt = Number(payload && payload.amount);
          const amount = (isFinite(rawAmt) && rawAmt > 0) ? rawAmt : 1;
          if (from === to) {
            return {
              value: { from: from, to: to, amount: amount, converted: amount, rate: 1, date: '' },
              fromCache: false,
              stale: false
            };
          }
          const key = 'fx:' + from + '->' + to + ':' + amount;
          const self = this;

          return await this.getCachedOrFetch(key, this.TTL.fx, async function () {
            const fxBase = (window.AYN_SERVICES_CONFIG && window.AYN_SERVICES_CONFIG.endpoints && window.AYN_SERVICES_CONFIG.endpoints.fxLatest) || 'https://api.frankfurter.dev/v1/latest';
          const url = fxBase + '?amount=' + encodeURIComponent(amount) +
              '&from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to);
            const data = await self.fetchJsonRetry(url, [4500, 6500]);
            const converted = data && data.rates ? data.rates[to] : undefined;
            if (typeof converted !== 'number' || !isFinite(converted)) {
              const e = new Error('FX_NOT_FOUND');
              e.code = 'NOT_FOUND';
              throw e;
            }
            const unitRate = amount > 0 ? (converted / amount) : converted;
            return {
              from: from,
              to: to,
              amount: amount,
              converted: converted,
              rate: unitRate,
              date: data.date || ''
            };
          });
        },

        queryCrypto: async function (payload) {
          const coinRaw = (payload && (payload.coin || payload.id || payload.symbol || payload.query)) || 'bitcoin';
          const coinId = this.normalizeCoinId(coinRaw);
          const vsRaw = (payload && (payload.vs || payload.currency || payload.to)) || 'usd';
          const vs = this.normalizeCurrency(vsRaw, 'USD').toLowerCase();
          const key = 'crypto:' + coinId + ':' + vs;
          const self = this;

          return await this.getCachedOrFetch(key, this.TTL.crypto, async function () {
            const cryptoBase = (window.AYN_SERVICES_CONFIG && window.AYN_SERVICES_CONFIG.endpoints && window.AYN_SERVICES_CONFIG.endpoints.cryptoPrice) || 'https://api.coingecko.com/api/v3/simple/price';
          const url = cryptoBase + '?ids=' + encodeURIComponent(coinId) +
              '&vs_currencies=' + encodeURIComponent(vs) + '&include_24hr_change=true';
            const data = await self.fetchJsonWithTimeout(url, 9000);
            const entry = data && data[coinId] ? data[coinId] : null;
            if (!entry || typeof entry[vs] !== 'number') {
              const e = new Error('COIN_NOT_FOUND');
              e.code = 'NOT_FOUND';
              throw e;
            }
            return {
              coinId: coinId,
              label: String(payload && (payload.name || payload.symbol || coinId) || coinId),
              vs: vs.toUpperCase(),
              price: entry[vs],
              change24h: typeof entry[vs + '_24h_change'] === 'number' ? entry[vs + '_24h_change'] : null
            };
          });
        },

        queryStock: async function (payload) {
          const rawList = Array.isArray(payload && payload.symbols)
            ? payload.symbols
            : String((payload && (payload.symbol || payload.ticker || payload.query)) || 'AAPL').split(/[\s,，、]+/).filter(Boolean);
          const symbols = rawList.map(function (s) { return String(s || '').trim().toUpperCase(); }).filter(Boolean).slice(0, 5);
          if (!symbols.length) symbols.push('AAPL');
          const key = 'stock:' + symbols.join(',');
          const self = this;

          return await this.getCachedOrFetch(key, this.TTL.stock, async function () {
            const quotes = [];
            for (let i = 0; i < symbols.length; i++) {
              const sym = symbols[i];
              let got = null;
              // 1) Stooq public CSV endpoint (CORS-friendly / lightweight) via WebFetcher fallback if needed
              const stooqSym = sym.indexOf('.') >= 0 ? sym.toLowerCase() : (sym.toLowerCase() + '.us');
              const stooqUrl = 'https://stooq.com/q/l/?s=' + encodeURIComponent(stooqSym) + '&f=sd2t2ohlcv&h&e=csv';
              try {
                const text = (typeof WebFetcher !== 'undefined' && WebFetcher.fetchReadableUrl)
                  ? ((await WebFetcher.fetchReadableUrl(stooqUrl, { timeoutMs: 8000 })).text || '')
                  : await (await fetch(stooqUrl)).text();
                const lines = String(text || '').trim().split(/\r?\n/).filter(Boolean);
                const dataLine = lines.find(function (l) { return l.toUpperCase().indexOf(stooqSym.toUpperCase() + ',') === 0; }) || lines[1];
                if (dataLine) {
                  const cols = dataLine.split(',');
                  const openP = parseFloat(cols[3]);
                  const closeP = parseFloat(cols[6]);
                  if (isFinite(closeP) && closeP > 0) {
                    const chgPct = (isFinite(openP) && openP > 0) ? ((closeP - openP) / openP * 100) : null;
                    got = { symbol: sym, price: closeP, changePct: chgPct, currency: sym.endsWith('.HK') ? 'HKD' : (sym.endsWith('.SS') || sym.endsWith('.SZ') ? 'CNY' : 'USD'), time: (cols[1] || '') + ' ' + (cols[2] || '') };
                  }
                }
              } catch (_) {}
              if (got) quotes.push(got);
            }
            if (!quotes.length) {
              const e = new Error('STOCK_NOT_FOUND');
              e.code = 'NOT_FOUND';
              throw e;
            }
            return { quotes: quotes };
          });
        },

        queryWebSearch: async function (payload) {
          const rawQ = String((payload && (payload.query || payload.q || payload.keyword)) || '').trim();
          if (!rawQ) {
            const me = new Error('MISSING_QUERY');
            me.code = 'MISSING_QUERY';
            throw me;
          }
          const limit = Math.min(8, Math.max(1, Number(payload && payload.limit) || 6));
          const key = 'web_search:' + rawQ.toLowerCase() + ':' + limit;
          const self = this;

          return await this.getCachedOrFetch(key, this.TTL.web_search, async function () {
            const endpoint = (window.AYN_SERVICES_CONFIG && window.AYN_SERVICES_CONFIG.endpoints && window.AYN_SERVICES_CONFIG.endpoints.webSearch)
              ? window.AYN_SERVICES_CONFIG.endpoints.webSearch
              : '/api/search';
            const isHttpOrigin = (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol));
            const isAbsolute = /^https?:\/\//i.test(endpoint);

            // 1) 主通道：配置的标准搜索端点（线上 Cloudflare Pages Function /api/search 或后期自建搜索服务）
            if (isAbsolute || isHttpOrigin) {
              try {
                const sep = endpoint.indexOf('?') >= 0 ? '&' : '?';
                const reqUrl = endpoint + sep + 'q=' + encodeURIComponent(rawQ) + '&limit=' + limit;
                const data = await self.fetchJsonWithTimeout(reqUrl, 14000);
                if (data && data.ok && Array.isArray(data.results) && data.results.length) {
                  return {
                    query: rawQ,
                    provider: String(data.provider || 'edge_search'),
                    results: data.results.slice(0, limit).map(function (it) {
                      return {
                        title: String(it.title || '').trim(),
                        url: String(it.url || '').trim(),
                        snippet: String(it.snippet || '').trim()
                      };
                    }).filter(function (it) { return it.url && it.title; })
                  };
                }
              } catch (_) {
                /* 本地静态调试无 /api/search 时，自动走下方公开文本兜底 */
              }
            }

            // 2) 本地静态调试兜底：通过 WebFetcher 抓取 Bing RSS 或 DuckDuckGo HTML 精简页
            if (typeof WebFetcher !== 'undefined' && WebFetcher.fetchReadableUrl) {
              const fallbackUrls = [
                'https://www.bing.com/search?q=' + encodeURIComponent(rawQ) + '&format=rss&count=' + limit,
                'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(rawQ)
              ];
              for (let fi = 0; fi < fallbackUrls.length; fi++) {
                try {
                  const fetched = await WebFetcher.fetchReadableUrl(fallbackUrls[fi], { timeoutMs: 9000 });
                  if (!fetched || !fetched.ok || !fetched.text) continue;
                  const txt = String(fetched.text);
                  const items = [];
                  const seen = new Set();

                  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
                  let m;
                  while ((m = itemRe.exec(txt)) !== null && items.length < limit) {
                    const blk = m[1];
                    const tM = blk.match(/<title>([\s\S]*?)<\/title>/i);
                    const lM = blk.match(/<link>([\s\S]*?)<\/link>/i);
                    const dM = blk.match(/<description>([\s\S]*?)<\/description>/i);
                    const u = String(lM ? lM[1] : '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
                    const ti = String(tM ? tM[1] : '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                    const sn = String(dM ? dM[1] : '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
                    if (/^https?:\/\//i.test(u) && ti && !seen.has(u)) {
                      seen.add(u);
                      items.push({ title: ti, url: u, snippet: sn });
                    }
                  }

                  if (!items.length) {
                    const mdLinkRe = /\[([^\]]{4,140})\]\((https?:\/\/[^)\s]+)\)/g;
                    while ((m = mdLinkRe.exec(txt)) !== null && items.length < limit) {
                      const ti = String(m[1] || '').replace(/\s+/g, ' ').trim();
                      const u = String(m[2] || '').trim();
                      if (!seen.has(u) && !/duckduckgo\.com|bing\.com\/(?:ck|images|videos|maps|shop)/i.test(u)) {
                        seen.add(u);
                        items.push({ title: ti, url: u, snippet: '' });
                      }
                    }
                  }

                  if (items.length) {
                    return { query: rawQ, provider: fi === 0 ? 'bing_rss_fallback' : 'ddg_fallback', results: items };
                  }
                } catch (_) {}
              }
            }

            const err = new Error('WEB_SEARCH_EMPTY');
            err.code = 'WEB_SEARCH_EMPTY';
            throw err;
          });
        },

        formatSpokenError: function (serviceType, err) {
          const rt = t('rt') || I18N['zh-CN'].rt;
          const status = err && err.status;
          const code = err && err.code;
          if (code === 'MISSING') return rt.errMissingCity;
          if (status === 429) return rt.errRateLimit;
          if (code === 'NOT_FOUND' || status === 404) {
            if (serviceType === 'weather') return rt.errWeatherNotFound;
            if (serviceType === 'fx') return rt.errFxNotFound;
            return rt.errCoinNotFound;
          }
          if (code === 'TIMEOUT' || /fetch|network/i.test(String(err && err.message || ''))) {
            return rt.errNetwork;
          }
          return rt.errGeneric;
        },

        formatResultForModel: function (serviceType, resObj) {
          const v = resObj.value || {};
          const staleNote = resObj.stale ? (' [stale cached data, about ' + Math.max(1, Math.round((resObj.ageSec || 0) / 60)) + ' min old]') : '';
          if (serviceType === 'weather') {
            const popPart = (v.pop !== undefined && v.pop !== null) ? (', rain chance today ' + v.pop + '%') : '';
            const rangePart = (v.minTemp !== undefined && v.maxTemp !== undefined)
              ? (', today range ' + v.minTemp + ' to ' + v.maxTemp + 'C')
              : '';
            const listPart = (Array.isArray(v.list) && v.list.length > 1)
              ? (' Forecast: ' + v.list.map(function (d) { return d.date + ' ' + d.condition + ' ' + d.min + '-' + d.max + 'C' + (d.pop !== undefined && d.pop !== null ? (' rain ' + d.pop + '%') : ''); }).join('; ') + '.')
              : '';
            return '[LIVE WEATHER' + staleNote + '] Place: ' + v.placeName +
              ', condition: ' + v.condition +
              ', temp: ' + v.temp + 'C' +
              (v.feelsLike !== undefined ? (', feels like ' + v.feelsLike + 'C') : '') +
              (v.humidity !== undefined ? (', humidity ' + v.humidity + '%') : '') +
              rangePart + popPart + '.' + listPart;
          }
          if (serviceType === 'fx') {
            return '[LIVE FX' + staleNote + '] ' + v.amount + ' ' + v.from + ' = ' +
              Number(v.converted).toFixed(4) + ' ' + v.to +
              ' (rate 1 ' + v.from + ' = ' + Number(v.rate).toFixed(4) + ' ' + v.to +
              (v.date ? (', date ' + v.date) : '') + ').';
          }
          if (serviceType === 'web_search') {
            const list = Array.isArray(v.results) ? v.results : [];
            if (!list.length) return 'Web search for "' + (v.query || '') + '" returned 0 results.';
            const rows = list.map(function (it, idx) {
              return (idx + 1) + '. ' + it.title + '\n   URL: ' + it.url + (it.snippet ? ('\n   Snippet: ' + it.snippet) : '');
            }).join('\n');
            return 'Live Web Search Results for "' + (v.query || '') + '" (via ' + (v.provider || 'search') + ')' + staleNote + ':\n' + rows;
          }
          if (serviceType === 'stock') {
            const qs = Array.isArray(v.quotes) ? v.quotes : [];
            return '[LIVE STOCK' + staleNote + '] ' + qs.map(function (q) {
              const chg = (q.changePct !== null && q.changePct !== undefined)
                ? (' (' + (q.changePct >= 0 ? '+' : '') + q.changePct.toFixed(2) + '%)')
                : '';
              return q.symbol + ': ' + q.price.toFixed(2) + ' ' + q.currency + chg;
            }).join(' | ');
          }
          const chgStr = (v.change24h !== null && v.change24h !== undefined)
            ? (', 24h change ' + (v.change24h >= 0 ? '+' : '') + v.change24h.toFixed(2) + '%')
            : '';
          return '[LIVE CRYPTO' + staleNote + '] ' + v.label + ' (' + v.coinId + ') = ' +
            v.price + ' ' + v.vs + chgStr + '.';
        },

        // 本地口语兜底：模型润色失败或超时时直接播报，不再念出带方括号的英文数据行
        formatSpoken: function (serviceType, resObj) {
          const rt = t('rt') || I18N['zh-CN'].rt;
          const fmt = function (tpl, map) {
            let s = String(tpl || '');
            Object.keys(map).forEach(function (k) { s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(map[k])); });
            return s;
          };
          const v = resObj.value || {};
          const age = Math.max(1, Math.round((resObj.ageSec || 0) / 60));
          const stale = resObj.stale ? fmt(rt.stalePrefix, { m: age }) : '';
          if (serviceType === 'weather') {
            const place = String(v.placeName || '').split('，')[0];
            const rain = (v.pop !== undefined && v.pop !== null) ? fmt(rt.rainChance, { pop: v.pop }) : '';
            return fmt(rt.weatherSpoken, { stale: stale, place: place, cond: v.condition, temp: v.temp, feels: v.feelsLike, rain: rain });
          }
          if (serviceType === 'fx') {
            return fmt(rt.fxSpoken, { stale: stale, amount: v.amount, from: v.from, converted: Number(v.converted).toFixed(2), to: v.to });
          }
          if (serviceType === 'web_search') {
            const list = Array.isArray(v.results) ? v.results : [];
            if (!list.length) return '';
            return list.slice(0, 3).map(function (it) { return it.title; }).join('；');
          }
          if (serviceType === 'stock') {
            const qs = Array.isArray(v.quotes) ? v.quotes : [];
            return stale + qs.map(function (q) {
              const chg = (q.changePct !== null && q.changePct !== undefined)
                ? ((q.changePct >= 0 ? ' 上涨 ' : ' 下跌 ') + Math.abs(q.changePct).toFixed(2) + '%')
                : '';
              return q.symbol + ' 最新价 ' + q.price.toFixed(2) + ' ' + q.currency + chg;
            }).join('；');
          }
          const chg = (v.change24h !== null && v.change24h !== undefined)
            ? fmt(rt.cryptoChg, { dir: v.change24h >= 0 ? rt.cryptoUp : rt.cryptoDown, pct: Math.abs(v.change24h).toFixed(2) })
            : '';
          return fmt(rt.cryptoSpoken, { stale: stale, label: v.label, price: v.price, vs: v.vs, chg: chg });
        },

        executeQuery: async function (querySpec) {
          const kind = String((querySpec && querySpec.service) || '').toLowerCase();
          if (typeof ServiceRegistry !== 'undefined') {
            const srvCfg = ServiceRegistry.getById(kind);
            if (srvCfg && srvCfg.enabled === false) {
              return { ok: false, spokenFallback: (t('rt') && t('rt').errGeneric) || '该查询服务已停用' };
            }
          }
          const started = Date.now();
          Logger.info('data', '执行实时数据查询', { service: kind, spec: querySpec });
          try {
            let resObj;
            if (kind === 'weather') resObj = await this.queryWeather(querySpec);
            else if (kind === 'fx') resObj = await this.queryFx(querySpec);
            else if (kind === 'crypto') resObj = await this.queryCrypto(querySpec);
            else if (kind === 'stock') resObj = await this.queryStock(querySpec);
            else if (kind === 'web_search') resObj = await this.queryWebSearch(querySpec);
            else return { ok: false, spokenFallback: '' };

            const rtMs = Date.now() - started;
            console.log('[Ayn:NET:Realtime] 实时查询成功 | 服务: ' + kind + ' | 耗时: ' + rtMs + 'ms | 缓存: ' + (!!resObj.fromCache) + ' | 降级旧数据: ' + (!!resObj.stale));
            Logger.info('data', '实时数据查询成功', {
              service: kind,
              elapsedMs: rtMs,
              fromCache: !!resObj.fromCache,
              stale: !!resObj.stale
            });
            return {
              ok: true,
              contextLine: this.formatResultForModel(kind, resObj),
              spokenText: this.formatSpoken(kind, resObj),
              raw: resObj && resObj.value ? resObj.value : null
            };
          } catch (err) {
            Logger.warn('data', '实时数据查询失败', {
              service: kind,
              elapsedMs: Date.now() - started,
              error: err && err.message ? err.message : String(err)
            });
            return {
              ok: false,
              spokenFallback: this.formatSpokenError(kind, err)
            };
          }
        }
      };

      RealtimeDataService.loadPersisted();
