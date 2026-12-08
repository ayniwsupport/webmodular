'use strict';

/* ============================================================================
       * 9.8 长期用户画像系统（纯聊天自然获取、禁止手动填表、缺项顺势询问、姓名/性别锁定、昵称仅主动改时更新）
       * ============================================================================ */
      const UserProfile = {
        defaultProfile: function () {
          return {
            identity: {
              nickname: '',
              name: '',
              nameLocked: false,
              gender: '',
              genderLocked: false,
              birthday: '',
              age: '',
            },
            preferences: [],
            focusTopics: [],
            routinesAndContext: [],
            factsAndConstraints: [],
            summary: '',
            updatedAt: 0
          };
        },

        load: function () {
          const def = this.defaultProfile();
          try {
            const raw = safeGetItem(STORAGE_KEYS.PROFILE);
            const parsed = raw ? JSON.parse(raw) : null;
            if (!parsed || typeof parsed !== 'object') return def;
            const id = parsed.identity && typeof parsed.identity === 'object' ? parsed.identity : {};
            const nameVal = String(id.name || '').trim();
            const genderVal = String(id.gender || '').trim();
            const nickVal = String(id.nickname || '').trim();
            const bdayVal = String(id.birthday || '').trim();
            const ageVal = id.age !== undefined && id.age !== null ? String(id.age).trim() : '';
            return {
              identity: {
                nickname: nickVal,
                name: nameVal,
                // 一旦有姓名即锁定，不允许更改或再次询问
                nameLocked: !!(id.nameLocked || nameVal),
                gender: genderVal,
                // 一旦有性别即锁定，不允许更改或再次询问
                genderLocked: !!(id.genderLocked || genderVal),
                birthday: bdayVal,
                age: ageVal
              },
              preferences: Array.isArray(parsed.preferences) ? parsed.preferences.slice(0, 20) : [],
              focusTopics: Array.isArray(parsed.focusTopics) ? parsed.focusTopics.slice(0, 20) : [],
              routinesAndContext: Array.isArray(parsed.routinesAndContext) ? parsed.routinesAndContext.slice(0, 20) : [],
              factsAndConstraints: Array.isArray(parsed.factsAndConstraints) ? parsed.factsAndConstraints.slice(0, 20) : [],
              summary: String(parsed.summary || '').trim().slice(0, 420),
              updatedAt: Number(parsed.updatedAt) || 0
            };
          } catch (e) {
            return def;
          }
        },

        save: function (prof) {
          const clean = prof || this.defaultProfile();
          safeSetItem(STORAGE_KEYS.PROFILE, JSON.stringify(clean));
          AppState.profile = clean;
          return clean;
        },

        getMissingIdentityFields: function (prof) {
          const p = prof || AppState.profile || this.defaultProfile();
          const id = p.identity || {};
          const missing = [];
          if (!String(id.nickname || '').trim()) missing.push('nickname');
          if (!String(id.name || '').trim() && !id.nameLocked) missing.push('name');
          if (!String(id.gender || '').trim() && !id.genderLocked) missing.push('gender');
          if (!String(id.birthday || '').trim()) missing.push('birthday');
          if (!String(id.age || '').trim() && !String(id.birthday || '').trim()) missing.push('age');
          return missing;
        },

        // 昵称修改意图已交由主对话模型通过 [[NICKNAME:{...}]] 语义判定，无需本地正则

        mergeList: function (existingArr, incomingTexts, source) {
          const arr = Array.isArray(existingArr) ? existingArr.slice() : [];
          const list = Array.isArray(incomingTexts) ? incomingTexts : [];
          for (let i = 0; i < list.length; i++) {
            const txt = String(list[i] || '').replace(/\s+/g, ' ').trim();
            if (!txt || txt.length > 120) continue;
            const norm = txt.toLowerCase();
            const dupIdx = arr.findIndex(function (item) {
              const ex = String((item && item.text) || '').toLowerCase();
              return ex === norm || (ex.length >= 6 && norm.indexOf(ex) !== -1) || (norm.length >= 6 && ex.indexOf(norm) !== -1);
            });
            if (dupIdx >= 0) {
              arr[dupIdx] = Object.assign({}, arr[dupIdx], {
                text: txt,
                source: source || arr[dupIdx].source || 'auto',
                updatedAt: Date.now()
              });
            } else {
              arr.unshift({
                id: 'pf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                text: txt,
                source: source || 'auto',
                updatedAt: Date.now()
              });
            }
          }
          return arr.slice(0, 16);
        },

        buildSummary: function (p) {
          const parts = [];
          const id = p.identity || {};
          if (id.nickname) parts.push('昵称:' + id.nickname);
          if (id.name) parts.push('姓名:' + id.name + '(已锁)');
          if (id.gender) parts.push('性别:' + id.gender + '(已锁)');
          if (id.birthday) parts.push('生日:' + id.birthday);
          if (id.age) parts.push('年龄:' + id.age);
          ['preferences', 'focusTopics', 'routinesAndContext', 'factsAndConstraints'].forEach(function (k) {
            const items = (p[k] || []).slice(0, 2).map(function (x) { return x.text; });
            if (items.length) parts.push(items.join('；'));
          });
          return parts.join(' | ').slice(0, 380);
        },

        applyExtraction: function (extracted, allowNicknameUpdate) {
          const cur = this.load();
          const id = Object.assign({}, cur.identity);
          const ext = extracted && typeof extracted === 'object' ? extracted : {};
          const extId = ext.identity && typeof ext.identity === 'object' ? ext.identity : ext;

          // 1. 姓名：一旦已有或已锁定，严禁修改，也无需再问
          const incName = String(extId.name || '').trim();
          if (!id.name && !id.nameLocked && incName) {
            id.name = incName.slice(0, 32);
            id.nameLocked = true;
          } else if (id.name) {
            id.nameLocked = true;
          }

          // 2. 性别：一旦已有或已锁定，严禁修改，也无需再问
          const incGender = String(extId.gender || '').trim();
          if (!id.gender && !id.genderLocked && incGender) {
            id.gender = incGender.slice(0, 16);
            id.genderLocked = true;
          } else if (id.gender) {
            id.genderLocked = true;
          }

          // 3. 昵称：若尚未有昵称，聊天中自然得知可存入；若已有昵称，仅在用户主动提出改昵称时才更新
          const incNick = String(extId.nickname || '').trim();
          if (incNick) {
            if (!id.nickname || allowNicknameUpdate || extId.changeNickname === true) {
              id.nickname = incNick.slice(0, 24);
            }
          }

          // 4. 生日与年龄：若有新信息可自然补充/更新
          const incBday = String(extId.birthday || '').trim();
          if (incBday) id.birthday = incBday.slice(0, 24);

          const incAge = extId.age !== undefined && extId.age !== null ? String(extId.age).trim() : '';
          if (incAge) id.age = incAge.slice(0, 16);

          const next = {
            identity: id,
            preferences: this.mergeList(cur.preferences, ext.preferences, 'auto'),
            focusTopics: this.mergeList(cur.focusTopics, ext.focusTopics, 'auto'),
            routinesAndContext: this.mergeList(cur.routinesAndContext, ext.routinesAndContext, 'auto'),
            factsAndConstraints: this.mergeList(cur.factsAndConstraints, ext.factsAndConstraints, 'auto'),
            summary: '',
            updatedAt: Date.now()
          };
          next.summary = String(ext.summary || '').trim().slice(0, 380) || this.buildSummary(next);
          return this.save(next);
        },

        // 供主对话 LLM 与 PersonaManager 注入的精简画像上下文
        getPromptContext: function () {
          const p = AppState.profile || this.load();
          const id = p.identity || {};
          const known = [];
          if (id.nickname) known.push('nickname="' + id.nickname + '" (only change if user explicitly asks to change nickname)');
          if (id.name) known.push('name="' + id.name + '" (LOCKED: already known, never ask again or change)');
          if (id.gender) known.push('gender="' + id.gender + '" (LOCKED: already known, never ask again or change)');
          if (id.birthday) known.push('birthday="' + id.birthday + '" (already known, never ask again unless user brings it up)');
          if (id.age) known.push('age="' + id.age + '" (already known, never ask again unless user brings it up)');

          const missing = this.getMissingIdentityFields(p);
          const extra = [];
          ['preferences', 'focusTopics', 'routinesAndContext', 'factsAndConstraints'].forEach(function (k) {
            const top = (p[k] || []).slice(0, 3).map(function (x) { return x.text; });
            if (top.length) extra.push(k + ': ' + top.join('; '));
          });

          const lines = [];
          if (known.length) lines.push('Known user identity: ' + known.join(', ') + '.');
          if (missing.length) {
            lines.push('Missing user identity fields not yet learned in chat: ' + missing.join(', ') + '.');
            lines.push('Identity inquiry rule: Do NOT ask users to fill forms. When missing fields exist and the conversation moment feels natural (not interrupting urgent work or venting), you may casually and gently ask about ONE missing item at a time in conversation; once obtained, NEVER ask for it again.');
          } else {
            lines.push('All basic identity fields are already known: do NOT ask for name, gender, nickname, birthday, or age again; only update nickname if the user explicitly asks to change their nickname.');
          }
          if (extra.length) lines.push('Long-term profile traits: ' + extra.join(' | ') + '.');
          else if (p.summary) lines.push('Long-term profile summary: ' + p.summary);
          return lines.join('\n');
        },

        extractFromTurns: async function (turns, allowNicknameUpdate) {
          if (!Array.isArray(turns) || !turns.length) return null;
          if (!Store.hasActiveApiKey()) return null;
          const active = Store.getActiveProviderConfig();
          const replyLang = t('llmReplyLang');
          const cur = AppState.profile || this.load();
          const transcript = turns.slice(-20).map(function (tr) {
            return (tr.role === 'user' ? 'User' : 'Ayn') + ': ' + tr.text;
          }).join('\n');

          const system = [
            'You are Ayn\'s long-term user profile extractor.',
            'Extract ONLY facts, preferences, topics, routines, constraints, or identity details explicitly stated or clearly revealed by the user in the conversation.',
            'Current known identity: ' + JSON.stringify(cur.identity || {}) + '.',
            'Rules for identity fields:',
            '- name: only extract if user stated their real name/name; if already known in current known identity, keep existing and do not alter.',
            '- gender: only extract if user stated gender; if already known in current known identity, keep existing and do not alter.',
            '- nickname: extract if user gave a nickname/preferred way to be called; if nickname is already set and allowNicknameUpdate is false, set nickname to "" so it will not be overwritten.',
            '- birthday / age: extract only if explicitly mentioned by user.',
            'Write list items and summary concisely in ' + replyLang + '. Never guess sensitive attributes.',
            'Output ONLY valid JSON: {"identity":{"nickname":"","name":"","gender":"","birthday":"","age":""},"preferences":[],"focusTopics":[],"routinesAndContext":[],"factsAndConstraints":[],"summary":""}.'
          ].join('\n');

          try {
            const raw = await LLM.call({
              providerId: active.providerId,
              config: active.config,
              tier: 'slow',
              system: system,
              messages: [{ role: 'user', content: 'allowNicknameUpdate=' + (allowNicknameUpdate ? 'true' : 'false') + '\n\nConversation:\n' + transcript }],
              json: true,
              timeoutMs: 15000
            });
            const parsed = LLM.extractJson(raw);
            const updated = this.applyExtraction(parsed, !!allowNicknameUpdate);
            Logger.info('profile', '已从对话更新长期用户画像', {
              hasNick: !!updated.identity.nickname,
              hasName: !!updated.identity.name,
              hasGender: !!updated.identity.gender,
              missingCount: this.getMissingIdentityFields(updated).length
            });
            return updated;
          } catch (e) {
            Logger.warn('profile', '提取长期用户画像失败，已安全跳过', { error: e && e.message ? e.message : String(e) });
            return null;
          }
        }
      };
