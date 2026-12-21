'use strict';

/* ============================================================================
       * 0. 发布总开关（发布上线前改为 false 即可隐藏所有调试入口）
       * ============================================================================ */
      const DEBUG_MODE = false;
      window.AYN_ENABLE_WRITING_STUDIO = false;
      const AYN_RELEASE_VERSION = 'ayn_v2_34';
      const AYN_RELEASE_DATE = '2026-12-02';
      window.AYN_VERSION = Object.freeze({ version: 'ayn_v2_34', date: '2026-12-08' });
      const IS_CHROME = /Chrome|Chromium/i.test(navigator.userAgent || '') && !/Edg/i.test(navigator.userAgent || '');

      /* ============================================================================
       * 0.1 光球配色与透明度配置（按视觉层级分组，可直接修改 RGB 或 Alpha 调试）
       * ============================================================================ */
      const ORB_THEME = {
        shadow: {
          center: 'rgba(3, 8, 10, 0.56)',
          edge: 'rgba(3, 8, 10, 0)',
        },
        backPlate: {
          inner: 'rgba(18, 36, 29, 0.97)',
          mid: 'rgba(14, 28, 22, 0.96)',
          outer: 'rgba(8, 16, 13, 0.95)',
        },
        ambientGlow: {
          rgb: '74, 222, 168',
          baseAlpha: 0.28,
          listenBaseAlpha: 0.18,
          listenLevelGain: 0.14,
          flashGain: 0.22
        },
        body: {
          inner: 'rgba(154, 224, 188, 0.56)',
          mid: 'rgba(72, 168, 126, 0.54)',
          outer: 'rgba(28, 76, 58, 0.68)',
          rimRgb: '167, 243, 208',
          rimBaseAlpha: 0.48,
          rimListenGain: 0.22,
          rimFlashGain: 0.3
        },
        thinkingVortex: {
          rgb: '130, 194, 174',
          alphaGain: 0.46
        },
        headset: {
          archRgb: '185, 245, 215',
          archBaseAlpha: 1,
          archListenBase: 0.34,
          archListenLevelGain: 0.2,
          archFlashGain: 0.32,
          cupFillRgb: '148, 198, 173',
          cupFillMultiplier: 0.48,
          cupStrokeRgb: '186, 226, 205',
          cupStrokeMultiplier: 0.95,
          waveRgb: '162, 214, 188',
          waveBaseAlpha: 0.34,
          waveLevelGain: 0.26,
          speakingWaveRgb: '190, 235, 212',
          speakingWaveAlpha: 0.58
        },
        specular: {
          top: 'rgba(225, 250, 238, 0.34)',
          bottom: 'rgba(225, 245, 235, 0)',
        }
      };

      window.ORB_THEME = ORB_THEME;
      window.exportOrbTheme = function () {
        const code = 'const ORB_THEME = ' + JSON.stringify(ORB_THEME, null, 2) + ';';
        console.log(code);
        return code;
      };
