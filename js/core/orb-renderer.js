/**
 * ============================================================================
 * Ayn · 2D Face Close-Up Orb Renderer, Light Skin & Appearance Customizer
 * ============================================================================
 * Drop-in replacement for js/core/orb-renderer.js:
 * 1. Restores complete AynOrbRenderer (state, muted, workMode, setHover, pet,
 *    setGaze, celebrate, replayGoldArch, resize, start, stop, destroy) with
 *    zero syntax or reference errors so the main stage renders cleanly.
 * 2. Injects refined Light Skin & Dark Skin CSS variables + global light theme
 *    overrides, and mounts a Light / Dark Skin switch in BOTH the top bar and
 *    the welcome/onboarding screen.
 * 3. Mounts a working "Ayn" customization button & slide-over drawer (all in
 *    clean English) with 4 silhouettes, 8 dual-theme palettes, and live sliders.
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  /* ==========================================================================
   * 1. Constants, Default Config & 8 Dual-Theme Palettes
   * ========================================================================== */
  const STORAGE_KEY = 'ayn_appearance_config_v2';

  const SHAPE_LABELS = {
    square: 'Square',
    alien:  'Alien Cone',
    circle: 'Circle',
    cloud:  'Cloud'
  };

  const AYN_PRESETS = {
    lunar_silver: {
      name: 'Lunar Silver',
      desc: 'Default · Silver Mint',
      swatch: 'radial-gradient(circle at 45% 42%, #F4FFFE 0%, #C6D4DA 60%, #7A929C 100%)',
      light: {
        body: [198, 212, 218],
        stroke: [122, 146, 156],
        aura: [20, 156, 140],
        innerCore: [244, 255, 254],
        innerMid: [125, 228, 214],
        face: [12, 110, 92],
        faceMuted: [100, 122, 130],
        faceGlow: [45, 212, 191],
        groundShadow: [28, 46, 54]
      },
      dark: {
        body: [32, 44, 54],
        stroke: [148, 178, 192],
        aura: [56, 204, 184],
        innerCore: [216, 255, 250],
        innerMid: [45, 212, 191],
        face: [236, 254, 252],
        faceMuted: [118, 138, 150],
        faceGlow: [94, 234, 212],
        groundShadow: [0, 0, 0]
      }
    },
    emerald_core: {
      name: 'Emerald Core',
      desc: 'Classic Jade · Mint',
      swatch: 'radial-gradient(circle at 45% 42%, #A7F3D0 0%, #10B981 55%, #0F513D 100%)',
      light: {
        body: [22, 118, 86],
        stroke: [13, 88, 64],
        aura: [16, 160, 112],
        innerCore: [220, 255, 240],
        innerMid: [52, 211, 153],
        face: [242, 255, 249],
        faceMuted: [167, 214, 194],
        faceGlow: [110, 231, 183],
        groundShadow: [16, 62, 46]
      },
      dark: {
        body: [14, 42, 34],
        stroke: [52, 211, 153],
        aura: [52, 211, 153],
        innerCore: [185, 255, 228],
        innerMid: [16, 185, 129],
        face: [236, 253, 245],
        faceMuted: [104, 148, 132],
        faceGlow: [52, 211, 153],
        groundShadow: [0, 0, 0]
      }
    },
    celadon_mist: {
      name: 'Celadon Mist',
      desc: 'Soft Celadon · White',
      swatch: 'radial-gradient(circle at 45% 42%, #FFFFFF 0%, #B8E6D2 62%, #68B898 100%)',
      light: {
        body: [186, 224, 206],
        stroke: [94, 164, 134],
        aura: [38, 168, 122],
        innerCore: [255, 255, 255],
        innerMid: [167, 243, 208],
        face: [10, 102, 72],
        faceMuted: [92, 136, 118],
        faceGlow: [52, 211, 153],
        groundShadow: [22, 68, 52]
      },
      dark: {
        body: [24, 58, 52],
        stroke: [110, 231, 183],
        aura: [45, 212, 191],
        innerCore: [232, 255, 246],
        innerMid: [52, 211, 153],
        face: [240, 253, 248],
        faceMuted: [118, 160, 148],
        faceGlow: [110, 231, 183],
        groundShadow: [0, 0, 0]
      }
    },
    abyss_cyan: {
      name: 'Abyss Cyan',
      desc: 'Glacier Blue · Ice',
      swatch: 'radial-gradient(circle at 45% 42%, #BAE6FD 0%, #0284C7 58%, #0C2D48 100%)',
      light: {
        body: [26, 98, 128],
        stroke: [14, 72, 98],
        aura: [14, 165, 233],
        innerCore: [224, 248, 255],
        innerMid: [56, 189, 248],
        face: [240, 252, 255],
        faceMuted: [158, 198, 216],
        faceGlow: [125, 211, 252],
        groundShadow: [12, 45, 68]
      },
      dark: {
        body: [12, 36, 54],
        stroke: [56, 189, 248],
        aura: [14, 165, 233],
        innerCore: [204, 244, 255],
        innerMid: [14, 165, 233],
        face: [236, 252, 255],
        faceMuted: [104, 144, 166],
        faceGlow: [56, 189, 248],
        groundShadow: [0, 0, 0]
      }
    },
    twilight_violet: {
      name: 'Twilight Violet',
      desc: 'Lavender · Pearl',
      swatch: 'radial-gradient(circle at 45% 42%, #F5F3FF 0%, #8B85C1 58%, #312E81 100%)',
      light: {
        body: [124, 120, 172],
        stroke: [88, 84, 138],
        aura: [139, 92, 246],
        innerCore: [250, 245, 255],
        innerMid: [196, 181, 253],
        face: [252, 250, 255],
        faceMuted: [192, 188, 218],
        faceGlow: [216, 180, 254],
        groundShadow: [46, 42, 82]
      },
      dark: {
        body: [34, 30, 64],
        stroke: [167, 139, 250],
        aura: [139, 92, 246],
        innerCore: [243, 232, 255],
        innerMid: [167, 139, 250],
        face: [250, 245, 255],
        faceMuted: [130, 124, 168],
        faceGlow: [196, 181, 253],
        groundShadow: [0, 0, 0]
      }
    },
    obsidian_jade: {
      name: 'Obsidian Jade',
      desc: 'Matte Dark · Warm Jade',
      swatch: 'radial-gradient(circle at 45% 42%, #FEF3C7 0%, #44403C 58%, #1C1917 100%)',
      light: {
        body: [56, 54, 52],
        stroke: [36, 34, 32],
        aura: [120, 148, 126],
        innerCore: [254, 249, 216],
        innerMid: [134, 212, 172],
        face: [248, 252, 242],
        faceMuted: [158, 156, 150],
        faceGlow: [216, 240, 182],
        groundShadow: [24, 22, 20]
      },
      dark: {
        body: [28, 27, 26],
        stroke: [168, 198, 166],
        aura: [134, 212, 172],
        innerCore: [254, 247, 206],
        innerMid: [110, 204, 156],
        face: [254, 252, 236],
        faceMuted: [128, 126, 120],
        faceGlow: [214, 236, 168],
        groundShadow: [0, 0, 0]
      }
    },
    aurora_teal: {
      name: 'Aurora Teal',
      desc: 'Vivid Teal · Clear',
      swatch: 'radial-gradient(circle at 45% 42%, #99F6E4 0%, #14B8A6 58%, #115E59 100%)',
      light: {
        body: [18, 136, 126],
        stroke: [12, 102, 96],
        aura: [20, 184, 166],
        innerCore: [224, 255, 252],
        innerMid: [94, 234, 212],
        face: [240, 255, 253],
        faceMuted: [162, 214, 210],
        faceGlow: [153, 246, 228],
        groundShadow: [12, 68, 64]
      },
      dark: {
        body: [12, 48, 48],
        stroke: [45, 212, 191],
        aura: [20, 184, 166],
        innerCore: [204, 255, 250],
        innerMid: [45, 212, 191],
        face: [236, 255, 252],
        faceMuted: [104, 156, 154],
        faceGlow: [94, 234, 212],
        groundShadow: [0, 0, 0]
      }
    },
    dawn_porcelain: {
      name: 'Dawn Porcelain',
      desc: 'Warm Ivory · Dawn',
      swatch: 'radial-gradient(circle at 45% 42%, #FFFBEB 0%, #E7DFD1 60%, #A89F91 100%)',
      light: {
        body: [228, 220, 206],
        stroke: [168, 154, 136],
        aura: [52, 168, 126],
        innerCore: [255, 254, 246],
        innerMid: [186, 238, 212],
        face: [16, 104, 74],
        faceMuted: [132, 126, 114],
        faceGlow: [110, 231, 183],
        groundShadow: [72, 64, 52]
      },
      dark: {
        body: [54, 50, 46],
        stroke: [214, 204, 184],
        aura: [94, 212, 168],
        innerCore: [255, 252, 234],
        innerMid: [110, 218, 174],
        face: [252, 254, 246],
        faceMuted: [152, 146, 138],
        faceGlow: [167, 243, 208],
        groundShadow: [0, 0, 0]
      }
    }
  };

  const AYN_DEFAULT_APPEARANCE = {
    theme: 'light',
    shape: 'square',
    preset: 'lunar_silver',
    faceZoom: 1.14,
    taper: 0.34,
    elongation: 1.14,
    eyeTilt: 10,
    innerGlow: 0.85,
    breathAmp: 1.00,
    faceGlow: 1.00,
    goldDuration: 1.2
  };

  /* ==========================================================================
   * 2. Stylesheet: Light/Dark Skin Overrides + Scoped "Ayn" Customizer UI
   * ========================================================================== */
  const AYN_LIGHT_THEME_CSS = `
    :root, [data-theme="light"] {
      --ayn-bg-0: #F5F9F8;
      --ayn-bg-1: #E7F0EE;
      --ayn-bg-halo: rgba(20, 156, 140, 0.11);
      --ayn-bg-halo-gold: rgba(245, 158, 11, 0.08);
      --ayn-topbar-bg: rgba(255, 255, 255, 0.84);
      --ayn-panel-bg: rgba(255, 255, 255, 0.96);
      --ayn-panel-soft: #F1F6F5;
      --ayn-border: #D5E2DF;
      --ayn-border-strong: #7AC2B6;
      --ayn-text-primary: #102420;
      --ayn-text-secondary: #415B56;
      --ayn-text-muted: #67807B;
      --ayn-accent: #0C6E5C;
      --ayn-accent-hover: #095A4B;
      --ayn-accent-soft: #DCF2ED;
      --ayn-accent-text: #0A5F50;
      --ayn-gold: #D97706;
      --ayn-gold-soft: #FEF3C7;
      --ayn-gold-border: #FCD34D;
      --ayn-gold-text: #B45309;
      --ayn-chip-bg: #FFFFFF;
      --ayn-chip-hover: #EBF4F2;
      --ayn-shadow-card: 0 20px 50px rgba(16, 36, 32, 0.12), 0 2px 8px rgba(16, 36, 32, 0.05);
      --ayn-shadow-pill: 0 4px 14px rgba(16, 36, 32, 0.07);
    }

    [data-theme="dark"] {
      --ayn-bg-0: #091015;
      --ayn-bg-1: #060B0F;
      --ayn-bg-halo: rgba(56, 204, 184, 0.12);
      --ayn-bg-halo-gold: rgba(251, 191, 36, 0.08);
      --ayn-topbar-bg: rgba(9, 16, 21, 0.84);
      --ayn-panel-bg: rgba(14, 23, 30, 0.96);
      --ayn-panel-soft: rgba(21, 34, 43, 0.88);
      --ayn-border: rgba(255, 255, 255, 0.11);
      --ayn-border-strong: rgba(56, 204, 184, 0.45);
      --ayn-text-primary: #EDF6F4;
      --ayn-text-secondary: #9BB5B0;
      --ayn-text-muted: #69847F;
      --ayn-accent: #2DD4BF;
      --ayn-accent-hover: #14B8A6;
      --ayn-accent-soft: rgba(45, 212, 191, 0.16);
      --ayn-accent-text: #99F6E4;
      --ayn-gold: #FBBF24;
      --ayn-gold-soft: rgba(251, 191, 36, 0.16);
      --ayn-gold-border: rgba(253, 224, 71, 0.48);
      --ayn-gold-text: #FDE68A;
      --ayn-chip-bg: rgba(255, 255, 255, 0.06);
      --ayn-chip-hover: rgba(255, 255, 255, 0.11);
      --ayn-shadow-card: 0 24px 60px rgba(0, 0, 0, 0.58);
      --ayn-shadow-pill: 0 6px 20px rgba(0, 0, 0, 0.32);
    }

    canvas[data-ayn-orb="true"] {
      filter: none !important;
      -webkit-filter: none !important;
    }

    /* Light Skin overrides across main screen & welcome screen */
    html[data-theme="light"] {
      color-scheme: light;
      --bg: #F5F9F8;
      --bg-0: #F5F9F8;
      --bg-1: #E7F0EE;
      --surface: rgba(255, 255, 255, 0.90);
      --panel: rgba(255, 255, 255, 0.95);
      --topbar: rgba(255, 255, 255, 0.85);
      --border: #D5E2DF;
      --text: #102420;
      --text-primary: #102420;
      --text-secondary: #415B56;
      --text-muted: #67807B;
      --accent: #0C6E5C;
    }

    html[data-theme="light"],
    html[data-theme="light"] body {
      background-color: var(--ayn-bg-0) !important;
      background-image:
        radial-gradient(circle at 50% 40%, var(--ayn-bg-halo) 0%, transparent 54%),
        linear-gradient(180deg, var(--ayn-bg-0) 0%, var(--ayn-bg-1) 100%) !important;
      color: var(--ayn-text-primary) !important;
    }

    html[data-theme="light"] .top-bar,
    html[data-theme="light"] .topbar,
    html[data-theme="light"] header {
      background-color: var(--ayn-topbar-bg) !important;
      border-color: var(--ayn-border) !important;
      color: var(--ayn-text-primary) !important;
    }

    html[data-theme="light"] .welcome-screen,
    html[data-theme="light"] .welcome-overlay,
    html[data-theme="light"] .onboarding-screen,
    html[data-theme="light"] [id*="welcome"],
    html[data-theme="light"] [class*="welcome"] {
      background-color: rgba(245, 249, 248, 0.96) !important;
      background-image:
        radial-gradient(circle at 50% 35%, rgba(20, 156, 140, 0.12) 0%, transparent 55%),
        linear-gradient(180deg, #F5F9F8 0%, #E7F0EE 100%) !important;
      color: var(--ayn-text-primary) !important;
    }

    html[data-theme="light"] .welcome-card,
    html[data-theme="light"] .card,
    html[data-theme="light"] .panel,
    html[data-theme="light"] .modal,
    html[data-theme="light"] .drawer,
    html[data-theme="light"] .sidebar,
    html[data-theme="light"] .dialog {
      background-color: var(--ayn-panel-bg) !important;
      border-color: var(--ayn-border) !important;
      color: var(--ayn-text-primary) !important;
    }

    /* Top-bar & Welcome Skin Switcher */
    .ayn-skin-switch {
      display: inline-flex;
      align-items: center;
      padding: 2px;
      border-radius: 999px;
      background: var(--ayn-panel-soft);
      border: 1px solid var(--ayn-border);
      gap: 2px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
    }

    .ayn-skin-btn {
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--ayn-text-secondary);
      background: transparent;
      border: none;
      cursor: pointer;
      transition: all 0.16s ease;
      font-family: inherit;
      line-height: 1.2;
    }

    .ayn-skin-btn:hover {
      color: var(--ayn-text-primary);
    }

    .ayn-skin-btn.is-active {
      background: var(--ayn-accent);
      color: #FFFFFF;
    }

    [data-theme="dark"] .ayn-skin-btn.is-active {
      color: #041F1A;
    }

    /* Welcome Screen Skin Card Strip */
    .ayn-welcome-skin-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 14px;
      margin: 12px auto 14px;
      max-width: 380px;
      border-radius: 14px;
      background: var(--ayn-panel-soft);
      border: 1px solid var(--ayn-border);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
    }

    .ayn-welcome-skin-label {
      display: flex;
      flex-direction: column;
      gap: 2px;
      text-align: left;
    }

    .ayn-welcome-skin-title {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ayn-text-primary);
    }

    .ayn-welcome-skin-sub {
      font-size: 11px;
      color: var(--ayn-text-muted);
    }

    /* "Ayn" Trigger Button */
    .ayn-cust-floating-wrap {
      position: fixed;
      top: 12px;
      right: 16px;
      z-index: 9990;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .ayn-cust-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 13px;
      border-radius: 999px;
      background: var(--ayn-chip-bg);
      border: 1px solid var(--ayn-border);
      color: var(--ayn-text-primary);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      font-size: 12.5px;
      font-weight: 600;
      box-shadow: var(--ayn-shadow-pill);
      cursor: pointer;
      transition: all 0.18s ease;
      line-height: 1.2;
    }

    .ayn-cust-btn:hover {
      border-color: var(--ayn-border-strong);
      background: var(--ayn-accent-soft);
      color: var(--ayn-accent-text);
    }

    .ayn-cust-btn.is-open {
      background: var(--ayn-accent);
      border-color: var(--ayn-accent);
      color: #FFFFFF;
    }

    [data-theme="dark"] .ayn-cust-btn.is-open {
      color: #041F1A;
    }

    .ayn-cust-btn-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: var(--ayn-accent);
      flex-shrink: 0;
    }

    .ayn-cust-btn.is-open .ayn-cust-btn-dot {
      background: #FFFFFF;
    }

    [data-theme="dark"] .ayn-cust-btn.is-open .ayn-cust-btn-dot {
      background: #041F1A;
    }

    /* Drawer Backdrop & Panel */
    .ayn-cust-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(10, 20, 18, 0.28);
      backdrop-filter: blur(2px);
      -webkit-backdrop-filter: blur(2px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.24s ease;
      z-index: 9994;
    }

    .ayn-cust-backdrop.is-open {
      opacity: 1;
      pointer-events: auto;
    }

    .ayn-cust-drawer {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      width: min(388px, 100vw);
      display: flex;
      flex-direction: column;
      background: var(--ayn-panel-bg);
      border-left: 1px solid var(--ayn-border);
      box-shadow: var(--ayn-shadow-card);
      color: var(--ayn-text-primary);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      transform: translateX(102%);
      visibility: hidden;
      transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.3s ease;
      z-index: 9998;
      overflow: hidden;
    }

    .ayn-cust-drawer.is-open {
      transform: translateX(0);
      visibility: visible;
    }

    .ayn-cust-header {
      padding: 14px 18px;
      border-bottom: 1px solid var(--ayn-border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-shrink: 0;
    }

    .ayn-cust-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .ayn-cust-mini {
      width: 28px;
      height: 28px;
      display: block;
      flex-shrink: 0;
    }

    .ayn-cust-header h3 {
      margin: 0;
      font-size: 14.5px;
      font-weight: 700;
      color: var(--ayn-text-primary);
    }

    .ayn-cust-sub {
      margin: 2px 0 0;
      font-size: 11px;
      color: var(--ayn-text-muted);
    }

    .ayn-cust-close {
      width: 30px;
      height: 30px;
      border-radius: 999px;
      border: 1px solid var(--ayn-border);
      background: var(--ayn-panel-soft);
      color: var(--ayn-text-secondary);
      font-size: 13px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .ayn-cust-close:hover {
      background: var(--ayn-chip-hover);
      color: var(--ayn-text-primary);
    }

    .ayn-cust-body {
      flex: 1;
      overflow-y: auto;
      padding: 14px 18px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .ayn-cust-sec {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .ayn-cust-sec-title {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      font-weight: 700;
      color: var(--ayn-text-secondary);
    }

    .ayn-cust-badge {
      font-size: 10.5px;
      font-weight: 600;
      color: var(--ayn-accent-text);
      background: var(--ayn-accent-soft);
      padding: 2px 8px;
      border-radius: 999px;
    }

    .ayn-cust-theme-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }

    .ayn-cust-shape-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
    }

    .ayn-cust-pill {
      padding: 8px 6px;
      border-radius: 10px;
      border: 1px solid var(--ayn-border);
      background: var(--ayn-panel-soft);
      color: var(--ayn-text-secondary);
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      text-align: center;
      transition: all 0.15s ease;
    }

    .ayn-cust-pill:hover {
      border-color: var(--ayn-border-strong);
      color: var(--ayn-text-primary);
    }

    .ayn-cust-pill.is-active {
      background: var(--ayn-accent);
      border-color: var(--ayn-accent);
      color: #FFFFFF;
      font-weight: 600;
    }

    [data-theme="dark"] .ayn-cust-pill.is-active {
      color: #041F1A;
    }

    .ayn-cust-preset-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }

    .ayn-cust-preset {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 9px;
      border-radius: 12px;
      border: 1px solid var(--ayn-border);
      background: var(--ayn-panel-soft);
      text-align: left;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .ayn-cust-preset:hover {
      border-color: var(--ayn-border-strong);
      background: var(--ayn-chip-hover);
    }

    .ayn-cust-preset.is-active {
      background: var(--ayn-accent-soft);
      border-color: var(--ayn-accent);
    }

    .ayn-cust-swatch {
      width: 22px;
      height: 22px;
      border-radius: 7px;
      flex-shrink: 0;
      border: 1px solid rgba(16, 36, 32, 0.14);
    }

    .ayn-cust-pinfo {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }

    .ayn-cust-pname {
      font-size: 11.5px;
      font-weight: 600;
      color: var(--ayn-text-primary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .ayn-cust-preset.is-active .ayn-cust-pname {
      color: var(--ayn-accent-text);
    }

    .ayn-cust-pdesc {
      font-size: 10px;
      color: var(--ayn-text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .ayn-cust-gold-btn {
      width: 100%;
      padding: 9px 12px;
      border-radius: 11px;
      border: 1px solid var(--ayn-gold-border);
      background: var(--ayn-gold-soft);
      color: var(--ayn-gold-text);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .ayn-cust-gold-btn:hover {
      background: var(--ayn-gold);
      border-color: var(--ayn-gold);
      color: #FFFFFF;
    }

    .ayn-cust-sliders {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .ayn-cust-sfield {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .ayn-cust-shead {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      color: var(--ayn-text-secondary);
    }

    .ayn-cust-sval {
      font-size: 11px;
      font-weight: 600;
      color: var(--ayn-accent-text);
    }

    .ayn-cust-sfield input[type="range"] {
      width: 100%;
      accent-color: var(--ayn-accent);
      cursor: pointer;
    }

    .ayn-cust-footer {
      padding: 12px 18px;
      border-top: 1px solid var(--ayn-border);
      display: grid;
      grid-template-columns: 1fr 1.45fr;
      gap: 8px;
      flex-shrink: 0;
      background: var(--ayn-panel-bg);
    }

    .ayn-cust-fbtn-ghost {
      padding: 9px 12px;
      border-radius: 999px;
      border: 1px solid var(--ayn-border);
      background: var(--ayn-panel-soft);
      color: var(--ayn-text-secondary);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .ayn-cust-fbtn-ghost:hover {
      background: var(--ayn-chip-hover);
      color: var(--ayn-text-primary);
    }

    .ayn-cust-fbtn-primary {
      padding: 9px 12px;
      border-radius: 999px;
      border: none;
      background: var(--ayn-accent);
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    [data-theme="dark"] .ayn-cust-fbtn-primary {
      color: #041F1A;
    }

    .ayn-cust-fbtn-primary:hover {
      background: var(--ayn-accent-hover);
    }

    .ayn-cust-toast {
      position: fixed;
      top: 64px;
      left: 50%;
      transform: translateX(-50%) translateY(-8px);
      padding: 8px 16px;
      border-radius: 999px;
      background: var(--ayn-panel-bg);
      border: 1px solid var(--ayn-border-strong);
      color: var(--ayn-accent-text);
      font-size: 12px;
      font-weight: 600;
      box-shadow: var(--ayn-shadow-card);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease;
      z-index: 10000;
    }

    .ayn-cust-toast.show {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }
  `;

  function ensureBaseStylesInjected() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('ayn-customizer-styles')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'ayn-customizer-styles';
      styleEl.textContent = AYN_LIGHT_THEME_CSS;
      document.head.appendChild(styleEl);
    }
  }

  /* ==========================================================================
   * 3. Shared Appearance Store (localStorage + Live Pub/Sub + Theme Observer)
   * ========================================================================== */
  const AynAppearanceStore = (function () {
    const listeners = new Set();

    function detectDomTheme() {
      if (typeof document === 'undefined') return 'light';
      const attr = document.documentElement.getAttribute('data-theme');
      return attr === 'dark' ? 'dark' : 'light';
    }

    function loadInitial() {
      let saved = {};
      try {
        const raw = globalScope.localStorage && globalScope.localStorage.getItem(STORAGE_KEY);
        if (raw) saved = JSON.parse(raw) || {};
      } catch (e) {
        // Ignore storage restrictions
      }
      const merged = Object.assign({}, AYN_DEFAULT_APPEARANCE, saved);
      if (!AYN_PRESETS[merged.preset]) merged.preset = AYN_DEFAULT_APPEARANCE.preset;
      if (!SHAPE_LABELS[merged.shape]) merged.shape = AYN_DEFAULT_APPEARANCE.shape;
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', merged.theme === 'dark' ? 'dark' : 'light');
      }
      return merged;
    }

    let state = loadInitial();

    function persist() {
      try {
        if (globalScope.localStorage) {
          globalScope.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        }
      } catch (e) {
        // Ignore quota / sandbox errors
      }
    }

    function emit() {
      const snapshot = Object.assign({}, state);
      listeners.forEach(fn => {
        try { fn(snapshot); } catch (err) { console.error('[AynAppearanceStore]', err); }
      });
    }

    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      const observer = new MutationObserver(() => {
        const nextTheme = detectDomTheme();
        if (nextTheme !== state.theme) {
          state.theme = nextTheme;
          emit();
        }
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    return {
      get() {
        return Object.assign({}, state);
      },
      update(patch, shouldPersist = true) {
        if (!patch || typeof patch !== 'object') return state;
        Object.assign(state, patch);
        if (!AYN_PRESETS[state.preset]) state.preset = AYN_DEFAULT_APPEARANCE.preset;
        if (!SHAPE_LABELS[state.shape]) state.shape = AYN_DEFAULT_APPEARANCE.shape;
        if (typeof patch.theme === 'string' && typeof document !== 'undefined') {
          const nextTheme = patch.theme === 'dark' ? 'dark' : 'light';
          state.theme = nextTheme;
          if (document.documentElement.getAttribute('data-theme') !== nextTheme) {
            document.documentElement.setAttribute('data-theme', nextTheme);
          }
        }
        if (shouldPersist) persist();
        emit();
        return this.get();
      },
      reset() {
        state = Object.assign({}, AYN_DEFAULT_APPEARANCE);
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-theme', state.theme);
        }
        persist();
        emit();
        return this.get();
      },
      subscribe(fn) {
        if (typeof fn === 'function') listeners.add(fn);
        return () => listeners.delete(fn);
      },
      exportJSON(workMode = false) {
        const paletteObj = AYN_PRESETS[state.preset] || AYN_PRESETS.lunar_silver;
        const themeKey = state.theme === 'dark' ? 'dark' : 'light';
        return JSON.stringify({
          design: 'ayn_2d_face_closeup_v2',
          faceLayout: 'arch_on_top_two_tilted_eyes_below',
          theme: themeKey,
          shape: state.shape,
          preset: state.preset,
          presetName: paletteObj.name,
          colors: paletteObj[themeKey],
          workMode: !!workMode,
          faceZoom: Number(Number(state.faceZoom).toFixed(2)),
          taper: Number(Number(state.taper).toFixed(2)),
          elongation: Number(Number(state.elongation).toFixed(2)),
          eyeTilt: Math.round(Number(state.eyeTilt)),
          innerGlow: Number(Number(state.innerGlow).toFixed(2)),
          breathAmp: Number(Number(state.breathAmp).toFixed(2)),
          faceGlow: Number(Number(state.faceGlow).toFixed(2)),
          goldDuration: Number(Number(state.goldDuration).toFixed(1))
        }, null, 2);
      }
    };
  })();

  /* ==========================================================================
   * 4. Geometry & Color Math Helpers
   * ========================================================================== */
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRgb(c1, c2, t) {
    return [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t))
    ];
  }

  function rgba(rgb, alpha) {
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  }

  function traceOrbSilhouette(ctx, cx, cy, rx, ry, shape, taper, opts) {
    const steps = (opts && opts.steps) || 120;
    const harmonicAmp = (opts && opts.harmonicAmp) || 0;
    const time = (opts && opts.time) || 0;
    const dir = (opts && opts.dir) || 1;
    const phase = (opts && opts.phase) || 0;

    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const s = Math.sin(t);
      const c = Math.cos(t);

      let hMod = 1.0;
      if (harmonicAmp > 0.0005) {
        const wave =
          Math.sin(t * 3 + time * 1.1 * dir + phase) * 0.024 +
          Math.cos(t * 2 - time * 0.8 * dir + phase * 1.3) * 0.016;
        hMod = 1 + wave * harmonicAmp;
      }

      let x, y;
      if (shape === 'square') {
        const n = 4.2;
        const exp = 2 / n;
        x = cx + rx * Math.sign(c) * Math.pow(Math.abs(c), exp) * hMod;
        y = cy + ry * Math.sign(s) * Math.pow(Math.abs(s), exp) * hMod;
      } else if (shape === 'circle') {
        x = cx + rx * c * hMod;
        y = cy + ry * s * hMod;
      } else if (shape === 'cloud') {
        const lobe5 = Math.sin(t * 5 + time * 0.85 * dir + phase) * 0.084;
        const lobe3 = Math.cos(t * 3 - time * 0.62 * dir + phase * 1.25) * 0.044;
        const lobe7 = Math.sin(t * 7 + time * 1.25 * dir + phase * 0.7) * 0.016;
        const cloudMod = (1 + lobe5 + lobe3 + lobe7) * hMod;
        x = cx + rx * c * cloudMod;
        y = cy + ry * s * cloudMod;
      } else {
        x = cx + rx * c * (1 - taper * 0.42 * s) * hMod;
        y = cy + ry * s * (1 + (s > 0 ? taper * 0.16 * s : -taper * 0.05 * Math.abs(s))) * hMod;
      }

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  /* ==========================================================================
   * 5. Complete Drop-In AynOrbRenderer
   * ========================================================================== */
  class AynOrbRenderer {
    constructor(canvas, getLevelFn, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.getLevel = typeof getLevelFn === 'function' ? getLevelFn : () => 0;
      const opts = options || {};
      const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
      const inferredSize = Math.max(rect.width || 0, rect.height || 0, canvas.clientWidth || 0);
      this.isMini = typeof opts.isMini === 'boolean' ? opts.isMini : (inferredSize > 0 && inferredSize <= 64);
      this.fixedSize = opts.size || null;
      this.autoMountMenu = opts.autoMountMenu !== false;

      if (this.canvas && this.canvas.setAttribute) {
        this.canvas.setAttribute('data-ayn-orb', 'true');
      }
      ensureBaseStylesInjected();

      // Core state & property setters so legacy `orb.state = ...` & `orb.workMode = ...` trigger golden arch progress
      this._state = 'idle';
      this._workMode = false;
      this.muted = false;

      this.burstFlash = 0;
      this.archGoldProgress = 0;
      this.goldCompleteFlash = 0;
      this.weights = { idle: 1, listening: 0, thinking: 0, speaking: 0, mute: 0, work: 0, happy: 0 };

      this.hovering = false;
      this.happyBoost = 0;
      this.jellyPos = 0;
      this.jellyVel = 0;

      this.blinkTimer = 2.6 + Math.random() * 2.4;
      this.blinkDur = 0.15;
      this.blinkElapsed = -1;
      this.doubleBlink = false;

      this.gazeX = 0;
      this.gazeY = 0;
      this.targetGazeX = 0;
      this.targetGazeY = 0;

      this.sparkles = [];
      this.rawTime = 0;
      this.flowTime = 0;
      this.lastT = 0;
      this.rafId = 0;
      this.logicalSize = this.fixedSize || (this.isMini ? 28 : 224);

      this.resize();

      // Auto-mount the "Ayn" customization drawer + Welcome Skin selector for the primary orb
      if (!this.isMini && this.autoMountMenu && !AynCustomizer._activeInstance && typeof document !== 'undefined') {
        const mountOnceReady = () => {
          if (AynCustomizer._activeInstance) return;
          const topSlot = document.querySelector('.top-bar .top-actions, .top-bar .right, .topbar .actions, .top-bar, .topbar, header');
          AynCustomizer.mount({
            buttonContainer: topSlot || null,
            orb: this
          });
        };
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', mountOnceReady, { once: true });
        } else {
          setTimeout(mountOnceReady, 0);
        }
      }
    }

    get state() {
      return this._state;
    }

    set state(next) {
      const normalized = String(next || 'idle');
      if (this._state !== normalized) {
        this._state = normalized;
        if (normalized === 'thinking' || normalized === 'work') {
          this.archGoldProgress = 0;
          this.burstFlash = Math.max(this.burstFlash, 0.45);
        }
      }
    }

    get workMode() {
      return this._workMode;
    }

    set workMode(val) {
      const next = !!val;
      if (this._workMode !== next) {
        this._workMode = next;
        if (next) {
          this.archGoldProgress = 0;
          this.burstFlash = Math.max(this.burstFlash, 0.50);
          this.jellyVel += 1.1;
        }
      }
    }

    setState(next) {
      this.state = next;
    }

    setWorkMode(val) {
      this.workMode = val;
    }

    setMuted(val) {
      this.muted = !!val;
    }

    replayGoldArch() {
      this.archGoldProgress = 0;
      this.goldCompleteFlash = 0;
      this.burstFlash = Math.max(this.burstFlash, 0.50);
      this.jellyVel += 1.1;
      this._forceGoldPreviewUntil = performance.now() + 3600;
    }

    setHover(on) {
      const next = !!on;
      if (next && !this.hovering) this.jellyVel += 1.25;
      this.hovering = next;
    }

    pet(strength = 1.45) {
      this.jellyVel += strength;
      this.happyBoost = Math.max(this.happyBoost, 1.05);
    }

    setGaze(nx, ny) {
      this.targetGazeX = Math.max(-1, Math.min(1, Number(nx) || 0));
      this.targetGazeY = Math.max(-1, Math.min(1, Number(ny) || 0));
    }

    celebrate() {
      this.jellyVel += 1.65;
      this.happyBoost = Math.max(this.happyBoost, 1.35);
      this.burstFlash = Math.max(this.burstFlash, 0.65);
      const count = 6;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        this.sparkles.push({
          ang,
          dist: 1.10 + Math.random() * 0.14,
          speed: 0.42 + Math.random() * 0.24,
          size: 4.2 + Math.random() * 2.8,
          life: 0,
          maxLife: 0.95 + Math.random() * 0.35,
          warm: i % 2 === 1
        });
      }
    }

    resize() {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect ? this.canvas.getBoundingClientRect() : { width: 0, height: 0 };
      const measured = Math.max(rect.width || 0, rect.height || 0);
      const cssSize = this.fixedSize || (measured > 12 ? Math.round(measured) : (this.isMini ? 28 : 224));
      const dpr = Math.min(globalScope.devicePixelRatio || 1, 2.5);
      this.logicalSize = cssSize;
      this.canvas.width = Math.round(cssSize * dpr);
      this.canvas.height = Math.round(cssSize * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    start() {
      if (this.rafId) return this;
      const tick = (now) => {
        this.render(now * 0.001);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
      return this;
    }

    stop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    }

    destroy() {
      this.stop();
    }

    isHostInWorkMode() {
      if (this._workMode || this._state === 'thinking' || this._state === 'work') return true;
      if (this._forceGoldPreviewUntil && performance.now() < this._forceGoldPreviewUntil) return true;
      if (typeof document === 'undefined') return false;
      const root = document.documentElement;
      const body = document.body;
      const hasWorkClass = (el) => el && (
        el.classList.contains('work-mode') ||
        el.classList.contains('is-work-mode') ||
        el.classList.contains('reading-mode') ||
        el.getAttribute('data-work-mode') === 'true'
      );
      return !!(hasWorkClass(root) || hasWorkClass(body));
    }

    render(t) {
      const ctx = this.ctx;
      const size = this.logicalSize;
      const cfg = AynAppearanceStore.get();
      const isDark = cfg.theme === 'dark';
      const paletteObj = AYN_PRESETS[cfg.preset] || AYN_PRESETS.lunar_silver;
      const pal = isDark ? paletteObj.dark : paletteObj.light;

      const dt = Math.min(0.05, Math.max(0.001, t - this.lastT)) || 0.016;
      this.lastT = t;
      this.rawTime = t;

      const cur = this._state;
      const speedMul = this.muted ? 0.35 : (cur === 'thinking' ? 1.25 : (cur === 'speaking' ? 1.35 : 1.0));
      this.flowTime += dt * speedMul;

      const w = this.weights;
      const kState = 1 - Math.exp(-dt * 4.5);
      w.idle      += ((cur === 'idle' ? 1 : 0) - w.idle) * kState;
      w.listening += ((cur === 'listening' ? 1 : 0) - w.listening) * kState;
      w.thinking  += ((cur === 'thinking' ? 1 : 0) - w.thinking) * kState;
      w.speaking  += ((cur === 'speaking' ? 1 : 0) - w.speaking) * kState;
      w.mute      += ((this.muted ? 1 : 0) - w.mute) * (1 - Math.exp(-dt * 5.5));

      const wantWork = this.isHostInWorkMode() && !this.muted;
      w.work += ((wantWork ? 1 : 0) - w.work) * (1 - Math.exp(-dt * 3.5));

      // Progress-bar fill for golden top arch
      const prevGold = this.archGoldProgress;
      const goldDur = Math.max(0.4, Number(cfg.goldDuration) || 1.2);
      if (wantWork) {
        this.archGoldProgress = Math.min(1, this.archGoldProgress + dt / goldDur);
        if (prevGold < 1 && this.archGoldProgress >= 1) {
          this.goldCompleteFlash = 1.0;
        }
      } else {
        this.archGoldProgress = Math.max(0, this.archGoldProgress - dt / Math.max(0.3, goldDur * 0.45));
      }
      this.goldCompleteFlash *= Math.exp(-dt * 3.8);
      if (this.goldCompleteFlash < 0.005) this.goldCompleteFlash = 0;

      if (this.happyBoost > 0) this.happyBoost = Math.max(0, this.happyBoost - dt);
      const wantHappy = ((this.hovering || this.happyBoost > 0.05) && cur !== 'thinking' && !this.muted) ? 1 : 0;
      w.happy += (wantHappy - w.happy) * (1 - Math.exp(-dt * 8.5));

      // Jelly spring physics
      const springAcc = -190 * this.jellyPos - 11.5 * this.jellyVel;
      this.jellyVel += springAcc * dt;
      this.jellyPos += this.jellyVel * dt;
      if (Math.abs(this.jellyPos) > 0.18) this.jellyPos = Math.sign(this.jellyPos) * 0.18;

      // Natural blinking with occasional double-blink
      let blinkVal = 0;
      if (!this.muted) {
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
      }

      const kGaze = 1 - Math.exp(-dt * 7.0);
      this.gazeX += ((this.muted ? 0 : this.targetGazeX) - this.gazeX) * kGaze;
      this.gazeY += ((this.muted ? 0.14 : this.targetGazeY) - this.gazeY) * kGaze;

      this.burstFlash *= Math.exp(-dt * 4.5);
      if (this.burstFlash < 0.002) this.burstFlash = 0;
      const flash = this.burstFlash;

      const lv = Math.min(1, Math.max(0, Number(this.getLevel(t)) || 0));
      const u = size / 268;
      const liveAudio =
        w.listening * (0.16 + lv * 0.72) +
        w.speaking * (0.24 + 0.22 * Math.sin(t * 6.4));

      ctx.clearRect(0, 0, size, size);

      const floatY = this.isMini ? 0 : Math.sin(t * 1.45) * 3.6 * cfg.breathAmp * (1 - w.mute * 0.55) * u;
      const cx = size / 2;
      const cy = size / 2 + (this.isMini ? -0.3 : -2.5 * u + floatY);

      const breath = Math.sin(t * 1.65) * 0.022 * cfg.breathAmp * (1 - w.mute * 0.55);
      const inhale = w.thinking * (0.018 + 0.012 * Math.sin(t * 1.35));
      const baseScale = 1 + breath + inhale + liveAudio * 0.10 + flash * 0.065;
      const shape = cfg.shape || 'square';

      let baseRx, baseRy;
      if (shape === 'square') {
        baseRx = (this.isMini ? size * 0.36 : 70 * u) * baseScale;
        baseRy = baseRx;
      } else if (shape === 'circle') {
        baseRx = (this.isMini ? size * 0.37 : 72 * u) * baseScale;
        baseRy = baseRx;
      } else if (shape === 'cloud') {
        baseRx = (this.isMini ? size * 0.36 : 72 * u) * baseScale;
        baseRy = baseRx * 0.94;
      } else {
        baseRx = (this.isMini ? size * 0.34 : 66 * u) * baseScale;
        baseRy = baseRx * cfg.elongation;
      }
      const taper = cfg.taper;

      const sqX = this.isMini ? 1 : (1 + this.jellyPos * 0.14);
      const sqY = this.isMini ? 1 : (1 - this.jellyPos * 0.12);

      // 1. Soft floating ground shadow
      if (!this.isMini) {
        const shadowY = Math.min(size - 12 * u, size / 2 + baseRy * 1.18 + 7 * u);
        const shScale = 1 - floatY / (56 * u);
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, shadowY, 44 * u * shScale, 7.0 * u * shScale, 0, 0, Math.PI * 2);
        ctx.fillStyle = rgba(pal.groundShadow, isDark ? 0.36 : 0.13);
        ctx.fill();
        ctx.restore();
      }

      // 2. 3 Concentric Translucent Breathing Outer Silhouette Layers
      if (!this.isMini) {
        const baseAuraAlpha = (isDark ? 0.22 : 0.17) + w.listening * (0.08 + lv * 0.06) + flash * 0.13;
        const harmonicAmp = cfg.breathAmp * (1 - w.mute * 0.55) * (1 + w.listening * lv * 0.45 + w.thinking * 0.32 + w.speaking * lv * 0.38);
        for (let i = 2; i >= 0; i--) {
          const idx = i + 1;
          const scaleM = 1.06 + idx * 0.068 + Math.sin(t * 1.45 + idx) * 0.013 * cfg.breathAmp;
          const alpha = baseAuraAlpha * (1 - i * 0.28) * (1 - w.mute * 0.48);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(sqX, sqY);
          traceOrbSilhouette(ctx, 0, 0, baseRx * scaleM, baseRy * scaleM, shape, taper, {
            steps: 96,
            harmonicAmp: harmonicAmp * (0.85 + i * 0.2),
            time: this.flowTime,
            dir: idx % 2 === 0 ? -1 : 1,
            phase: idx * 2.05
          });
          ctx.fillStyle = rgba(pal.aura, alpha);
          ctx.fill();
          ctx.restore();
        }
      }

      // 3. Core Silhouette + Central Luminous Glow + Thinking 3-Arm Vortex
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sqX, sqY);

      const headShiftX = this.isMini ? 0 : this.gazeX * 2.8 * u;
      const headShiftY = this.isMini ? 0 : this.gazeY * 2.0 * u;
      ctx.translate(headShiftX, headShiftY);

      traceOrbSilhouette(ctx, 0, 0, baseRx, baseRy, shape, taper, {
        steps: this.isMini ? 64 : 120,
        harmonicAmp: this.isMini ? 0 : (0.12 * cfg.breathAmp * (1 + w.listening * (0.75 + lv) + w.thinking * 0.55)),
        time: this.flowTime,
        dir: 1,
        phase: 0
      });
      ctx.fillStyle = rgba(pal.body, 1);
      ctx.fill();

      ctx.save();
      ctx.clip();

      // A. Central Luminous Glow
      const glowIntensity = cfg.innerGlow * (1 - w.mute * 0.52);
      if (glowIntensity > 0.01) {
        const glowPulse = 1 + Math.sin(t * 1.8) * 0.06 * cfg.breathAmp + (w.speaking * 0.14 + w.listening * 0.10) * lv + flash * 0.16;
        const glowX = this.isMini ? 0 : this.gazeX * 7.0 * u;
        const glowY = -baseRy * 0.04 + (this.isMini ? 0 : this.gazeY * 5.0 * u);
        const glowR = baseRx * (0.96 + glowIntensity * 0.18) * glowPulse;

        const radGrad = ctx.createRadialGradient(glowX, glowY, baseRx * 0.05, glowX, glowY, glowR);
        const coreAlpha = Math.min(0.95, (isDark ? 0.72 : 0.66) * glowIntensity);
        const midAlpha  = Math.min(0.75, (isDark ? 0.42 : 0.36) * glowIntensity);

        radGrad.addColorStop(0.00, rgba(pal.innerCore, coreAlpha));
        radGrad.addColorStop(0.42, rgba(pal.innerMid, midAlpha));
        radGrad.addColorStop(0.78, rgba(pal.innerMid, midAlpha * 0.25));
        radGrad.addColorStop(1.00, rgba(pal.innerMid, 0));

        ctx.fillStyle = radGrad;
        ctx.fillRect(-baseRx * 1.4, -baseRy * 1.4, baseRx * 2.8, baseRy * 2.8);
      }

      // B. Thinking 3-Arm Rotating Spiral Vortex
      if (!this.isMini && w.thinking > 0.02) {
        ctx.save();
        ctx.rotate(t * 1.15);
        for (let arm = 0; arm < 3; arm++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          for (let step = 0; step <= 28; step++) {
            const p = step / 28;
            const angle = p * Math.PI * 1.55;
            const rad = baseRx * (0.14 + p * 0.62);
            const vx = Math.cos(angle) * rad;
            const vy = Math.sin(angle) * rad;
            if (step === 0) ctx.moveTo(vx, vy);
            else ctx.lineTo(vx, vy);
          }
          ctx.strokeStyle = rgba(pal.innerCore, w.thinking * (isDark ? 0.36 : 0.44));
          ctx.lineWidth = 2.0 * u;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.restore();
      }

      // C. Burst flash sheen
      if (!this.isMini && flash > 0.01) {
        const fGrad = ctx.createRadialGradient(0, -baseRy * 0.12, 0, 0, -baseRy * 0.12, baseRx * 1.15);
        fGrad.addColorStop(0, rgba(pal.innerCore, 0.52 * flash));
        fGrad.addColorStop(1, rgba(pal.innerCore, 0));
        ctx.fillStyle = fGrad;
        ctx.fillRect(-baseRx * 1.4, -baseRy * 1.4, baseRx * 2.8, baseRy * 2.8);
      }

      ctx.restore();

      // Outer contour stroke
      traceOrbSilhouette(ctx, 0, 0, baseRx, baseRy, shape, taper, {
        steps: this.isMini ? 64 : 120,
        harmonicAmp: this.isMini ? 0 : (0.12 * cfg.breathAmp * (1 + w.listening * (0.75 + lv) + w.thinking * 0.55)),
        time: this.flowTime,
        dir: 1,
        phase: 0
      });
      ctx.strokeStyle = rgba(pal.stroke, Math.min(1, (isDark ? 0.64 : 0.80) + w.listening * 0.16 + flash * 0.25));
      ctx.lineWidth = this.isMini ? 1.15 : 1.75 * u;
      ctx.stroke();

      ctx.restore();

      // 4. Centerpiece Luminous Face Close-Up
      this.drawFace(ctx, cx + headShiftX, cy + headShiftY, baseRx, baseRy, pal, cfg, lv, blinkVal);

      // 5. Listening Side-Arc Soundwaves
      if (!this.isMini && w.listening > 0.008) {
        ctx.save();
        for (const side of [-1, 1]) {
          for (let k = 0; k < 3; k++) {
            const ph = (t * 0.85 + k / 3) % 1;
            const rad = baseRx * (1.46 - ph * 0.28);
            const a = Math.min(1, w.listening * Math.sin(ph * Math.PI) * (0.28 + lv * 0.45) * 1.3);
            const half = 0.32 + lv * 0.12;
            const mid = side === 1 ? 0 : Math.PI;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, mid - half, mid + half);
            ctx.strokeStyle = rgba(pal.aura, a);
            ctx.lineWidth = 1.65 * u;
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 6. Celebration 4-Point Sparkles
      if (!this.isMini && this.sparkles.length > 0) {
        const nextSparkles = [];
        for (let i = 0; i < this.sparkles.length; i++) {
          const sp = this.sparkles[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) continue;
          const p = sp.life / sp.maxLife;
          const alpha = Math.sin(p * Math.PI);
          const rad = baseRx * (sp.dist + p * sp.speed);
          const sx = cx + Math.cos(sp.ang) * rad;
          const sy = cy + Math.sin(sp.ang) * rad;
          const r = sp.size * u * (0.65 + 0.5 * alpha);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.fillStyle = sp.warm
            ? `rgba(251, 191, 36, ${(alpha * 0.92).toFixed(3)})`
            : rgba(pal.aura, alpha * 0.88);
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
    }

    drawFace(ctx, cx, cy, baseRx, baseRy, pal, cfg, lv, blinkVal) {
      const w = this.weights;
      const t = this.rawTime;
      const u = baseRx / 66;
      const zoom = this.isMini ? 1.08 : (cfg.faceZoom || 1.14);
      const faceUnit = (baseRx / 27.5) * zoom;
      const flash = this.burstFlash;
      const activeW = Math.max(0, Math.min(1, 1 - w.mute));
      const glowMul = cfg.faceGlow;

      const cadence = Math.sin(t * 7.8);
      const tilt = this.isMini ? 0 : (
        w.listening * (0.11 + lv * 0.05 + Math.sin(t * 2.4) * 0.022) +
        w.thinking * Math.sin(t * 1.75 - 0.5) * 0.068 +
        w.speaking * Math.cos(t * 5.2) * 0.048
      );
      const swayX = this.isMini ? 0 : w.thinking * Math.sin(t * 1.35) * baseRx * 0.028;
      const gazeGain = 1 - w.thinking * 0.55;
      const gazeX = this.isMini ? 0 : this.gazeX * 4.5 * faceUnit * gazeGain;
      const gazeY = this.isMini ? 0 : this.gazeY * 3.2 * faceUnit * gazeGain;
      const craniumShiftY = cfg.shape === 'alien' ? -baseRy * 0.05 : 0;

      const bodyLuma = 0.299 * pal.body[0] + 0.587 * pal.body[1] + 0.114 * pal.body[2];
      const isLightBody = bodyLuma > 165;

      const eyeBaseRgb = lerpRgb(pal.faceMuted, isLightBody ? pal.face : lerpRgb(pal.face, pal.faceGlow, 0.35), activeW);
      const eyeCoreRgb = isLightBody ? lerpRgb(pal.face, pal.innerCore, 0.55) : [255, 255, 255];
      const eyeHaloRgb = pal.faceGlow;

      // Top arch progress-bar golden fill
      const goldProg = Math.max(0, Math.min(1, this.archGoldProgress || 0));
      const goldEase = goldProg * goldProg * (3 - 2 * goldProg);
      const completeBoost = this.goldCompleteFlash || 0;

      const goldArchOuter = isLightBody ? [217, 119, 6] : [255, 224, 118];
      const goldArchCore  = isLightBody ? [254, 240, 138] : [255, 251, 220];
      const goldArchHalo  = [251, 191, 36];

      ctx.save();
      ctx.translate(cx + swayX + gazeX * 0.55, cy + craniumShiftY + gazeY * 0.45);
      ctx.rotate(tilt);
      ctx.translate(-32 * faceUnit, -32 * faceUnit);

      // A. Speaking Luminous Mouth Wave
      const speakEase = w.speaking * w.speaking * (3 - 2 * w.speaking);
      if (!this.isMini && speakEase > 0.008) {
        const waveX0 = 32 * faceUnit;
        const waveY = 47.2 * faceUnit;
        const spanW = 10.8 * faceUnit * (0.48 + 0.52 * speakEase);
        const amp = 2.8 * faceUnit * speakEase * (0.55 + lv * 0.65);
        ctx.save();
        ctx.beginPath();
        for (let dx = -spanW; dx <= spanW; dx += 1.6) {
          const norm = dx / spanW;
          const env = Math.cos(norm * Math.PI * 0.5);
          const wy = waveY + Math.sin(norm * 6.0 + t * 7.4) * amp * env;
          if (dx === -spanW) ctx.moveTo(waveX0 + dx, wy);
          else ctx.lineTo(waveX0 + dx, wy);
        }
        ctx.strokeStyle = rgba(eyeBaseRgb, 0.84 * speakEase * activeW);
        ctx.lineWidth = Math.max(1.5, 2.5 * u);
        ctx.lineCap = 'round';
        if (activeW > 0.05) {
          ctx.shadowColor = rgba(eyeHaloRgb, Math.min(1, 0.72 * speakEase * glowMul));
          ctx.shadowBlur = 10 * u * glowMul;
        }
        ctx.stroke();
        ctx.restore();
      }

      // B. Top Dome Arch (Progress-Bar Golden Fill in Thinking / Work Mode)
      const arcW = 1 + w.listening * (0.04 + lv * 0.14) + w.speaking * cadence * 0.12 + flash * 0.18 + completeBoost * 0.16;
      const speakLift = w.speaking * Math.sin(t * 8.0) * lv * 0.8 * faceUnit;
      const happyLift = w.happy * 1.15 * faceUnit;
      const archCenterX = 32 * faceUnit;
      const archCenterY = (29.8 * faceUnit) - speakLift - happyLift;
      const archR = (14.2 + w.listening * 0.45 - w.thinking * 0.22) * faceUnit;
      const baseArchWidth = Math.max(1.6, 3.3 * faceUnit * arcW);
      const aStart = Math.PI * 1.07;
      const aEnd   = Math.PI * 1.93;
      const aSpan  = aEnd - aStart;

      ctx.save();
      ctx.lineCap = 'round';

      if (goldEase < 0.995) {
        ctx.beginPath();
        ctx.arc(archCenterX, archCenterY, archR, aStart, aEnd, false);
        ctx.strokeStyle = rgba(eyeBaseRgb, (0.80 + 0.18 * activeW) * (1 - goldEase * 0.35));
        ctx.lineWidth = baseArchWidth;
        if (!this.isMini && activeW > 0.05) {
          ctx.shadowColor = rgba(eyeHaloRgb, Math.min(1, 0.72 * activeW * glowMul * (1 - goldEase * 0.4)));
          ctx.shadowBlur = 13 * u * activeW * glowMul;
        }
        ctx.stroke();

        if (!this.isMini && activeW > 0.1) {
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.arc(archCenterX, archCenterY, archR, aStart + 0.01, aEnd - 0.01, false);
          ctx.strokeStyle = rgba(eyeCoreRgb, Math.min(0.92, 0.58 * activeW * glowMul * (1 - goldEase * 0.4)));
          ctx.lineWidth = Math.max(0.95, baseArchWidth * 0.40);
          ctx.stroke();
        }
      }

      if (goldEase > 0.005) {
        const aCur = aStart + aSpan * goldEase;

        ctx.beginPath();
        ctx.arc(archCenterX, archCenterY, archR, aStart, aCur, false);
        ctx.strokeStyle = rgba(goldArchOuter, 0.88 + 0.12 * activeW);
        ctx.lineWidth = baseArchWidth * (1.03 + completeBoost * 0.10);
        if (!this.isMini && activeW > 0.05) {
          ctx.shadowColor = rgba(goldArchHalo, Math.min(1, (0.85 + completeBoost * 0.15) * activeW * glowMul));
          ctx.shadowBlur = (16 + completeBoost * 9) * u * activeW * glowMul;
        }
        ctx.stroke();

        if (!this.isMini && activeW > 0.1) {
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.arc(archCenterX, archCenterY, archR, aStart, aCur, false);
          ctx.strokeStyle = rgba(goldArchCore, Math.min(0.98, (0.74 + completeBoost * 0.24) * activeW * glowMul));
          ctx.lineWidth = Math.max(1.05, baseArchWidth * 0.44);
          ctx.stroke();
        }

        if (!this.isMini && goldEase > 0.015 && goldEase < 0.992) {
          const tipX = archCenterX + Math.cos(aCur) * archR;
          const tipY = archCenterY + Math.sin(aCur) * archR;
          const tipR = Math.max(3.8, baseArchWidth * 1.45);
          const tipGrad = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, tipR * 1.9);
          tipGrad.addColorStop(0.0, 'rgba(255, 254, 240, 0.98)');
          tipGrad.addColorStop(0.4, rgba(goldArchHalo, 0.82));
          tipGrad.addColorStop(1.0, rgba(goldArchHalo, 0));
          ctx.fillStyle = tipGrad;
          ctx.beginPath();
          ctx.arc(tipX, tipY, tipR * 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // C. Cute Rosy Peach Blush Cheeks
      const happyW = Math.max(0, Math.min(1, w.happy));
      const tiltRad = (cfg.eyeTilt * Math.PI) / 180;
      const dotPulse =
        w.listening * (0.20 + lv * 0.65) +
        w.thinking * (0.10 + 0.18 * Math.sin(t * 3.2)) +
        w.speaking * (0.25 + Math.max(0, cadence) * 0.45) +
        flash * 0.4;

      const eyeBaseRx = 2.5 * faceUnit * (1 + dotPulse * 0.22);
      const eyeBaseRy = 3.55 * faceUnit * (1 + dotPulse * 0.18);

      const eyes = [
        { x: 24.0 * faceUnit, y: 37.6 * faceUnit, rot: -tiltRad, dir: -1 },
        { x: 40.0 * faceUnit, y: 37.6 * faceUnit, rot:  tiltRad, dir:  1 }
      ];

      if (!this.isMini && happyW > 0.02) {
        for (const eye of eyes) {
          ctx.save();
          ctx.translate(eye.x + eye.dir * 2.2 * faceUnit + gazeX * 0.35, eye.y + eyeBaseRy * 1.38 + gazeY * 0.35);
          const blushGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, eyeBaseRx * 2.25);
          blushGrad.addColorStop(0, `rgba(255, 155, 138, ${(0.52 * happyW).toFixed(3)})`);
          blushGrad.addColorStop(1, 'rgba(255, 155, 138, 0)');
          ctx.fillStyle = blushGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, eyeBaseRx * 2.25, eyeBaseRx * 1.30, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // D. Two Tilted Luminous Eyes
      const blinkSquash = blinkVal * 0.88;
      const eyeAlpha = Math.min(1, 0.84 + 0.15 * activeW);

      for (const eye of eyes) {
        ctx.save();
        ctx.translate(eye.x + gazeX * 0.38, eye.y + gazeY * 0.38);
        ctx.rotate(eye.rot);

        if (w.mute > 0.45 && !this.isMini) {
          const rSleep = 2.8 * faceUnit;
          ctx.beginPath();
          ctx.arc(0, -rSleep * 0.15, rSleep, Math.PI * 0.16, Math.PI * 0.84, false);
          ctx.strokeStyle = rgba(eyeBaseRgb, 0.72);
          ctx.lineWidth = Math.max(1.5, 2.25 * faceUnit);
          ctx.lineCap = 'round';
          ctx.stroke();
        } else {
          const ovalAlpha = eyeAlpha * (1 - happyW);
          if (ovalAlpha > 0.02) {
            const rx = eyeBaseRx * (1 + blinkSquash * 0.18);
            const ry = Math.max(0.75 * faceUnit, eyeBaseRy * (1 - blinkSquash));

            ctx.save();
            if (!this.isMini && activeW > 0.05) {
              ctx.shadowColor = rgba(eyeHaloRgb, Math.min(1, 0.84 * activeW * glowMul));
              ctx.shadowBlur = 12 * u * activeW * glowMul;
            }
            const eGrad = ctx.createRadialGradient(-rx * 0.20, -ry * 0.24, rx * 0.08, 0, 0, Math.max(rx, ry) * 1.15);
            eGrad.addColorStop(0.0, rgba(eyeCoreRgb, ovalAlpha));
            eGrad.addColorStop(0.54, rgba(eyeBaseRgb, ovalAlpha));
            eGrad.addColorStop(1.0, rgba(eyeHaloRgb, ovalAlpha * 0.88));

            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            ctx.fillStyle = eGrad;
            ctx.fill();
            ctx.restore();
          }

          if (happyW > 0.02 && !this.isMini) {
            const rHappy = eyeBaseRx * 1.28;
            ctx.save();
            ctx.lineCap = 'round';
            ctx.shadowColor = rgba(eyeHaloRgb, Math.min(1, 0.75 * happyW * glowMul));
            ctx.shadowBlur = 10 * u * glowMul;
            ctx.beginPath();
            ctx.arc(0, rHappy * 0.28, rHappy, Math.PI * 1.14, Math.PI * 1.86, false);
            ctx.strokeStyle = rgba(eyeBaseRgb, eyeAlpha * happyW);
            ctx.lineWidth = Math.max(1.6, 2.6 * faceUnit);
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.beginPath();
            ctx.arc(0, rHappy * 0.28, rHappy, Math.PI * 1.16, Math.PI * 1.84, false);
            ctx.strokeStyle = rgba(eyeCoreRgb, 0.72 * happyW);
            ctx.lineWidth = Math.max(0.85, 1.1 * faceUnit);
            ctx.stroke();
            ctx.restore();
          }
        }

        ctx.restore();
      }

      ctx.restore();
    }
  }

  /* ==========================================================================
   * 6. Standalone "Ayn" Customizer & Welcome Skin Selector
   * ========================================================================== */
  const AynCustomizer = {
    _activeInstance: null,

    injectLightTheme() {
      ensureBaseStylesInjected();
    },

    mount(options) {
      if (typeof document === 'undefined') return null;
      if (this._activeInstance) return this._activeInstance;

      const opts = options || {};
      ensureBaseStylesInjected();

      // Ensure document.body exists before attaching UI nodes
      if (!document.body) {
        document.addEventListener('DOMContentLoaded', () => this.mount(opts), { once: true });
        return null;
      }

      // A. Top-bar Light / Dark Skin switch
      const skinSwitch = document.createElement('div');
      skinSwitch.className = 'ayn-skin-switch';
      skinSwitch.setAttribute('role', 'group');
      skinSwitch.setAttribute('aria-label', 'Skin theme');
      skinSwitch.innerHTML = `
        <button type="button" class="ayn-skin-btn" data-skin-opt="light">Light</button>
        <button type="button" class="ayn-skin-btn" data-skin-opt="dark">Dark</button>
      `;

      // B. Trigger Button ("Ayn")
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ayn-cust-btn';
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML = `
        <span class="ayn-cust-btn-dot" aria-hidden="true"></span>
        <span>Ayn</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line>
          <line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line>
          <line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line>
          <line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line>
          <line x1="17" y1="16" x2="23" y2="16"></line>
        </svg>
      `;

      let floatingWrap = null;
      const container = typeof opts.buttonContainer === 'string'
        ? document.querySelector(opts.buttonContainer)
        : opts.buttonContainer;

      if (container && container.isConnected) {
        container.appendChild(skinSwitch);
        container.appendChild(btn);
      } else {
        floatingWrap = document.createElement('div');
        floatingWrap.className = 'ayn-cust-floating-wrap';
        floatingWrap.style.zIndex = '2147483640';
        floatingWrap.appendChild(skinSwitch);
        floatingWrap.appendChild(btn);
        document.body.appendChild(floatingWrap);
      }

      // C. Inject Skin Selector onto Welcome / Onboarding screen (now & on future DOM renders)
      function injectWelcomeSkinSelector() {
        if (!document.body) return;
        const welcomeTarget = document.querySelector(
          '.welcome-card, .welcome-screen .card, .welcome-content, .onboarding-card, [id*="welcome"] .card, [class*="welcome"] .card'
        ) || document.querySelector(
          '.welcome-screen, .welcome-overlay, .onboarding-screen, [id*="welcome"], [class*="welcome"]'
        );

        if (!welcomeTarget || welcomeTarget.querySelector('.ayn-welcome-skin-bar')) return;

        const bar = document.createElement('div');
        bar.className = 'ayn-welcome-skin-bar';
        bar.innerHTML = `
          <div class="ayn-welcome-skin-label">
            <span class="ayn-welcome-skin-title">Appearance Skin</span>
            <span class="ayn-welcome-skin-sub">Choose Light or Dark mode</span>
          </div>
          <div class="ayn-skin-switch" role="group" aria-label="Welcome skin theme">
            <button type="button" class="ayn-skin-btn" data-skin-opt="light">Light Skin</button>
            <button type="button" class="ayn-skin-btn" data-skin-opt="dark">Dark Skin</button>
          </div>
        `;
        const primaryAction = welcomeTarget.querySelector('button.primary, button[type="submit"], .start-btn, .enter-btn, button');
        if (primaryAction && primaryAction.parentNode === welcomeTarget) {
          welcomeTarget.insertBefore(bar, primaryAction);
        } else {
          welcomeTarget.appendChild(bar);
        }
        syncUI(AynAppearanceStore.get());
      }

      // D. Backdrop & Slide-Over Drawer (highest z-index so host overlays never block clicks)
      const backdrop = document.createElement('div');
      backdrop.className = 'ayn-cust-backdrop';
      backdrop.style.zIndex = '2147483644';

      const drawer = document.createElement('aside');
      drawer.className = 'ayn-cust-drawer';
      drawer.style.zIndex = '2147483646';
      drawer.setAttribute('aria-label', 'Ayn Appearance Menu');

      const presetButtonsHtml = Object.keys(AYN_PRESETS).map(key => {
        const p = AYN_PRESETS[key];
        return `
          <button type="button" class="ayn-cust-preset" data-preset="${key}">
            <span class="ayn-cust-swatch" style="background: ${p.swatch};"></span>
            <div class="ayn-cust-pinfo">
              <span class="ayn-cust-pname">${p.name}</span>
              <span class="ayn-cust-pdesc">${p.desc}</span>
            </div>
          </button>
        `;
      }).join('');

      drawer.innerHTML = `
        <div class="ayn-cust-header">
          <div class="ayn-cust-title-wrap">
            <canvas class="ayn-cust-mini"></canvas>
            <div>
              <h3>Ayn Appearance</h3>
              <p class="ayn-cust-sub">Auto-saved · Live sync</p>
            </div>
          </div>
          <button type="button" class="ayn-cust-close" aria-label="Close Ayn menu">✕</button>
        </div>
        <div class="ayn-cust-body">
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span>Skin Theme</span><span class="ayn-cust-badge" data-role="themeTag">Light</span></div>
            <div class="ayn-cust-theme-grid">
              <button type="button" class="ayn-cust-pill" data-theme-opt="light">Light Skin</button>
              <button type="button" class="ayn-cust-pill" data-theme-opt="dark">Dark Skin</button>
            </div>
          </section>
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span>Silhouette</span><span class="ayn-cust-badge" data-role="shapeTag">Square</span></div>
            <div class="ayn-cust-shape-grid">
              <button type="button" class="ayn-cust-pill" data-shape="square">Square</button>
              <button type="button" class="ayn-cust-pill" data-shape="alien">Alien Cone</button>
              <button type="button" class="ayn-cust-pill" data-shape="circle">Circle</button>
              <button type="button" class="ayn-cust-pill" data-shape="cloud">Cloud</button>
            </div>
          </section>
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span>Color Palette</span><span class="ayn-cust-badge" data-role="presetTag">Lunar Silver</span></div>
            <div class="ayn-cust-preset-grid">${presetButtonsHtml}</div>
          </section>
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span>Work Mode Effect</span></div>
            <button type="button" class="ayn-cust-gold-btn" data-action="previewGold">✦ Preview Gold Arch Progress</button>
          </section>
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span>Face &amp; Glow Tuning</span></div>
            <div class="ayn-cust-sliders">
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label>Face Close-Up</label><span class="ayn-cust-sval" data-val="faceZoom">1.14×</span></div>
                <input type="range" data-key="faceZoom" min="0.90" max="1.32" step="0.02" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label>Eye Tilt</label><span class="ayn-cust-sval" data-val="eyeTilt">10°</span></div>
                <input type="range" data-key="eyeTilt" min="0" max="22" step="1" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label>Face Glow</label><span class="ayn-cust-sval" data-val="faceGlow">1.00</span></div>
                <input type="range" data-key="faceGlow" min="0.20" max="1.60" step="0.05" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label>Center Glow</label><span class="ayn-cust-sval" data-val="innerGlow">0.85</span></div>
                <input type="range" data-key="innerGlow" min="0.00" max="1.40" step="0.05" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label>Breathing</label><span class="ayn-cust-sval" data-val="breathAmp">1.00</span></div>
                <input type="range" data-key="breathAmp" min="0.20" max="1.80" step="0.05" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label>Gold Arch Duration</label><span class="ayn-cust-sval" data-val="goldDuration">1.2s</span></div>
                <input type="range" data-key="goldDuration" min="0.6" max="4.0" step="0.2" />
              </div>
              <div class="ayn-cust-sfield" data-alien-only="1">
                <div class="ayn-cust-shead"><label>Cone Taper</label><span class="ayn-cust-sval" data-val="taper">0.34</span></div>
                <input type="range" data-key="taper" min="0.15" max="0.55" step="0.01" />
              </div>
              <div class="ayn-cust-sfield" data-alien-only="1">
                <div class="ayn-cust-shead"><label>Elongation</label><span class="ayn-cust-sval" data-val="elongation">1.14</span></div>
                <input type="range" data-key="elongation" min="1.00" max="1.30" step="0.01" />
              </div>
            </div>
          </section>
        </div>
        <div class="ayn-cust-footer">
          <button type="button" class="ayn-cust-fbtn-ghost" data-action="reset">Reset Default</button>
          <button type="button" class="ayn-cust-fbtn-primary" data-action="copy">Copy Config JSON</button>
        </div>
      `;

      const toast = document.createElement('div');
      toast.className = 'ayn-cust-toast';
      toast.style.zIndex = '2147483647';
      toast.setAttribute('role', 'status');

      document.body.appendChild(backdrop);
      document.body.appendChild(drawer);
      document.body.appendChild(toast);

      const miniCanvas = drawer.querySelector('.ayn-cust-mini');
      const miniOrb = new AynOrbRenderer(miniCanvas, null, { isMini: true, size: 28, autoMountMenu: false });
      miniOrb.start();

      let isOpen = false;
      let toastTimer = 0;

      function showToast(msg) {
        toast.textContent = msg;
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('show'), 2000);
      }

      function setOpen(next) {
        if (!backdrop.isConnected) document.body.appendChild(backdrop);
        if (!drawer.isConnected) document.body.appendChild(drawer);
        isOpen = typeof next === 'boolean' ? next : !isOpen;
        drawer.classList.toggle('is-open', isOpen);
        backdrop.classList.toggle('is-open', isOpen);
        btn.classList.toggle('is-open', isOpen);
        btn.setAttribute('aria-expanded', String(isOpen));
      }

      function onKeyDown(e) {
        if (e.key === 'Escape' && isOpen) {
          setOpen(false);
        }
      }

      // Delegated document click handler so host UI frameworks re-rendering topbar or welcome screen never break clicks
      function onDocumentClick(e) {
        const target = e.target;
        if (!target || !target.closest) return;

        const aynTrigger = target.closest('.ayn-cust-btn');
        if (aynTrigger) {
          e.preventDefault();
          e.stopPropagation();
          setOpen();
          return;
        }

        const skinTrigger = target.closest('[data-skin-opt]');
        if (skinTrigger) {
          e.preventDefault();
          e.stopPropagation();
          AynAppearanceStore.update({ theme: skinTrigger.dataset.skinOpt });
          return;
        }
      }

      document.addEventListener('click', onDocumentClick, true);
      drawer.querySelector('.ayn-cust-close').addEventListener('click', () => setOpen(false));
      backdrop.addEventListener('click', () => setOpen(false));
      globalScope.addEventListener('keydown', onKeyDown);

      function syncUI(cfg) {
        const activeTheme = cfg.theme === 'dark' ? 'dark' : 'light';
        drawer.querySelector('[data-role="themeTag"]').textContent = activeTheme === 'dark' ? 'Dark' : 'Light';
        drawer.querySelector('[data-role="shapeTag"]').textContent = SHAPE_LABELS[cfg.shape] || 'Square';
        drawer.querySelector('[data-role="presetTag"]').textContent = (AYN_PRESETS[cfg.preset] || AYN_PRESETS.lunar_silver).name;

        document.querySelectorAll('[data-skin-opt]').forEach(el => {
          el.classList.toggle('is-active', el.dataset.skinOpt === activeTheme);
        });
        drawer.querySelectorAll('[data-theme-opt]').forEach(el => {
          el.classList.toggle('is-active', el.dataset.themeOpt === activeTheme);
        });
        drawer.querySelectorAll('[data-shape]').forEach(el => {
          el.classList.toggle('is-active', el.dataset.shape === cfg.shape);
        });
        drawer.querySelectorAll('[data-preset]').forEach(el => {
          el.classList.toggle('is-active', el.dataset.preset === cfg.preset);
        });
        drawer.querySelectorAll('[data-alien-only]').forEach(el => {
          el.style.opacity = cfg.shape === 'alien' ? '1' : '0.45';
        });

        const formats = {
          faceZoom: v => `${Number(v).toFixed(2)}×`,
          eyeTilt: v => `${Math.round(Number(v))}°`,
          faceGlow: v => Number(v).toFixed(2),
          innerGlow: v => Number(v).toFixed(2),
          breathAmp: v => Number(v).toFixed(2),
          goldDuration: v => `${Number(v).toFixed(1)}s`,
          taper: v => Number(v).toFixed(2),
          elongation: v => Number(v).toFixed(2)
        };

        Object.keys(formats).forEach(key => {
          const input = drawer.querySelector(`input[data-key="${key}"]`);
          const valEl = drawer.querySelector(`[data-val="${key}"]`);
          if (input) input.value = cfg[key];
          if (valEl) valEl.textContent = formats[key](cfg[key]);
        });
      }

      drawer.querySelectorAll('[data-theme-opt]').forEach(el => {
        el.addEventListener('click', () => AynAppearanceStore.update({ theme: el.dataset.themeOpt }));
      });
      drawer.querySelectorAll('[data-shape]').forEach(el => {
        el.addEventListener('click', () => AynAppearanceStore.update({ shape: el.dataset.shape }));
      });
      drawer.querySelectorAll('[data-preset]').forEach(el => {
        el.addEventListener('click', () => AynAppearanceStore.update({ preset: el.dataset.preset }));
      });
      drawer.querySelector('[data-action="previewGold"]').addEventListener('click', () => {
        if (opts.orb && typeof opts.orb.replayGoldArch === 'function') {
          opts.orb.replayGoldArch();
          showToast('Replaying golden arch progress');
        }
      });
      drawer.querySelectorAll('input[data-key]').forEach(input => {
        input.addEventListener('input', e => {
          const key = input.dataset.key;
          const val = key === 'eyeTilt' ? parseInt(e.target.value, 10) : parseFloat(e.target.value);
          AynAppearanceStore.update({ [key]: val });
        });
      });

      drawer.querySelector('[data-action="reset"]').addEventListener('click', () => {
        AynAppearanceStore.reset();
        showToast('Reset to default (Lunar Silver · Square)');
      });

      drawer.querySelector('[data-action="copy"]').addEventListener('click', () => {
        const json = AynAppearanceStore.exportJSON(opts.orb ? opts.orb.workMode : false);
        const ta = document.createElement('textarea');
        ta.value = json;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          showToast('Copied Ayn appearance JSON');
        } catch (err) {
          showToast('Copy failed — check browser permissions');
        }
        ta.remove();
      });

      // Observe DOM mutations so Welcome Skin Selector & Ayn controls persist even if host app re-renders
      let domObserver = null;
      if (typeof MutationObserver !== 'undefined') {
        domObserver = new MutationObserver(() => {
          injectWelcomeSkinSelector();
          if (!btn.isConnected) {
            const nextTop = document.querySelector('.top-bar .top-actions, .top-bar .right, .topbar .actions, .top-bar, .topbar, header');
            if (nextTop) {
              nextTop.appendChild(skinSwitch);
              nextTop.appendChild(btn);
            } else {
              if (!floatingWrap) {
                floatingWrap = document.createElement('div');
                floatingWrap.className = 'ayn-cust-floating-wrap';
                floatingWrap.style.zIndex = '2147483640';
              }
              floatingWrap.appendChild(skinSwitch);
              floatingWrap.appendChild(btn);
              if (!floatingWrap.isConnected) document.body.appendChild(floatingWrap);
            }
          }
        });
        domObserver.observe(document.body, { childList: true, subtree: true });
      }

      const unsub = AynAppearanceStore.subscribe(syncUI);
      injectWelcomeSkinSelector();
      syncUI(AynAppearanceStore.get());

      const instance = {
        open: () => setOpen(true),
        close: () => setOpen(false),
        toggle: () => setOpen(),
        destroy: () => {
          unsub();
          if (domObserver) domObserver.disconnect();
          miniOrb.destroy();
          clearTimeout(toastTimer);
          document.removeEventListener('click', onDocumentClick, true);
          globalScope.removeEventListener('keydown', onKeyDown);
          btn.remove();
          skinSwitch.remove();
          document.querySelectorAll('.ayn-welcome-skin-bar').forEach(el => el.remove());
          if (floatingWrap) floatingWrap.remove();
          backdrop.remove();
          drawer.remove();
          toast.remove();
          if (AynCustomizer._activeInstance === instance) {
            AynCustomizer._activeInstance = null;
          }
        }
      };

      this._activeInstance = instance;
      return instance;
    }
  };

  /* ==========================================================================
   * 7. Exports (Browser Global + CommonJS)
   * ========================================================================== */
  globalScope.AynOrbRenderer = AynOrbRenderer;
  globalScope.AynAppearanceStore = AynAppearanceStore;
  globalScope.AynCustomizer = AynCustomizer;
  globalScope.AYN_PRESETS = AYN_PRESETS;
  globalScope.AYN_DEFAULT_APPEARANCE = AYN_DEFAULT_APPEARANCE;
  globalScope.AYN_LIGHT_THEME_CSS = AYN_LIGHT_THEME_CSS;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      AynOrbRenderer,
      AynAppearanceStore,
      AynCustomizer,
      AYN_PRESETS,
      AYN_DEFAULT_APPEARANCE,
      AYN_LIGHT_THEME_CSS
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);