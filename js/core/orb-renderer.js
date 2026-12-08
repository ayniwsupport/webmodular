'use strict';

/* ============================================================================
       * 8. 「低调绿耐心倾听光球」Canvas 渲染引擎
       * ============================================================================ */
      function roundRectPath(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h - radius);
        ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        ctx.lineTo(x + radius, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
      }

      class AynOrbRenderer {
        constructor(canvas, getLevelFn) {
          this.canvas = canvas;
          this.ctx = canvas ? canvas.getContext('2d') : null;
          this.getLevel = typeof getLevelFn === 'function' ? getLevelFn : function () { return 0; };
          this.state = 'idle';
          this.muted = false;
          this.burstFlash = 0;
          this.forceWorkMode = false;
          this.wasWork = false;
          this.eurekaFlash = 0;
          this.eurekaSweep = 0;
          this.weights = { idle: 1, listening: 0, thinking: 0, speaking: 0, blended: 0, mute: 0, work: 0, happy: 0 };
          this.thinkAge = 0;
          this.hovering = false;
          this.happyBoost = 0;
          this.jellyPos = 0;
          this.jellyVel = 0;
          this.blinkTimer = 2.6 + Math.random() * 2.4;
          this.blinkDur = 0.16;
          this.blinkElapsed = -1;
          this.doubleBlink = false;
          this.gazeX = 0;
          this.gazeY = 0;
          this.targetGazeX = 0;
          this.targetGazeY = 0;
          this.sparkles = [];
          this.lastT = 0;
          this.rafId = 0;
          this.logicalSize = 220;
          this.resize();
        }

        setHover(on) {
          const next = !!on;
          if (next && !this.hovering) {
            this.jellyVel += 1.35;
          }
          this.hovering = next;
        }

        pet(strength) {
          const s = isFinite(strength) ? strength : 1.3;
          this.jellyVel += s;
          this.happyBoost = Math.max(this.happyBoost, 0.95);
        }

        setGaze(nx, ny) {
          const clamp = function (v) { return Math.max(-1, Math.min(1, Number(v) || 0)); };
          this.targetGazeX = clamp(nx);
          this.targetGazeY = clamp(ny);
        }

        celebrate() {
          this.jellyVel += 1.55;
          this.happyBoost = Math.max(this.happyBoost, 1.35);
          this.burstFlash = Math.max(this.burstFlash, 0.55);
          const count = 6;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
            this.sparkles.push({
              ang: ang,
              dist: 1.06 + Math.random() * 0.12,
              speed: 0.42 + Math.random() * 0.25,
              size: 3.2 + Math.random() * 2.6,
              life: 0,
              maxLife: 0.95 + Math.random() * 0.35,
              warm: i % 2 === 1
            });
          }
        }

        // 打断时不再播放突兀冲击特效，也避免单帧硬截断权重，全部交由平滑插值自然收口
        interrupt() {
          this.state = 'idle';
        }

        resize() {
          if (!this.canvas || !this.ctx) return;
          const rect = this.canvas.getBoundingClientRect();
          const measured = Math.max(rect.width || 0, rect.height || 0);
          const cssSize = measured > 20 ? Math.round(measured) : 220;
          const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
          this.logicalSize = cssSize;
          this.canvas.width = Math.round(cssSize * dpr);
          this.canvas.height = Math.round(cssSize * dpr);
          this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        setState(next) {
          this.state = next;
        }

        setMuted(muted) {
          this.muted = !!muted;
        }

        start() {
          if (this.rafId || !this.ctx) return;
          this.resize();
          const self = this;
          function tick(now) {
            self.render(now * 0.001);
            self.rafId = requestAnimationFrame(tick);
          }
          this.rafId = requestAnimationFrame(tick);
        }

        stop() {
          if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
          }
        }

        render(t) {
          const ctx = this.ctx;
          const size = this.logicalSize;
          if (!ctx || !isFinite(size) || size <= 0) return;

          const dt = Math.min(0.05, Math.max(0, t - this.lastT)) || 0.016;
          this.lastT = t;

          const w = this.weights;
          const cur = this.state;
          const isBlend = cur === 'speaking_thinking';
          // 使用基于 dt 的帧率无关指数平滑，在 60Hz 与 120Hz 屏幕上都保持统一柔和的状态过渡
          const kState = 1 - Math.exp(-dt * 4.2);
          const kBlend = 1 - Math.exp(-dt * 4.6);
          const kMute = 1 - Math.exp(-dt * 5.5);
          w.idle += ((cur === 'idle' ? 1 : 0) - w.idle) * kState;
          w.listening += ((cur === 'listening' ? 1 : 0) - w.listening) * kState;
          w.thinking += ((cur === 'thinking' ? 1 : 0) - w.thinking) * kState;
          w.speaking += (((cur === 'speaking' || isBlend) ? 1 : 0) - w.speaking) * kState;
          w.blended += ((isBlend ? 1 : 0) - w.blended) * kBlend;
          w.mute += ((this.muted ? 1 : 0) - w.mute) * kMute;
          const isWork = !!(this.forceWorkMode || (typeof AppState !== 'undefined' && AppState.workMode));
          if (isWork && !this.wasWork) {
            this.eurekaFlash = 1.0;
            this.eurekaSweep = 0.001;
            this.jellyVel += 0.9;
            for (let si = 0; si < 5; si++) {
              const ang = -Math.PI * 0.85 + (si / 4) * Math.PI * 0.7 + (Math.random() - 0.5) * 0.14;
              this.sparkles.push({
                ang: ang,
                dist: 0.96 + Math.random() * 0.1,
                speed: 0.38 + Math.random() * 0.22,
                size: 2.8 + Math.random() * 2.2,
                life: 0,
                maxLife: 0.78 + Math.random() * 0.28,
                warm: true
              });
            }
          }
          this.wasWork = isWork;
          w.work += ((isWork ? 1 : 0) - w.work) * (1 - Math.exp(-dt * 2.35));
          if (this.eurekaFlash > 0) {
            this.eurekaFlash *= Math.exp(-dt * 2.8);
            if (this.eurekaFlash < 0.003) this.eurekaFlash = 0;
          }
          if (this.eurekaSweep > 0) {
            this.eurekaSweep += dt * 1.35;
            if (this.eurekaSweep >= 1.15) this.eurekaSweep = 0;
          }

          // 摸头/悬停开心微表情权重 & 果冻弹簧物理
          if (this.happyBoost > 0) {
            this.happyBoost = Math.max(0, this.happyBoost - dt);
          }
          const wantHappy = (this.hovering || this.happyBoost > 0.05) && cur !== 'thinking' ? 1 : 0;
          w.happy += (wantHappy - w.happy) * (1 - Math.exp(-dt * 8.5));

          const springAcc = -190 * this.jellyPos - 11.5 * this.jellyVel;
          this.jellyVel += springAcc * dt;
          this.jellyPos += this.jellyVel * dt;
          if (Math.abs(this.jellyPos) > 0.16) this.jellyPos = Math.sign(this.jellyPos) * 0.16;

          // 自然随机眨眼（偶尔俏皮连眨两下）
          let blinkVal = 0;
          if (this.blinkElapsed >= 0) {
            this.blinkElapsed += dt;
            if (this.blinkElapsed >= this.blinkDur) {
              this.blinkElapsed = -1;
              if (this.doubleBlink) {
                this.doubleBlink = false;
                this.blinkTimer = 0.11;
              } else {
                this.blinkTimer = 3.0 + Math.random() * 3.2;
              }
            } else {
              blinkVal = Math.sin((this.blinkElapsed / this.blinkDur) * Math.PI);
            }
          } else {
            this.blinkTimer -= dt;
            if (this.blinkTimer <= 0) {
              this.blinkElapsed = 0;
              this.doubleBlink = Math.random() < 0.22;
            }
          }

          // 眼神轻柔跟随鼠标
          const kGaze = 1 - Math.exp(-dt * 7.0);
          this.gazeX += (this.targetGazeX - this.gazeX) * kGaze;
          this.gazeY += (this.targetGazeY - this.gazeY) * kGaze;

          this.burstFlash *= Math.exp(-dt * 4.5);
          if (this.burstFlash < 0.002) this.burstFlash = 0;
          const flash = this.burstFlash;
          if (cur === 'thinking' || isBlend) {
            this.thinkAge = Math.min(10, this.thinkAge + dt);
          } else {
            this.thinkAge = Math.max(0, this.thinkAge - dt * 3);
          }
          // 仅在等待超过 3 秒后才极缓慢浮现柔和深思流光，避免常规网络延迟出现“加载感”
          const deepThinkRaw = Math.min(1, Math.max(0, (this.thinkAge - 3.0) / 1.4));
          const deepThink = deepThinkRaw * deepThinkRaw * (3 - 2 * deepThinkRaw);
          const ponderW = Math.min(1, w.thinking + w.blended);

          const rawLv = Number(this.getLevel());
          const lv = isFinite(rawLv) ? Math.min(1, Math.max(0, rawLv)) : 0;
          const scale = size / 240;

          const liveAudio =
            w.listening * (0.16 + lv * 0.72) +
            w.speaking * (0.24 + 0.22 * Math.sin(t * 6.4));

          ctx.clearRect(0, 0, size, size);
          ctx.save();
          const floatY = size >= 80 ? Math.sin(t * 1.45) * 2.4 * scale : 0;
          ctx.translate(size / 2, size / 2 + floatY);
          const jx = 1 + this.jellyPos;
          const jy = 1 - this.jellyPos * 0.86;
          if (Math.abs(this.jellyPos) > 0.0005) {
            ctx.scale(jx, jy);
          }
          // 待机时球体保持与激活态一致的亮绿色，仅通过头部弧线的暗/亮切换区分状态
          ctx.globalAlpha = 1;

          const breath = Math.sin(t * 1.65) * 0.024;
          // 思考/回味时不再缩小成加载球，而是呈现极轻的“吸气准备接话”微幅扩张
          const inhale = ponderW * (0.018 + 0.012 * Math.sin(t * 1.35));
          const baseRadius = Math.max(
            20,
            58 * scale * (1 + breath + inhale + liveAudio * 0.13 + flash * 0.075)
          );

          const isLightSkin = (typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-theme') === 'light');
          const shadowCenter = isLightSkin ? 'rgba(11, 42, 31, 0.20)' : ORB_THEME.shadow.center;
          const shadowEdge = isLightSkin ? 'rgba(11, 42, 31, 0)' : ORB_THEME.shadow.edge;
          const glowScale = isLightSkin ? 0.55 : 1;

          const shadowGrad = ctx.createRadialGradient(0, baseRadius * 0.22, baseRadius * 0.4, 0, baseRadius * 0.22, baseRadius * 1.4);
          shadowGrad.addColorStop(0, shadowCenter);
          shadowGrad.addColorStop(1, shadowEdge);
          ctx.fillStyle = shadowGrad;
          ctx.beginPath();
          ctx.arc(0, baseRadius * 0.22, baseRadius * 1.4, 0, Math.PI * 2);
          ctx.fill();

          const backPlate = ctx.createRadialGradient(-baseRadius * 0.2, -baseRadius * 0.22, baseRadius * 0.1, 0, 0, baseRadius * 1.04);
          backPlate.addColorStop(0, ORB_THEME.backPlate.inner);
          backPlate.addColorStop(0.75, ORB_THEME.backPlate.mid);
          backPlate.addColorStop(1, ORB_THEME.backPlate.outer);
          ctx.fillStyle = backPlate;
          ctx.beginPath();
          ctx.arc(0, 0, baseRadius * 1.01, 0, Math.PI * 2);
          ctx.fill();

          const ag = ORB_THEME.ambientGlow;
          const ambientAlpha = Math.min(
            1,
            Math.max(0, (ag.baseAlpha + w.listening * (ag.listenBaseAlpha + lv * ag.listenLevelGain) + flash * ag.flashGain) * glowScale)
          );
          const ambientGlow = ctx.createRadialGradient(0, 0, baseRadius * 0.58, 0, 0, baseRadius * 1.52);
          ambientGlow.addColorStop(0, 'rgba(' + ag.rgb + ', ' + ambientAlpha.toFixed(3) + ')');
          ambientGlow.addColorStop(1, 'rgba(' + ag.rgb + ', 0)');
          ctx.fillStyle = ambientGlow;
          ctx.beginPath();
          ctx.arc(0, 0, baseRadius * 1.52, 0, Math.PI * 2);
          ctx.fill();

          const shimmerAlpha = ponderW * 0.07 + deepThink * ponderW * 0.11;
          if (shimmerAlpha > 0.008) {
            const blendGlow = ctx.createRadialGradient(0, 0, baseRadius * 0.5, 0, 0, baseRadius * 1.48);
            blendGlow.addColorStop(0, 'rgba(56, 189, 248, ' + shimmerAlpha.toFixed(3) + ')');
            blendGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = blendGlow;
            ctx.beginPath();
            ctx.arc(0, 0, baseRadius * 1.48, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.beginPath();
          const segments = 72;
          for (let i = 0; i <= segments; i++) {
            const a = (i / segments) * Math.PI * 2;
            const deform =
              (Math.sin(a * 3 + t * 2.1) * (1.15 + w.listening * (1.7 + lv * 2.1) + w.blended * 0.65) +
                Math.cos(a * 2 - t * 1.5) * (0.75 + (w.thinking + w.blended * 0.55) * 1.45)) * scale;
            const rad = baseRadius + deform;
            const x = Math.cos(a) * rad;
            const y = Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();

          const bodyGrad = ctx.createRadialGradient(-baseRadius * 0.28, -baseRadius * 0.3, baseRadius * 0.1, 0, 0, baseRadius * 1.06);
          bodyGrad.addColorStop(0, ORB_THEME.body.inner);
          bodyGrad.addColorStop(0.55, ORB_THEME.body.mid);
          bodyGrad.addColorStop(1, ORB_THEME.body.outer);
          ctx.fillStyle = bodyGrad;
          ctx.fill();



          const bd = ORB_THEME.body;
          const rimAlpha = Math.min(1, Math.max(0, bd.rimBaseAlpha + w.listening * bd.rimListenGain + flash * bd.rimFlashGain));
          ctx.strokeStyle = 'rgba(' + bd.rimRgb + ', ' + rimAlpha.toFixed(3) + ')';
          ctx.lineWidth = 1.5 * scale;
          ctx.stroke();



          ctx.save();
          ctx.clip();

          const vortexWeight = deepThink * ponderW;
          if (vortexWeight > 0.015) {
            ctx.save();
            ctx.rotate(t * 0.95);
            for (let arm = 0; arm < 3; arm++) {
              ctx.rotate((Math.PI * 2) / 3);
              ctx.beginPath();
              for (let step = 0; step <= 28; step++) {
                const p = step / 28;
                const angle = p * Math.PI * 1.55;
                const rad = baseRadius * (0.12 + p * 0.52);
                const x = Math.cos(angle) * rad;
                const y = Math.sin(angle) * rad;
                if (step === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.strokeStyle = 'rgba(125, 211, 252, ' + (vortexWeight * 0.22).toFixed(3) + ')';
              ctx.lineWidth = 1.65 * (baseRadius / 56);
              ctx.lineCap = 'round';
              ctx.stroke();
            }
            ctx.restore();
          }

          ctx.save();
          const hs = ORB_THEME.headset;
          // 脸部始终保持清晰在场，不再因思考而淡出消失
          const archAlpha = Math.min(
            1,
            Math.max(0.82, hs.archBaseAlpha + w.listening * (hs.archListenBase + lv * hs.archListenLevelGain) + flash * hs.archFlashGain)
          );
          const u = baseRadius / 56;

          /* ---------- 方案四脸部：平滑半圆弧 + 左右两枚柔和椭圆点 ---------- */
          const cadence = Math.sin(t * 7.8);
          const tilt =
            w.listening * (0.14 + lv * 0.06 + Math.sin(t * 2.4) * 0.025) +
            w.thinking * Math.sin(t * 1.75 - 0.5) * 0.085 +
            w.speaking * Math.cos(t * 5.2) * (0.065 * (1 - w.blended * 0.45)) +
            w.blended * (0.11 + Math.sin(t * 2.2) * 0.035);
          const dot =
            lv * 0.12 * w.idle +
            w.listening * (0.22 + lv * 0.78 + Math.sin(t * 5.2) * 0.08 * lv) +
            w.thinking * (0.12 + 0.22 * Math.sin(t * 3.2)) +
            w.speaking * (0.3 + Math.max(0, cadence) * 0.55) +
            flash * 0.5;
          const arcW =
            1 + breath * 2 +
            w.listening * (0.04 + lv * 0.14) +
            w.speaking * cadence * 0.14 +
            flash * 0.2 +
            w.thinking * 0.12 * Math.cos(t * 2.4);
          const arcR = baseRadius * (0.54 + w.listening * 0.03 - ponderW * 0.015);
          const swayX = ponderW * Math.sin(t * 1.35) * baseRadius * 0.025;

          /* 说话波纹（位于双点下方，使用平滑缓入/缓出避免突兀弹出） */
          if (size >= 40) {
            const speakEase = w.speaking * w.speaking * (3 - 2 * w.speaking);
            const waveStrength = Math.max(speakEase, flash * 0.35);
            if (waveStrength > 0.008) {
              const waveY = baseRadius * 0.5;
              const spanW = arcR * (0.42 + 0.28 * speakEase);
              const amp = (speakEase * 0.12 + flash * 0.06) * baseRadius;
              ctx.beginPath();
              for (let x = -spanW; x <= spanW; x += 2) {
                const norm = x / spanW;
                const env = Math.cos(norm * Math.PI * 0.5);
                const y = waveY + Math.sin(norm * 6 + t * 7) * amp * env;
                if (x === -spanW) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.strokeStyle = 'rgba(' + hs.speakingWaveRgb + ', ' + (hs.speakingWaveAlpha * waveStrength).toFixed(3) + ')';
              ctx.lineWidth = 2.0 * u;
              ctx.lineCap = 'round';
              ctx.stroke();
            }
          }

          const gazeGain = 1 - ponderW * 0.65;
          const gOffX = this.gazeX * 3.8 * u * gazeGain;
          const gOffY = this.gazeY * 2.8 * u * gazeGain;
          ctx.translate(swayX + gOffX * 0.45, gOffY * 0.35);
          ctx.rotate(tilt);
          const activeW = Math.max(0, Math.min(1, 1 - w.mute));
          const workW = Math.max(0, Math.min(1, w.work));
          const workEase = workW * workW * (3 - 2 * workW);
          const eureka = Math.max(0, Math.min(1, this.eurekaFlash || 0));
          // 常规翡翠绿 vs 协调暖金黄（#ffe076 活跃 / #786024 静音）
          const normR = 22 + (222 - 22) * activeW;
          const normG = 58 + (255 - 58) * activeW;
          const normB = 44 + (238 - 44) * activeW;
          const goldR = 120 + (255 - 120) * activeW;
          const goldG = 96 + (224 - 96) * activeW;
          const goldB = 36 + (118 - 36) * activeW;
          const archR_c = Math.min(255, Math.round(normR + (goldR - normR) * workEase + eureka * 35));
          const archG_c = Math.min(255, Math.round(normG + (goldG - normG) * workEase + eureka * 32));
          const archB_c = Math.min(255, Math.round(normB + (goldB - normB) * workEase + eureka * 95));
          const finalArchAlpha = Math.min(1, 0.68 + (Math.min(1, archAlpha) - 0.68) * activeW + eureka * 0.25);
          const baseArcLineW = Math.max(1.4, 3.6 * u * arcW * (0.94 + 0.1 * activeW) * (1 + eureka * 0.28));
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, baseRadius * 0.025, arcR, Math.PI * 1.06, Math.PI * 1.94, false);
          ctx.strokeStyle = 'rgba(' + archR_c + ', ' + archG_c + ', ' + archB_c + ', ' + finalArchAlpha.toFixed(3) + ')';
          ctx.lineWidth = baseArcLineW;
          ctx.lineCap = 'round';
          if (baseRadius > 24 && (activeW > 0.02 || eureka > 0.02)) {
            const shR = Math.round(110 + (251 - 110) * workEase);
            const shG = Math.round(255 + (191 - 255) * workEase);
            const shB = Math.round(195 + (36 - 195) * workEase);
            const shAlpha = Math.min(1, (0.85 * activeW) + eureka * 0.65);
            ctx.shadowColor = 'rgba(' + shR + ', ' + shG + ', ' + shB + ', ' + shAlpha.toFixed(3) + ')';
            ctx.shadowBlur = (14 * u * activeW) + (18 * u * eureka);
          }
          ctx.stroke();
          // 灵光一闪：弧形暖金高光扫掠
          if (this.eurekaSweep > 0 && this.eurekaSweep < 1.12) {
            const p = Math.min(1, this.eurekaSweep);
            const startAng = Math.PI * (1.06 + Math.max(0, p - 0.22) * 0.88);
            const endAng = Math.PI * (1.06 + Math.min(1, p + 0.14) * 0.88);
            const sweepAlpha = Math.sin(Math.min(1, p) * Math.PI) * 0.95;
            ctx.beginPath();
            ctx.arc(0, baseRadius * 0.025, arcR, startAng, endAng, false);
            ctx.strokeStyle = 'rgba(255, 250, 210, ' + sweepAlpha.toFixed(3) + ')';
            ctx.lineWidth = baseArcLineW * 1.38;
            ctx.shadowColor = 'rgba(255, 224, 118, ' + sweepAlpha.toFixed(3) + ')';
            ctx.shadowBlur = 22 * u;
            ctx.stroke();
          }
          ctx.restore();

          const rx = Math.max(1.6, baseRadius * 0.075 * (1 + dot * 0.26));
          const ry = Math.max(2.2, baseRadius * 0.105 * (1 + dot * 0.22));
          // 思考/回味时双点极轻微聚拢，呈现专注“吸气回味”的微表情
          const ix = arcR * (0.54 - ponderW * 0.04);
          const iy = arcR * (0.34 - ponderW * 0.015);
          const happyW = Math.max(0, Math.min(1, w.happy));
          const eyeAlphaBase = Math.min(1, 0.8 + 0.18 * activeW);
          const eyeDirs = [-1, 1];

          // 淡桃色腮红（仅在悬停/摸头/完成庆祝时柔和浮现）
          if (happyW > 0.02 && baseRadius > 22) {
            for (let i = 0; i < eyeDirs.length; i++) {
              const d = eyeDirs[i];
              ctx.save();
              ctx.translate(d * (ix * 1.24) + gOffX * 0.55, iy + ry * 1.42 + gOffY * 0.5);
              const blushGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 2.1);
              blushGrad.addColorStop(0, 'rgba(255, 165, 145, ' + (0.42 * happyW).toFixed(3) + ')');
              blushGrad.addColorStop(1, 'rgba(255, 165, 145, 0)');
              ctx.fillStyle = blushGrad;
              ctx.beginPath();
              ctx.ellipse(0, 0, rx * 2.1, rx * 1.25, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          for (let i = 0; i < eyeDirs.length; i++) {
            const d = eyeDirs[i];
            ctx.save();
            ctx.translate(d * ix + gOffX * 0.55, iy + gOffY * 0.55);
            ctx.rotate(d * 0.1);

            // 常规椭圆眼（带自然眨眼压缩）
            const ovalAlpha = eyeAlphaBase * (1 - happyW);
            if (ovalAlpha > 0.02) {
              const curRy = Math.max(0.9, ry * (1 - blinkVal * 0.86));
              const curRx = rx * (1 + blinkVal * 0.18);
              ctx.beginPath();
              ctx.ellipse(0, 0, curRx, curRy, 0, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(209, 250, 229, ' + ovalAlpha.toFixed(3) + ')';
              if (baseRadius > 24) {
                ctx.shadowColor = 'rgba(110, 231, 183, ' + ((0.28 + 0.35 * activeW) * (1 - happyW)).toFixed(3) + ')';
                ctx.shadowBlur = (4 + 5 * activeW) * u;
              }
              ctx.fill();
            }

            // 开心笑眼 ^ ^（悬停摸头/庆祝时平滑浮现）
            if (happyW > 0.02) {
              const smileR = rx * 1.28;
              ctx.beginPath();
              ctx.arc(0, smileR * 0.28, smileR, Math.PI * 1.14, Math.PI * 1.86, false);
              ctx.strokeStyle = 'rgba(236, 253, 245, ' + (eyeAlphaBase * happyW).toFixed(3) + ')';
              ctx.lineWidth = Math.max(1.5, 2.5 * u);
              ctx.lineCap = 'round';
              if (baseRadius > 24) {
                ctx.shadowColor = 'rgba(110, 255, 195, ' + (0.62 * happyW).toFixed(3) + ')';
                ctx.shadowBlur = 7 * u;
              }
              ctx.stroke();
            }
            ctx.restore();
          }
          ctx.restore();

          const specGrad = ctx.createLinearGradient(0, -baseRadius, 0, -baseRadius * 0.15);
          specGrad.addColorStop(0, ORB_THEME.specular.top);
          specGrad.addColorStop(1, ORB_THEME.specular.bottom);
          ctx.fillStyle = specGrad;
          ctx.beginPath();
          ctx.ellipse(0, -baseRadius * 0.56, baseRadius * 0.62, baseRadius * 0.28, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();

          if (size >= 40) {
            /* 倾听/边说边想外侧接收波纹：左右两侧弧形声波自外向内汇聚到球体 */
            const listenWaveW = Math.max(w.listening, w.blended * 0.55);
            if (listenWaveW > 0.008) {
              const waveRgb = isLightSkin
                ? ((w.blended > w.listening) ? '3, 105, 161' : '11, 127, 88')
                : ((w.blended > w.listening) ? '125, 211, 252' : '162, 214, 188');
              const rippleGain = isLightSkin ? 1.45 : 1;
              for (let side = -1; side <= 1; side += 2) {
                for (let k = 0; k < 3; k++) {
                  const ph = (t * 0.85 + k / 3) % 1;
                  const rad = baseRadius * (1.34 - ph * 0.28);
                  const a = Math.min(1, listenWaveW * Math.sin(ph * Math.PI) * (0.2 + lv * 0.42) * rippleGain);
                  const half = 0.32 + lv * 0.12;
                  const mid = side === 1 ? 0 : Math.PI;
                  ctx.beginPath();
                  ctx.arc(0, 0, rad, mid - half, mid + half);
                  ctx.strokeStyle = 'rgba(' + waveRgb + ', ' + Math.max(0, a).toFixed(3) + ')';
                  ctx.lineWidth = 1.3 * (baseRadius / 56);
                  ctx.lineCap = 'round';
                  ctx.stroke();
                }
              }
            }
            /* 打断冲击波已移除，保持自然平滑过渡 */
          }



          // 任务完成细碎星芒粒子
          if (this.sparkles.length > 0 && size >= 40) {
            const nextSparkles = [];
            for (let i = 0; i < this.sparkles.length; i++) {
              const sp = this.sparkles[i];
              sp.life += dt;
              if (sp.life >= sp.maxLife) continue;
              const p = sp.life / sp.maxLife;
              const alpha = Math.sin(p * Math.PI);
              const rad = baseRadius * (sp.dist + p * sp.speed);
              const sx = Math.cos(sp.ang) * rad;
              const sy = Math.sin(sp.ang) * rad;
              const r = sp.size * scale * (0.65 + 0.5 * alpha);
              ctx.save();
              ctx.translate(sx, sy);
              ctx.fillStyle = sp.warm
                ? ('rgba(254, 243, 199, ' + (alpha * 0.85).toFixed(3) + ')')
                : ('rgba(167, 243, 208, ' + (alpha * 0.9).toFixed(3) + ')');
              ctx.beginPath();
              ctx.moveTo(0, -r);
              ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
              ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
              ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
              ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
              nextSparkles.push(sp);
            }
            this.sparkles = nextSparkles;
          }

          ctx.restore();
        }
      }
