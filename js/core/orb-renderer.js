/**
 * ============================================================================
 * Ayn · 2D Face Close-Up Orb Renderer, Light/Dark Skin & Appearance Customizer
 * ============================================================================
 * Drop-in replacement for js/core/orb-renderer.js:
 * 1. Pure valid JavaScript with full AynOrbRenderer compatibility
 *    (state, setState, muted, setMuted, workMode, setWorkMode, setHover, pet,
 *    setGaze, celebrate, setLevel, updateLevel, replayGoldArch, resize, start,
 *    stop, destroy).
 * 2. Symmetric Light & Dark Skin overrides (with Ultra Expansive dark center
 *    spotlight) across main stage, welcome screen, workbench tabs, and footer.
 * 3. Option A Grouped Islands top-right menu (Work Tools | Personal Controls),
 *    full-width edge-to-edge welcome footer border, unified top-left / chat
 *    history / workbench logo & favicon live sync, Classic Green Orb option,
 *    and Ayn customizer drawer.
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  /* ==========================================================================
   * 1. Constants, Default Config & 8 Dual-Theme Palettes
   * ========================================================================== */
  const STORAGE_KEY = 'ayn_appearance_config_v4';

  const SHAPE_LABELS = {
    minimal: 'Minimal Mark',
    pixel:   'Cyber Pixel',
    square:  'Square',
    alien:   'Alien Cone',
    circle:  'Circle',
    cloud:   'Cloud',
    classic: 'Classic Green Orb'
  };

  const AYN_PRESETS = {
    lunar_silver: {
      name: 'Lunar Silver',
      desc: 'Silver · Mint',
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
      desc: 'Default · Lavender Pearl',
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
      desc: 'Warm Ivory · Jade',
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
    theme: 'mono',
    shape: 'minimal',
    preset: 'twilight_violet',
    faceZoom: 0.90,
    taper: 0.34,
    elongation: 1.14,
    eyeTilt: 22,
    innerGlow: 0.85,
    breathAmp: 1.00,
    faceGlow: 1.00,
    goldDuration: 0.6
  };

  /* ==========================================================================
   * 2. Symmetric Light & Dark Skin CSS + Option A Islands + Customizer Styles
   * ========================================================================== */
  const AYN_LIGHT_THEME_CSS = `
    :root {
      --ayn-bg-0: #F5F9F8;
      --ayn-bg-1: #E7F0EE;
      --ayn-bg-halo: rgba(20, 156, 140, 0.10);
      --ayn-topbar-bg: rgba(255, 255, 255, 0.85);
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
      --ayn-shadow-card: 0 20px 50px rgba(16, 36, 32, 0.10), 0 2px 8px rgba(16, 36, 32, 0.04);
      --ayn-shadow-pill: 0 3px 12px rgba(16, 36, 32, 0.06);
    }

    [data-theme="dark"] {
      --ayn-bg-0: #091016;
      --ayn-bg-1: #060A0F;
      --ayn-bg-halo: rgba(218, 232, 228, 0.44);
      --ayn-bg-halo-mid: rgba(140, 168, 165, 0.255);
      --ayn-bg-halo-outer: rgba(62, 88, 92, 0.123);
      --ayn-topbar-bg: rgba(9, 16, 21, 0.78);
      --ayn-panel-bg: rgba(14, 23, 30, 0.96);
      --ayn-panel-soft: rgba(21, 34, 43, 0.88);
      --ayn-border: rgba(255, 255, 255, 0.11);
      --ayn-border-strong: rgba(56, 204, 184, 0.45);
      --ayn-text-primary: #EDF6F4;
      --ayn-text-secondary: #9BB5B0;
      --ayn-text-muted: #76938E;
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
      --ayn-shadow-card: 0 24px 60px rgba(0, 0, 0, 0.56);
      --ayn-shadow-pill: 0 6px 20px rgba(0, 0, 0, 0.30);
    }

    /* Strip legacy saturate(2.5) filter from Ayn orb canvases */
    canvas[data-ayn-orb="true"] {
      filter: none !important;
      -webkit-filter: none !important;
    }

    /* Unified synced brand logos across Chat History, Workbench & Modals */
    img.ayn-synced-logo-img,
    img[data-ayn-synced-logo="img"] {
      display: inline-block !important;
      object-fit: contain !important;
      vertical-align: middle !important;
      flex-shrink: 0 !important;
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      filter: none !important;
      -webkit-filter: none !important;
    }

    .ayn-avatar-host-clean {
      background: transparent !important;
      background-image: none !important;
      border-color: transparent !important;
      box-shadow: none !important;
    }

    /* Light Skin overrides across main screen, welcome screen & footer */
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
    html[data-theme="light"] #welcome-screen,
    html[data-theme="light"] #welcomeScreen,
    html[data-theme="light"] [data-ayn-welcome-root="true"] {
      background-color: rgba(245, 249, 248, 0.98) !important;
      background-image:
        radial-gradient(circle at 50% 35%, rgba(20, 156, 140, 0.12) 0%, transparent 55%),
        linear-gradient(180deg, #F5F9F8 0%, #E7F0EE 100%) !important;
      color: var(--ayn-text-primary) !important;
    }

    html[data-theme="light"] .welcome-card,
    html[data-theme="light"] .welcome-content,
    html[data-theme="light"] .onboarding-card {
      background: transparent !important;
      background-color: transparent !important;
      border-color: transparent !important;
      box-shadow: none !important;
      color: var(--ayn-text-primary) !important;
      max-width: min(780px, 94vw) !important;
      overflow: visible !important;
    }

    html[data-theme="light"] .modal-card,
    html[data-theme="light"] .dialog-card {
      background-color: var(--ayn-panel-bg) !important;
      border-color: var(--ayn-border) !important;
      color: var(--ayn-text-primary) !important;
    }

    /* Light Mode Workbench Tabs: unmistakable hover & active contrast */
    html[data-theme="light"] [role="tab"],
    html[data-theme="light"] [data-tab],
    html[data-theme="light"] [data-wb-tab],
    html[data-theme="light"] .workbench-tab,
    html[data-theme="light"] .workspace-tab,
    html[data-theme="light"] .wb-tab,
    html[data-theme="light"] .panel-tab,
    html[data-theme="light"] .tab-btn,
    html[data-theme="light"] .tab-item,
    html[data-theme="light"] .tabs > button,
    html[data-theme="light"] .wb-tabs > button,
    html[data-theme="light"] .workbench-tabs > button,
    html[data-theme="light"] .tab-bar > button,
    html[data-theme="light"] .tab-nav > button,
    html[data-theme="light"] .tab-list > button {
      color: #415B56 !important;
      background-color: transparent !important;
      border-color: transparent !important;
      transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease !important;
    }

    html[data-theme="light"] [role="tab"]:hover,
    html[data-theme="light"] [data-tab]:hover,
    html[data-theme="light"] [data-wb-tab]:hover,
    html[data-theme="light"] .workbench-tab:hover,
    html[data-theme="light"] .workspace-tab:hover,
    html[data-theme="light"] .wb-tab:hover,
    html[data-theme="light"] .panel-tab:hover,
    html[data-theme="light"] .tab-btn:hover,
    html[data-theme="light"] .tab-item:hover,
    html[data-theme="light"] .tabs > button:hover,
    html[data-theme="light"] .wb-tabs > button:hover,
    html[data-theme="light"] .workbench-tabs > button:hover,
    html[data-theme="light"] .tab-bar > button:hover,
    html[data-theme="light"] .tab-nav > button:hover,
    html[data-theme="light"] .tab-list > button:hover {
      background-color: #D2EDE5 !important;
      color: #074438 !important;
      border-color: #7AC2B6 !important;
    }

    html[data-theme="light"] [role="tab"][aria-selected="true"],
    html[data-theme="light"] [role="tab"].active,
    html[data-theme="light"] [role="tab"].is-active,
    html[data-theme="light"] [data-tab].active,
    html[data-theme="light"] [data-tab].is-active,
    html[data-theme="light"] [data-tab][aria-selected="true"],
    html[data-theme="light"] [data-wb-tab].active,
    html[data-theme="light"] [data-wb-tab].is-active,
    html[data-theme="light"] [data-wb-tab][aria-selected="true"],
    html[data-theme="light"] .workbench-tab.active,
    html[data-theme="light"] .workbench-tab.is-active,
    html[data-theme="light"] .workspace-tab.active,
    html[data-theme="light"] .workspace-tab.is-active,
    html[data-theme="light"] .wb-tab.active,
    html[data-theme="light"] .wb-tab.is-active,
    html[data-theme="light"] .panel-tab.active,
    html[data-theme="light"] .panel-tab.is-active,
    html[data-theme="light"] .tab-btn.active,
    html[data-theme="light"] .tab-btn.is-active,
    html[data-theme="light"] .tab-item.active,
    html[data-theme="light"] .tab-item.is-active,
    html[data-theme="light"] .tabs > button.active,
    html[data-theme="light"] .tabs > button.is-active,
    html[data-theme="light"] .wb-tabs > button.active,
    html[data-theme="light"] .wb-tabs > button.is-active,
    html[data-theme="light"] .workbench-tabs > button.active,
    html[data-theme="light"] .workbench-tabs > button.is-active,
    html[data-theme="light"] .tab-bar > button.active,
    html[data-theme="light"] .tab-bar > button.is-active,
    html[data-theme="light"] .tab-nav > button.active,
    html[data-theme="light"] .tab-nav > button.is-active,
    html[data-theme="light"] .tab-list > button.active,
    html[data-theme="light"] .tab-list > button.is-active {
      background-color: #0C6E5C !important;
      color: #FFFFFF !important;
      border-color: #0C6E5C !important;
      font-weight: 600 !important;
      box-shadow: 0 2px 10px rgba(12, 110, 92, 0.24) !important;
    }

    html[data-theme="light"] [role="tab"][aria-selected="true"] *,
    html[data-theme="light"] [data-tab].active *,
    html[data-theme="light"] [data-tab].is-active *,
    html[data-theme="light"] [data-wb-tab].active *,
    html[data-theme="light"] [data-wb-tab].is-active *,
    html[data-theme="light"] .workbench-tab.active *,
    html[data-theme="light"] .workbench-tab.is-active *,
    html[data-theme="light"] .workspace-tab.active *,
    html[data-theme="light"] .workspace-tab.is-active *,
    html[data-theme="light"] .wb-tab.active *,
    html[data-theme="light"] .wb-tab.is-active *,
    html[data-theme="light"] .wb-tabs > button.active *,
    html[data-theme="light"] .workbench-tabs > button.active *,
    html[data-theme="light"] .tab-btn.active *,
    html[data-theme="light"] .tab-btn.is-active *,
    html[data-theme="light"] .tab-item.active *,
    html[data-theme="light"] .tab-item.is-active * {
      color: #FFFFFF !important;
    }

    /* Dark Skin overrides with Ultra Expansive center spotlight */
    html[data-theme="dark"] {
      color-scheme: dark;
      --bg: #091016;
      --bg-0: #091016;
      --bg-1: #060A0F;
      --surface: rgba(14, 23, 30, 0.92);
      --panel: rgba(14, 23, 30, 0.96);
      --topbar: rgba(9, 16, 21, 0.78);
      --border: rgba(255, 255, 255, 0.11);
      --text: #EDF6F4;
      --text-primary: #EDF6F4;
      --text-secondary: #9BB5B0;
      --text-muted: #76938E;
      --accent: #2DD4BF;
    }

    html[data-theme="dark"],
    html[data-theme="dark"] body {
      background-color: var(--ayn-bg-0) !important;
      background-image:
        radial-gradient(ellipse 88% 79% at 50% 45%, var(--ayn-bg-halo) 0%, var(--ayn-bg-halo-mid) 26%, var(--ayn-bg-halo-outer) 50%, transparent 98%),
        radial-gradient(circle at 50% 45%, rgba(167, 243, 208, 0.15) 0%, transparent 38%),
        linear-gradient(180deg, #0b1319 0%, var(--ayn-bg-1) 100%) !important;
      color: var(--ayn-text-primary) !important;
    }

    html[data-theme="dark"] .top-bar,
    html[data-theme="dark"] .topbar,
    html[data-theme="dark"] header {
      background-color: var(--ayn-topbar-bg) !important;
      border-color: var(--ayn-border) !important;
      color: var(--ayn-text-primary) !important;
    }

    html[data-theme="dark"] .welcome-screen,
    html[data-theme="dark"] .welcome-overlay,
    html[data-theme="dark"] .onboarding-screen,
    html[data-theme="dark"] #welcome-screen,
    html[data-theme="dark"] #welcomeScreen,
    html[data-theme="dark"] [data-ayn-welcome-root="true"] {
      background-color: #091016 !important;
      background-image:
        radial-gradient(ellipse 88% 79% at 50% 42%, rgba(218, 232, 228, 0.42) 0%, rgba(140, 168, 165, 0.24) 26%, rgba(62, 88, 92, 0.115) 50%, transparent 98%),
        radial-gradient(circle at 50% 42%, rgba(167, 243, 208, 0.14) 0%, transparent 38%),
        linear-gradient(180deg, #0b1319 0%, #060a0f 100%) !important;
      color: var(--ayn-text-primary) !important;
    }

    html[data-theme="dark"] .welcome-card,
    html[data-theme="dark"] .welcome-content,
    html[data-theme="dark"] .onboarding-card {
      background: transparent !important;
      background-color: transparent !important;
      border-color: transparent !important;
      box-shadow: none !important;
      color: var(--ayn-text-primary) !important;
      max-width: min(780px, 94vw) !important;
      overflow: visible !important;
    }

    html[data-theme="dark"] [data-ayn-welcome-root="true"] h1,
    html[data-theme="dark"] [data-ayn-welcome-root="true"] h2,
    html[data-theme="dark"] [data-ayn-welcome-root="true"] h3,
    html[data-theme="dark"] [data-ayn-welcome-root="true"] .welcome-title {
      color: #EDF6F4 !important;
    }

    /* Single-line welcome headline: subtle smaller prefix + prominent "the Friend AYN" */
    [data-ayn-headline="v2"] {
      display: inline-flex !important;
      align-items: baseline !important;
      justify-content: center !important;
      flex-wrap: nowrap !important;
      white-space: nowrap !important;
      gap: 0.34em !important;
      max-width: 94vw !important;
      width: auto !important;
      font-size: clamp(20px, 3.1vw, 38px) !important;
      line-height: 1.2 !important;
      letter-spacing: -0.01em !important;
    }

    .ayn-headline-prefix {
      font-size: 0.56em !important;
      font-weight: 500 !important;
      color: var(--ayn-text-secondary) !important;
      opacity: 0.84;
      letter-spacing: 0.01em;
    }

    .ayn-headline-main {
      font-size: 1em !important;
      font-weight: 700 !important;
      color: var(--ayn-text-primary) !important;
    }

    .ayn-headline-brand {
      color: var(--ayn-accent) !important;
      font-weight: 800 !important;
      letter-spacing: 0.06em !important;
    }

    html[data-theme="dark"] [data-ayn-welcome-root="true"] p,
    html[data-theme="dark"] [data-ayn-welcome-root="true"] .welcome-subtitle {
      color: #9BB5B0 !important;
    }

    html[data-theme="dark"] [data-ayn-welcome-lang="true"] {
      background-color: rgba(18, 30, 39, 0.90) !important;
      border-color: rgba(255, 255, 255, 0.14) !important;
      color: #EDF6F4 !important;
    }

    html[data-theme="light"] [data-ayn-welcome-lang="true"] {
      background-color: #FFFFFF !important;
      border-color: var(--ayn-border) !important;
      color: var(--ayn-text-primary) !important;
    }

    /* Unified Bottom Legal / Support Footer Styling (Full-Width Closed Top Border) */
    [data-ayn-footer="true"] {
      background: transparent !important;
      background-color: transparent !important;
      box-shadow: none !important;
      box-sizing: border-box !important;
      pointer-events: auto !important;
      transition: border-color 0.25s ease, color 0.25s ease !important;
    }

    [data-ayn-footer="true"][data-ayn-footer-pos="edge"] {
      left: 0 !important;
      right: 0 !important;
      width: 100% !important;
      max-width: none !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      padding-left: 24px !important;
      padding-right: 24px !important;
      z-index: 30 !important;
    }

    [data-ayn-footer="true"][data-ayn-footer-pos="flow"] {
      position: relative !important;
      z-index: 30 !important;
      width: 100vw !important;
      max-width: 100vw !important;
      margin-left: calc(50% - 50vw) !important;
      margin-right: calc(50% - 50vw) !important;
      padding-left: 24px !important;
      padding-right: 24px !important;
    }

    [data-ayn-footer="true"] a,
    [data-ayn-footer="true"] button {
      pointer-events: auto !important;
      cursor: pointer !important;
      position: relative;
      z-index: 2;
    }

    html[data-theme="light"] [data-ayn-footer="true"] {
      border-top-color: var(--ayn-border) !important;
      color: var(--ayn-text-muted) !important;
    }

    html[data-theme="light"] [data-ayn-footer="true"] a {
      color: var(--ayn-text-secondary) !important;
    }

    html[data-theme="light"] [data-ayn-footer="true"] a:hover {
      color: var(--ayn-accent) !important;
    }

    html[data-theme="dark"] [data-ayn-footer="true"] {
      border-top-color: rgba(255, 255, 255, 0.10) !important;
      color: #8BA5A0 !important;
    }

    html[data-theme="dark"] [data-ayn-footer="true"] a {
      color: #A8C2BC !important;
    }

    html[data-theme="dark"] [data-ayn-footer="true"] a:hover {
      color: var(--ayn-accent) !important;
    }

    /* Icon-only "More" button */
    [data-ayn-more-icon="true"] {
      width: 34px !important;
      height: 34px !important;
      min-width: 34px !important;
      padding: 0 !important;
      border-radius: 999px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 0 !important;
      line-height: 1 !important;
    }

    /* Option A: Top-Right Grouped Islands (Work Tools | Personal Controls) */
    .ayn-topbar-island {
      display: inline-flex !important;
      align-items: center !important;
      padding: 3px !important;
      gap: 4px !important;
      border-radius: 999px !important;
      overflow: visible !important;
      flex-shrink: 0 !important;
      transition: background-color 0.2s ease, border-color 0.2s ease !important;
    }

    .ayn-topbar-island-work {
      margin-right: 12px !important;
    }

    html[data-theme="dark"] .ayn-topbar-island {
      background: rgba(255, 255, 255, 0.048) !important;
      border: 1px solid rgba(255, 255, 255, 0.11) !important;
    }

    html[data-theme="light"] .ayn-topbar-island {
      background: #EEF4F2 !important;
      border: 1px solid #D5E2DF !important;
    }

    .ayn-topbar-island-divider {
      width: 1px !important;
      height: 18px !important;
      margin: 0 2px !important;
      flex-shrink: 0 !important;
      pointer-events: none !important;
    }

    html[data-theme="dark"] .ayn-topbar-island-divider {
      background: rgba(255, 255, 255, 0.12) !important;
    }

    html[data-theme="light"] .ayn-topbar-island-divider {
      background: #CBDAD6 !important;
    }

    .ayn-topbar-island > button:not(.ayn-cust-btn):not([data-ayn-more-icon="true"]),
    .ayn-topbar-island > * > button:not(.ayn-cust-btn):not([data-ayn-more-icon="true"]):not([role="menuitem"]) {
      height: 34px !important;
      padding: 0 14px !important;
      border-radius: 999px !important;
      border: 1px solid transparent !important;
      background: transparent !important;
      box-shadow: none !important;
      transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease !important;
    }

    html[data-theme="dark"] .ayn-topbar-island > button:not(.ayn-cust-btn):not([data-ayn-more-icon="true"]):hover,
    html[data-theme="dark"] .ayn-topbar-island > * > button:not(.ayn-cust-btn):not([data-ayn-more-icon="true"]):not([role="menuitem"]):hover {
      background: rgba(255, 255, 255, 0.095) !important;
      color: #FFFFFF !important;
    }

    html[data-theme="light"] .ayn-topbar-island > button:not(.ayn-cust-btn):not([data-ayn-more-icon="true"]):hover,
    html[data-theme="light"] .ayn-topbar-island > * > button:not(.ayn-cust-btn):not([data-ayn-more-icon="true"]):not([role="menuitem"]):hover {
      background: #FFFFFF !important;
      color: #0C6E5C !important;
      box-shadow: 0 1px 4px rgba(16, 36, 32, 0.08) !important;
    }

    .ayn-topbar-island [data-ayn-more-icon="true"] {
      border: 1px solid transparent !important;
      background: transparent !important;
      box-shadow: none !important;
    }

    html[data-theme="dark"] .ayn-topbar-island [data-ayn-more-icon="true"]:hover {
      background: rgba(255, 255, 255, 0.095) !important;
      color: #FFFFFF !important;
    }

    html[data-theme="light"] .ayn-topbar-island [data-ayn-more-icon="true"]:hover {
      background: #FFFFFF !important;
      color: #0C6E5C !important;
      box-shadow: 0 1px 4px rgba(16, 36, 32, 0.08) !important;
    }

    .ayn-topbar-island .ayn-cust-btn {
      height: 34px !important;
      min-width: max-content !important;
      width: auto !important;
      padding: 0 14px !important;
      box-shadow: none !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 6px !important;
      overflow: visible !important;
      flex-shrink: 0 !important;
    }
    .ayn-cust-btn > span,
    .ayn-cust-btn > svg {
      display: inline-flex !important;
      opacity: 1 !important;
      visibility: visible !important;
      flex-shrink: 0 !important;
    }

    html[data-theme="dark"] .ayn-topbar-island .ayn-cust-btn {
      background: rgba(45, 212, 191, 0.14) !important;
      border-color: rgba(45, 212, 191, 0.28) !important;
      color: #99F6E4 !important;
    }

    html[data-theme="dark"] .ayn-topbar-island .ayn-cust-btn:hover {
      background: rgba(45, 212, 191, 0.22) !important;
    }

    html[data-theme="light"] .ayn-topbar-island .ayn-cust-btn {
      background: #FFFFFF !important;
      border-color: #9ED3C7 !important;
      color: #0C6E5C !important;
      box-shadow: 0 2px 6px rgba(12, 110, 92, 0.10) !important;
    }

    html[data-theme="light"] .ayn-topbar-island .ayn-cust-btn:hover {
      background: #DCF2ED !important;
    }

    /* Unified Icon Close buttons */
    [data-ayn-close-icon="true"] {
      width: 30px !important;
      height: 30px !important;
      min-width: 30px !important;
      padding: 0 !important;
      border-radius: 999px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      line-height: 1 !important;
      transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease !important;
    }

    html[data-theme="light"] [data-ayn-close-icon="true"]:hover {
      background-color: #E2EFEA !important;
      color: #0C6E5C !important;
    }

    html[data-theme="dark"] [data-ayn-close-icon="true"]:hover {
      background-color: rgba(255, 255, 255, 0.12) !important;
      color: #EDF6F4 !important;
    }

    .ayn-icon-skin-btn {
      width: 26px;
      height: 26px;
      border-radius: 999px;
      border: none;
      background: transparent;
      color: var(--ayn-text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: all 0.15s ease;
      padding: 0;
    }

    .ayn-icon-skin-btn:hover {
      color: var(--ayn-text-primary);
    }

    .ayn-icon-skin-btn.is-active {
      background: var(--ayn-accent);
      color: #FFFFFF;
    }

    [data-theme="dark"] .ayn-icon-skin-btn.is-active {
      color: #041F1A;
    }

    /* Welcome Screen Top-Right Corner Skin Switcher (next to Language Selector) */
    .ayn-welcome-corner-skin {
      position: absolute;
      top: 18px;
      right: 124px;
      z-index: 25;
      display: inline-flex;
      align-items: center;
      padding: 2px;
      height: 32px;
      border-radius: 999px;
      background: var(--ayn-chip-bg);
      border: 1px solid var(--ayn-border);
      box-shadow: var(--ayn-shadow-pill);
      gap: 2px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
    }

    [data-theme="dark"] .ayn-welcome-corner-skin {
      background: rgba(18, 30, 39, 0.90);
      border-color: rgba(255, 255, 255, 0.14);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
    }

    .ayn-welcome-corner-skin .ayn-icon-skin-btn {
      width: 26px;
      height: 26px;
    }

    /* "Ayn" Trigger Button */
    .ayn-cust-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 34px;
      padding: 0 13px;
      box-sizing: border-box;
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
      line-height: 1;
      white-space: nowrap;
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
      position: fixed !important;
      top: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: min(388px, 100vw) !important;
      max-width: 100vw !important;
      height: 100dvh !important;
      display: flex !important;
      flex-direction: column !important;
      background: var(--ayn-panel-bg) !important;
      border-left: 1px solid var(--ayn-border) !important;
      box-shadow: var(--ayn-shadow-card) !important;
      color: var(--ayn-text-primary) !important;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      transform: translateX(102%) !important;
      visibility: hidden !important;
      pointer-events: none !important;
      transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.28s ease !important;
      z-index: 2147483646 !important;
      overflow: hidden !important;
    }

    .ayn-cust-drawer.is-open {
      transform: translateX(0) !important;
      visibility: visible !important;
      pointer-events: auto !important;
    }

    .ayn-cust-backdrop.is-open {
      opacity: 1 !important;
      pointer-events: auto !important;
      visibility: visible !important;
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
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
    }

    .ayn-cust-pill-classic {
      grid-column: span 2;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }

    .ayn-classic-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      background: radial-gradient(circle at 35% 32%, #d1fae5 0%, #34d399 48%, #0f513d 100%);
      border: 1px solid rgba(167, 243, 208, 0.75);
      flex-shrink: 0;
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

    /* Ink Monochrome ([data-theme="mono"]) harmonization for orb-renderer injected styles */
    [data-theme="mono"] {
      --ayn-bg-0: #F8F8F8;
      --ayn-bg-1: #EFEFEF;
      --ayn-bg-halo: rgba(0, 0, 0, 0.03);
      --ayn-topbar-bg: rgba(255, 255, 255, 0.94);
      --ayn-panel-bg: #FFFFFF;
      --ayn-panel-soft: #F5F5F5;
      --ayn-border: rgba(0, 0, 0, 0.14);
      --ayn-border-strong: rgba(0, 0, 0, 0.36);
      --ayn-text-primary: #0A0A0A;
      --ayn-text-secondary: #3A3A3A;
      --ayn-text-muted: #666666;
      --ayn-accent: #0A0A0A;
      --ayn-accent-hover: #262626;
      --ayn-accent-soft: rgba(0, 0, 0, 0.07);
      --ayn-accent-text: #0A0A0A;
      --ayn-gold: #D97706;
      --ayn-gold-soft: #FEF3C7;
      --ayn-gold-border: #F59E0B;
      --ayn-gold-text: #92400E;
      --ayn-chip-bg: #FFFFFF;
      --ayn-chip-hover: #EFEFEF;
      --ayn-shadow-card: 0 18px 46px rgba(0, 0, 0, 0.10), 0 2px 8px rgba(0, 0, 0, 0.04);
      --ayn-shadow-pill: 0 2px 10px rgba(0, 0, 0, 0.06);
    }

    html[data-theme="mono"],
    html[data-theme="mono"] body {
      background-color: #F8F8F8 !important;
      background-image: none !important;
      color: #0A0A0A !important;
    }

    html[data-theme="mono"] .top-bar,
    html[data-theme="mono"] .topbar,
    html[data-theme="mono"] header {
      background-color: rgba(255, 255, 255, 0.94) !important;
      border-color: rgba(0, 0, 0, 0.12) !important;
      color: #0A0A0A !important;
    }

    html[data-theme="mono"] .ayn-topbar-island {
      background: #F1F1F1 !important;
      border: 1px solid rgba(0, 0, 0, 0.14) !important;
    }

    html[data-theme="mono"] .ayn-topbar-island-divider {
      background: rgba(0, 0, 0, 0.14) !important;
    }

    html[data-theme="mono"] .ayn-topbar-island > button:not(.ayn-cust-btn):not([data-ayn-more-icon="true"]):hover,
    html[data-theme="mono"] .ayn-topbar-island > * > button:not(.ayn-cust-btn):not([data-ayn-more-icon="true"]):not([role="menuitem"]):hover,
    html[data-theme="mono"] .ayn-topbar-island [data-ayn-more-icon="true"]:hover {
      background: #FFFFFF !important;
      color: #0A0A0A !important;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08) !important;
    }

    html[data-theme="mono"] .ayn-topbar-island .ayn-cust-btn {
      background: #FFFFFF !important;
      border-color: rgba(0, 0, 0, 0.22) !important;
      color: #0A0A0A !important;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.07) !important;
    }

    html[data-theme="mono"] .ayn-topbar-island .ayn-cust-btn:hover {
      background: #EAEAEA !important;
    }

    html[data-theme="mono"] .welcome-screen,
    html[data-theme="mono"] .welcome-overlay,
    html[data-theme="mono"] .onboarding-screen,
    html[data-theme="mono"] #welcome-screen,
    html[data-theme="mono"] #welcomeScreen,
    html[data-theme="mono"] [data-ayn-welcome-root="true"] {
      background-color: #F8F8F8 !important;
      background-image: none !important;
      color: #0A0A0A !important;
    }

    html[data-theme="mono"] [data-ayn-footer="true"] {
      border-top-color: rgba(0, 0, 0, 0.12) !important;
      color: #555555 !important;
    }

    html[data-theme="mono"] [data-ayn-footer="true"] a {
      color: #222222 !important;
    }

    html[data-theme="mono"] [data-ayn-close-icon="true"]:hover {
      background-color: #EBEBEB !important;
      color: #0A0A0A !important;
    }

  `;

  function ensureBaseStylesInjected() {
    if (typeof document === 'undefined' || !document.head) return;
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
  /* [theme-fix] 启动守卫：保护已存皮肤偏好，防止遗留代码在启动瞬间覆写 */
try {
  globalScope.__aynThemeBootGuardUntil = Date.now() + 4000;
  if (typeof document !== 'undefined') {
    var __extendGuard = function () { globalScope.__aynThemeBootGuardUntil = Date.now() + 1500; };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', __extendGuard, { once: true });
    globalScope.addEventListener('load', __extendGuard, { once: true });
  }
} catch (_) {}
const AynAppearanceStore = (function () {
    const listeners = new Set();
    let isProgrammaticSelectSync = false;

    function detectDomTheme() {
      if (typeof document === 'undefined') return 'mono';
      const htmlAttr = document.documentElement.getAttribute('data-theme');
      const bodyAttr = document.body && document.body.getAttribute('data-theme');
      const v = htmlAttr || bodyAttr;
      if (v === 'mono' || v === 'dark' || v === 'light') return v;
      return 'mono';
    }

    function applyThemeToDom(theme) {
      if (typeof document === 'undefined') return;
      const next = (theme === 'light' || theme === 'dark' || theme === 'mono') ? theme : 'mono';
      if (document.documentElement.getAttribute('data-theme') !== next) {
        document.documentElement.setAttribute('data-theme', next);
      }
      if (document.body && document.body.getAttribute('data-theme') !== next) {
        document.body.setAttribute('data-theme', next);
      }
      const selects = document.querySelectorAll('select');
      selects.forEach(sel => {
        const opts = Array.from(sel.options || []);
        const hasThemeOpts = opts.some(o => /浅色|暗黑|黑白|light|dark|mono/i.test(o.textContent || o.value));
        if (!hasThemeOpts) return;
        const targetOpt = opts.find(o => next === 'dark'
          ? /暗黑|深色|dark/i.test(o.textContent || o.value)
          : next === 'mono'
            ? /黑白|mono/i.test(o.textContent || o.value)
            : /浅色|亮色|light/i.test(o.textContent || o.value));
        if (next === 'mono' && !opts.some(o => o.value === 'mono')) {
          const monoOpt = document.createElement('option');
          monoOpt.value = 'mono';
          monoOpt.textContent = '纯黑白排版 (Mono)';
          sel.appendChild(monoOpt);
        }
        const resolvedOpt = next === 'mono'
          ? (Array.from(sel.options || []).find(o => o.value === 'mono') || targetOpt)
          : targetOpt;
        if (resolvedOpt && sel.value !== resolvedOpt.value) {
          isProgrammaticSelectSync = true;
          try {
            sel.value = resolvedOpt.value;
          } finally {
            isProgrammaticSelectSync = false;
          }
        }
      });
    }

    function loadInitial() {
      let saved = {};
      try {
        const pref = globalScope.localStorage && globalScope.localStorage.getItem('ayn_preferred_theme_v1');
        const raw = globalScope.localStorage && globalScope.localStorage.getItem(STORAGE_KEY);
        if (raw) saved = JSON.parse(raw) || {};
        if (pref === 'light' || pref === 'dark' || pref === 'mono') {
          saved.theme = pref;
        } else if (!saved.theme && globalScope.localStorage) {
          const stRaw = globalScope.localStorage.getItem('ayn_web_settings_v5');
          const stObj = stRaw ? JSON.parse(stRaw) : null;
          const stTh = stObj && (stObj.theme || stObj.themeSkin);
          if (stTh === 'light' || stTh === 'dark' || stTh === 'mono') {
            saved.theme = stTh;
          }
        }
      } catch (e) {
        // Ignore storage restrictions
      }
      const merged = Object.assign({}, AYN_DEFAULT_APPEARANCE, saved);
   if (merged.theme !== 'light' && merged.theme !== 'dark' && merged.theme !== 'mono') merged.theme = AYN_DEFAULT_APPEARANCE.theme;
      if (!AYN_PRESETS[merged.preset]) merged.preset = AYN_DEFAULT_APPEARANCE.preset;
      if (!SHAPE_LABELS[merged.shape]) merged.shape = AYN_DEFAULT_APPEARANCE.shape;
      applyThemeToDom(merged.theme);
      return merged;
    }

    let state = loadInitial();

    function persist() {
      try {
        if (globalScope.localStorage) {
          globalScope.localStorage.setItem('ayn_preferred_theme_v1', state.theme);
          globalScope.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
          const rawSettings = globalScope.localStorage.getItem('ayn_web_settings_v5');
          const parsedSettings = rawSettings ? (JSON.parse(rawSettings) || {}) : {};
          if (parsedSettings.theme !== state.theme) {
            parsedSettings.theme = state.theme;
            parsedSettings.themeSkin = state.theme;
            globalScope.localStorage.setItem('ayn_web_settings_v5', JSON.stringify(parsedSettings));
          }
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
        const rawHtmlTheme = document.documentElement.getAttribute('data-theme');
        if (rawHtmlTheme !== 'light' && rawHtmlTheme !== 'dark' && rawHtmlTheme !== 'mono') return;
        if (rawHtmlTheme !== state.theme) {
       if (globalScope.__aynThemeBootGuardUntil && Date.now() < globalScope.__aynThemeBootGuardUntil) {
         applyThemeToDom(state.theme);
         return;
       }
       state.theme = rawHtmlTheme;
          persist();
          emit();
        }
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
      const observeBody = () => {
        if (!document.body) return;
        applyThemeToDom(state.theme);
        observer.observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class'] });
      };
      if (document.body) {
        observeBody();
      } else {
        document.addEventListener('DOMContentLoaded', observeBody, { once: true });
      }
    }

    return {
      isSyncingSelect() {
        return isProgrammaticSelectSync;
      },
      get() {
        return Object.assign({}, state);
      },
      update(patch, shouldPersist = true) {
        if (!patch || typeof patch !== 'object') return state;
        Object.assign(state, patch);
        if (!AYN_PRESETS[state.preset]) state.preset = AYN_DEFAULT_APPEARANCE.preset;
        if (!SHAPE_LABELS[state.shape]) state.shape = AYN_DEFAULT_APPEARANCE.shape;
        if (typeof patch.theme === 'string') {
          state.theme = (patch.theme === 'light' || patch.theme === 'dark' || patch.theme === 'mono') ? patch.theme : 'mono';          applyThemeToDom(state.theme);
          if (typeof globalScope.syncAyuniFaviconAndSlots === 'function') {
            try { globalScope.syncAyuniFaviconAndSlots(); } catch (_) {}
          }
        }
        if (shouldPersist) persist();
        emit();
        return this.get();
      },
      reset() {
        state = Object.assign({}, AYN_DEFAULT_APPEARANCE);
        applyThemeToDom(state.theme);
        persist();
        emit();
        return this.get();
      },
      subscribe(fn) {
        if (typeof fn === 'function') listeners.add(fn);
        return () => listeners.delete(fn);
      },
      exportJSON(workMode = false) {
        const paletteObj = AYN_PRESETS[state.preset] || AYN_PRESETS.twilight_violet;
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
    if (!Array.isArray(rgb) || rgb.length < 3) return 'rgba(0, 0, 0, 0)';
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
      const resolvedCanvas = typeof canvas === 'string' && typeof document !== 'undefined'
        ? document.querySelector(canvas)
        : canvas;
      const hasOptionsAsSecondArg = getLevelFn && typeof getLevelFn === 'object' && !options;
      const opts = hasOptionsAsSecondArg ? getLevelFn : (options || {});

      this.canvas = resolvedCanvas;
      this.ctx = resolvedCanvas && resolvedCanvas.getContext ? resolvedCanvas.getContext('2d') : null;
      this.getLevel = typeof getLevelFn === 'function' ? getLevelFn : () => 0;
      const rect = resolvedCanvas && resolvedCanvas.getBoundingClientRect ? resolvedCanvas.getBoundingClientRect() : { width: 0, height: 0 };
      const inferredSize = Math.max(rect.width || 0, rect.height || 0, (resolvedCanvas && resolvedCanvas.clientWidth) || 0);
      this.isMini = typeof opts.isMini === 'boolean' ? opts.isMini : (inferredSize > 0 && inferredSize <= 64);
      this.fixedSize = opts.size || null;
      this.autoMountMenu = opts.autoMountMenu !== false;

      if (this.canvas && this.canvas.setAttribute) {
        this.canvas.setAttribute('data-ayn-orb', 'true');
      }
      ensureBaseStylesInjected();

      this._state = 'idle';
      this._workMode = false;
      this.muted = false;
      this._manualLevel = null;

      this.burstFlash = 0;
      this.archGoldProgress = 0;
      this.goldCompleteFlash = 0;
      this._forceGoldPreviewUntil = 0;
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

      if (!this.isMini && this.autoMountMenu && !AynCustomizer._activeInstance && typeof document !== 'undefined') {
        const mountOnceReady = () => {
          if (AynCustomizer._activeInstance) return;
          try {
            AynCustomizer.mount({ orb: this });
          } catch (err) {
            console.error('[AynCustomizer] mount error:', err);
          }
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

    setMuted(val) {
      this.muted = !!val;
    }

    setWorkMode(val) {
      this.workMode = !!val;
    }

    setTheme(theme) {
      if (theme === 'light' || theme === 'dark' || theme === 'mono') {
        AynAppearanceStore.update({ theme });
      }
    }

    setLevel(lv) {
      this._manualLevel = Math.max(0, Math.min(1, Number(lv) || 0));
    }

    updateLevel(lv) {
      this.setLevel(lv);
    }

    setHover(on) {
      const next = !!on;
      if (next && !this.hovering) this.jellyVel += 1.25;
      this.hovering = next;
    }

    pet(strength = 1.45) {
      this.jellyVel += strength;
      this.happyBoost = Math.max(this.happyBoost, 1.0);
    }

    setGaze(nx, ny) {
      this.targetGazeX = Math.max(-1, Math.min(1, Number(nx) || 0));
      this.targetGazeY = Math.max(-1, Math.min(1, Number(ny) || 0));
    }

    celebrate() {
      this.jellyVel += 1.65;
      this.happyBoost = Math.max(this.happyBoost, 1.3);
      this.burstFlash = Math.max(this.burstFlash, 0.65);
      const count = 6;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        this.sparkles.push({
          ang,
          dist: 1.10 + Math.random() * 0.14,
          speed: 0.42 + Math.random() * 0.24,
          size: 4.5 + Math.random() * 3.0,
          life: 0,
          maxLife: 0.95 + Math.random() * 0.35,
          warm: i % 2 === 1
        });
      }
    }

    replayGoldArch() {
      this.archGoldProgress = 0;
      this.burstFlash = Math.max(this.burstFlash, 0.50);
      this._forceGoldPreviewUntil = performance.now() + (Number(AynAppearanceStore.get().goldDuration) || 0.6) * 1000 + 800;
    }

    burst() {
      this.burstFlash = Math.max(this.burstFlash, 0.55);
    }

    flash() {
      this.burst();
    }

    resize() {
      if (!this.canvas || !this.ctx) return;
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
      if (this.rafId || !this.ctx) return this;
      const tick = (now) => {
        try {
          this.render(now * 0.001);
        } catch (err) {
          console.error('[AynOrbRenderer] render error:', err);
        }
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
      if (!this.ctx) return;
      const ctx = this.ctx;
      const size = this.logicalSize;
      const cfg = AynAppearanceStore.get();
      const isDark = cfg.theme === 'dark';
      const paletteObj = AYN_PRESETS[cfg.preset] || AYN_PRESETS.twilight_violet;
      const pal = isDark ? paletteObj.dark : paletteObj.light;

      const dt = Math.min(0.05, Math.max(0.001, t - this.lastT)) || 0.016;
      this._lastDt = dt;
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
      const isSessionLive = !this.isMini && typeof document !== 'undefined' && !!(document.body && document.body.classList.contains('is-session-live'));
      const isActiveState = (cur === 'thinking' || cur === 'speaking' || cur === 'listening' || cur === 'work');
      const effectiveMuted = this.muted && !isSessionLive && !isActiveState;
      w.mute      += ((effectiveMuted ? 1 : 0) - w.mute) * (1 - Math.exp(-dt * 5.5));

      if (isSessionLive && !this._prevSessionLive) {
        this.archGoldProgress = 0;
        this.burstFlash = Math.max(this.burstFlash || 0, 0.55);
      }
      this._prevSessionLive = isSessionLive;
      const wantWork = !this.isMini && (isSessionLive || cur === 'thinking' || (this.isHostInWorkMode() && !effectiveMuted));
      w.work += ((wantWork ? 1 : 0) - w.work) * (1 - Math.exp(-dt * 3.5));

      // Progress-bar fill for golden top arch
      const prevGold = this.archGoldProgress;
      const goldDur = Math.max(0.4, Number(cfg.goldDuration) || 0.6);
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

      const rawLv = this._manualLevel !== null ? this._manualLevel : this.getLevel(t);
      const lv = Math.min(1, Math.max(0, Number(rawLv) || 0));
      const u = size / 268;
      const liveAudio =
        w.listening * (0.16 + lv * 0.72) +
        w.speaking * (0.24 + 0.22 * Math.sin(t * 6.4));

      ctx.clearRect(0, 0, size, size);

      const activeShape = cfg.shape || 'minimal';
      if (activeShape === 'minimal') {
        this.renderMinimalMark(ctx, size, t, dt, cfg, isDark, lv, liveAudio, blinkVal, flash);
        return;
      }
      if (activeShape === 'pixel') {
        this.renderCyberPixelMark(ctx, size, t, dt, cfg, isDark, lv, liveAudio, blinkVal, flash);
        return;
      }
      if (activeShape === 'classic') {
        this.renderClassicGreenOrb(ctx, size, t, dt, cfg, isDark, lv, liveAudio, blinkVal, flash);
        return;
      }

      const floatY = this.isMini ? 0 : Math.sin(t * 1.45) * 3.6 * cfg.breathAmp * (1 - w.mute * 0.55) * u;
      const cx = size / 2;
      const cy = size / 2 + (this.isMini ? -0.3 : -2.5 * u + floatY);

      const breath = Math.sin(t * 1.65) * 0.022 * cfg.breathAmp * (1 - w.mute * 0.55);
      const inhale = w.thinking * (0.018 + 0.012 * Math.sin(t * 1.35));
      const baseScale = 1 + breath + inhale + liveAudio * 0.10 + flash * 0.065;
      const shape = cfg.shape || 'classic';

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

    renderSparkles(ctx, u, dt, cfg) {
      if (this.isMini || !Array.isArray(this.sparkles) || this.sparkles.length === 0) return;
      const stepDt = (typeof dt === 'number' && dt > 0) ? dt : (this._lastDt || 0.016);
      const scale = (typeof u === 'number' && u > 0) ? u : ((this.logicalSize || 248) / 248);
      const size = this.logicalSize || 248;
      const cx = size / 2;
      const cy = size / 2;
      const baseRadius = size * 0.28;
      const isMono = cfg && cfg.theme === 'mono';
      const nextSparkles = [];

      for (let i = 0; i < this.sparkles.length; i++) {
        const sp = this.sparkles[i];
        if (!sp) continue;
        sp.life += stepDt;
        if (sp.life >= sp.maxLife) continue;
        const p = sp.life / sp.maxLife;
        const alpha = Math.sin(p * Math.PI);
        const rad = baseRadius * (sp.dist + p * sp.speed);
        const sx = cx + Math.cos(sp.ang) * rad;
        const sy = cy + Math.sin(sp.ang) * rad;
        const r = sp.size * scale * (0.65 + 0.5 * alpha);
        ctx.save();
        ctx.translate(sx, sy);
        if (isMono) {
          ctx.fillStyle = sp.warm
            ? `rgba(24, 24, 27, ${(alpha * 0.85).toFixed(3)})`
            : `rgba(82, 82, 91, ${(alpha * 0.78).toFixed(3)})`;
        } else {
          ctx.fillStyle = sp.warm
            ? `rgba(251, 191, 36, ${(alpha * 0.92).toFixed(3)})`
            : `rgba(52, 211, 153, ${(alpha * 0.88).toFixed(3)})`;
        }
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

    renderMinimalMark(ctx, size, t, dt, cfg, isDark, lv, liveAudio, blinkVal, flash) {
      const w = this.weights;
      const isMono = cfg.theme === 'mono';
      const inkRgb = isMono ? [10, 10, 10] : (isDark ? [167, 243, 208] : [11, 127, 88]);
      const glowRgb = isMono ? [40, 40, 44] : (isDark ? [52, 211, 153] : [16, 185, 129]);
      const cyanRgb = isMono ? [70, 70, 76] : [56, 189, 248];
      const goldRgb = [251, 191, 36];
      const blushRgb = [251, 113, 133];
      const mutedRgb = isMono ? [130, 130, 136] : [100, 128, 124];
      const activeInk = this.muted ? mutedRgb : inkRgb;

      const breath = 1 + Math.sin(t * 1.8) * 0.024 * cfg.breathAmp * (1 - w.mute * 0.55);
      const floatY = this.isMini ? 0 : Math.sin(t * 1.65) * 4.0 * cfg.breathAmp * (1 - w.mute * 0.55) * (size / 248);
      const cx = size / 2;
      const cy = size / 2 + floatY;
      const scale = this.isMini
        ? (size / 128) * 1.18
        : (size / 128) * 1.38 * 0.49 * breath * (1 + this.jellyPos * 0.14);
      const scaleY = this.isMini
        ? (size / 128) * 1.18
        : (size / 128) * 1.38 * 0.49 * breath * (1 - this.jellyPos * 0.12);

      // Soft atmospheric breath glow (no hard circle shell)
      if (!this.isMini && !this.muted && !isMono) {
        const auraR = size * (0.20 + liveAudio * 0.04 + flash * 0.03);
        const ag = ctx.createRadialGradient(cx, cy, auraR * 0.1, cx, cy, auraR);
        ag.addColorStop(0, rgba(glowRgb, (isDark ? 0.15 : 0.10) * cfg.innerGlow));
        ag.addColorStop(1, rgba(glowRgb, 0));
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Listening acoustic wave arcs
      if (!this.isMini && w.listening > 0.05) {
        ctx.save();
        for (const side of [-1, 1]) {
          for (let k = 0; k < 3; k++) {
            const ph = (t * 0.95 + k / 3) % 1;
            const rad = size * (0.22 - ph * 0.045);
            const a = Math.sin(ph * Math.PI) * 0.62 * w.listening;
            const mid = side === 1 ? 0 : Math.PI;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, mid - 0.34, mid + 0.34);
            ctx.strokeStyle = rgba(k % 2 === 0 ? glowRgb : cyanRgb, a);
            ctx.lineWidth = Math.max(1.4, 2.0 * (size / 248));
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Thinking orbital dots
      if (!this.isMini && w.thinking > 0.05) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 2.1);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const orbR = size * 0.175;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * orbR, Math.sin(ang) * orbR, (i % 2 === 0 ? 2.2 : 1.6) * (size / 248), 0, Math.PI * 2);
          ctx.fillStyle = rgba(i % 2 === 0 ? glowRgb : cyanRgb, 0.72 * w.thinking);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scaleY);
      ctx.translate(-64, -58);

      const gx = this.isMini ? 0 : this.gazeX * 4.5;
      const gy = this.isMini ? 0 : this.gazeY * 3.5;

      const halfRad = (134 * Math.PI / 180) / 2;
      const sA = -Math.PI / 2 - halfRad;
      const eA = -Math.PI / 2 + halfRad;

      ctx.save();
      ctx.translate(gx * 0.45, gy * 0.35);
      ctx.beginPath();
      ctx.ellipse(64, 58, 32, 33, 0, sA, eA);
      ctx.strokeStyle = rgba(activeInk, 0.96);
      ctx.lineWidth = this.isMini ? 4.8 : 4.2;
      ctx.lineCap = 'round';
      if (!this.isMini && !this.muted && isDark) {
        ctx.shadowColor = rgba(glowRgb, 0.65 * cfg.faceGlow);
        ctx.shadowBlur = 10;
      }
      ctx.stroke();

      const goldProg = Math.max(this.archGoldProgress, w.work);
      if (goldProg > 0.01) {
        const curA = sA + (eA - sA) * Math.min(1, goldProg);
        ctx.beginPath();
        ctx.ellipse(64, 58, 32, 33, 0, sA, curA);
        ctx.strokeStyle = rgba(goldRgb, 1);
        ctx.lineWidth = 4.6;
        if (!this.isMini) {
          ctx.shadowColor = rgba(goldRgb, 0.85);
          ctx.shadowBlur = 12;
        }
        ctx.stroke();
      }
      ctx.restore();
      ctx.shadowBlur = 0;

      const tiltRad = (Number(cfg.eyeTilt) || 14) * Math.PI / 180;
      const eyes = [
        { x: 51, tilt: -tiltRad },
        { x: 77, tilt:  tiltRad }
      ];
      for (const eye of eyes) {
        ctx.save();
        ctx.translate(eye.x + gx, 71 + gy);
        ctx.rotate(eye.tilt);

        if (this.muted && !this.isMini) {
          ctx.beginPath();
          ctx.arc(0, 0, 5.2, Math.PI * 0.14, Math.PI * 0.86);
          ctx.strokeStyle = rgba(activeInk, 0.85);
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.stroke();
        } else if (!this.isMini && w.happy > 0.5) {
          ctx.beginPath();
          ctx.arc(0, 2.2, 5.8, Math.PI * 1.12, Math.PI * 1.88);
          ctx.strokeStyle = rgba(activeInk, 0.98);
          ctx.lineWidth = 3.0;
          ctx.lineCap = 'round';
          ctx.stroke();
        } else {
          const curRx = 4.2 * (1 + blinkVal * 0.15);
          const curRy = Math.max(1.2, 7.6 * (1 - blinkVal * 0.88));
          ctx.beginPath();
          ctx.ellipse(0, 0, curRx, curRy, 0, 0, Math.PI * 2);
          ctx.fillStyle = rgba(activeInk, 0.98);
          if (!this.isMini && isDark) {
            ctx.shadowColor = rgba(glowRgb, 0.65 * cfg.faceGlow);
            ctx.shadowBlur = 8;
          }
          ctx.fill();
        }
        ctx.restore();
      }

      if (!this.isMini && w.happy > 0.5) {
        for (const bx of [41, 87]) {
          const bl = ctx.createRadialGradient(bx + gx, 78 + gy, 0, bx + gx, 78 + gy, 7.5);
          bl.addColorStop(0, rgba(blushRgb, isMono ? 0.25 : 0.48));
          bl.addColorStop(1, rgba(blushRgb, 0));
          ctx.fillStyle = bl;
          ctx.beginPath();
          ctx.ellipse(bx + gx, 78 + gy, 7.5, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!this.isMini && w.speaking > 0.08) {
        ctx.beginPath();
        const sw = 15, wy0 = 88;
        for (let dx = -sw; dx <= sw; dx += 1.5) {
          const norm = dx / sw, env = Math.cos(norm * Math.PI * 0.5);
          const wy = wy0 + Math.sin(norm * 6.5 + t * 9.5) * 3.8 * env * w.speaking;
          if (dx === -sw) ctx.moveTo(64 + dx + gx, wy + gy);
          else ctx.lineTo(64 + dx + gx, wy + gy);
        }
        ctx.strokeStyle = rgba(activeInk, 0.9);
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      ctx.restore();
      if (!this.isMini && this.sparkles.length) {
        this.renderSparkles(ctx, size / 248, dt, cfg);
      }
    }

    renderCyberPixelMark(ctx, size, t, dt, cfg, isDark, lv, liveAudio, blinkVal, flash) {
      const w = this.weights;
      const isMono = cfg.theme === 'mono';
      const inkCol = this.muted
        ? (isMono ? '#8a8a92' : '#5b7a76')
        : (isMono ? '#0a0a0a' : (isDark ? '#a7f3d0' : '#0b7f58'));
      const hiCol = isMono ? '#3f3f46' : (isDark ? '#ecfdf5' : '#10b981');
      const cyanCol = isMono ? '#52525b' : (isDark ? '#38bdf8' : '#0284c7');
      const goldCol = '#fbbf24';
      const blushCol = '#fb7185';

      const grid = 28;
      const visScale = this.isMini ? 1.18 : (1.38 * 0.49);
      const cell = (size / grid) * visScale;
      const bob = this.isMini ? 0 : Math.round(Math.sin(t * 2.5) * (this.muted ? 0.3 : 0.8));
      const squish = this.isMini ? 0 : Math.round(this.jellyPos * 1.4);
      const floatY = this.isMini ? 0 : Math.sin(t * 1.65) * 3.5 * (size / 248) * (1 - w.mute * 0.55);
      const originX = size / 2 - (grid * cell) / 2;
      const originY = size / 2 - (grid * cell) / 2 + floatY;

      const px = (gx, gy, pw, ph, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(
          Math.round(originX + gx * cell),
          Math.round(originY + gy * cell),
          Math.ceil((pw || 1) * cell),
          Math.ceil((ph || 1) * cell)
        );
      };

      const cx = 14;
      const cy = 14 + bob;
      const gx = this.isMini ? 0 : Math.round(this.gazeX * 1.5);
      const gy = this.isMini ? 0 : Math.round(this.gazeY * 1.2);

      if (!this.isMini && w.listening > 0.1) {
        const phase = Math.floor(t * 7) % 3;
        for (const side of [-1, 1]) {
          for (let k = 0; k < 3; k++) {
            const active = (k === phase || k === (phase + 1) % 3);
            const dist = 9 + k * 2;
            const barH = 4 + (k === 1 ? 4 : 0);
            const bx = side === 1 ? (cx + dist) : (cx - dist - 1);
            const by = cy - Math.floor(barH / 2);
            px(bx, by, 1, barH, active ? cyanCol : inkCol);
          }
        }
      }

      if (!this.isMini && w.thinking > 0.1) {
        for (let i = 0; i < 6; i++) {
          const ang = t * 3.0 + (i * Math.PI) / 3;
          const ox = Math.round(cx + Math.cos(ang) * 10.5);
          const oy = Math.round(cy + Math.sin(ang) * 9.5);
          px(ox, oy, 1, 1, i % 2 === 0 ? inkCol : cyanCol);
        }
      }

      const archPts = [
        [-6, -2], [-5, -3], [-4, -4], [-3, -5], [-2, -5], [-1, -6],
        [0, -6],
        [1, -6], [2, -5], [3, -5], [4, -4], [5, -3], [6, -2]
      ];
      const goldProg = Math.max(this.archGoldProgress, w.work);
      const goldCount = Math.round(Math.min(1, goldProg) * archPts.length);
      const archShiftX = Math.round(gx * 0.5);
      const archShiftY = Math.round(gy * 0.4);
      archPts.forEach((pt, idx) => {
        const col = idx < goldCount ? goldCol : inkCol;
        px(cx + pt[0] + archShiftX, cy + pt[1] + archShiftY, 1, 1, col);
        if (Math.abs(pt[0]) <= 4) {
          px(cx + pt[0] + archShiftX, cy + pt[1] + 1 + archShiftY, 1, 1, col);
        }
      });

      const eyeY = cy + 1 + gy;
      const leftX = cx - 4 + gx - squish;
      const rightX = cx + 2 + gx + squish;

      for (let i = 0; i < 2; i++) {
        const ex = i === 0 ? leftX : rightX;
        const dir = i === 0 ? -1 : 1;
        if (this.muted && !this.isMini) {
          px(ex, eyeY + 2, 2, 1, inkCol);
        } else if (!this.isMini && w.happy > 0.5) {
          px(ex - 1, eyeY + 1, 1, 1, inkCol);
          px(ex, eyeY, 2, 1, inkCol);
          px(ex + 2, eyeY + 1, 1, 1, inkCol);
        } else if (blinkVal > 0.55) {
          px(ex, eyeY + 2, 2, 1, inkCol);
        } else {
          px(ex + (dir > 0 ? 1 : 0), eyeY, 1, 1, inkCol);
          px(ex, eyeY + 1, 2, 2, inkCol);
          px(ex + (dir < 0 ? 1 : 0), eyeY + 3, 1, 1, inkCol);
          if (!this.isMini && !isMono) {
            px(ex, eyeY + 1, 1, 1, hiCol);
          }
        }
      }

      if (!this.isMini && w.happy > 0.5) {
        px(leftX - 2, eyeY + 3, 2, 1, blushCol);
        px(rightX + 2, eyeY + 3, 2, 1, blushCol);
      }

      if (!this.isMini && w.speaking > 0.1) {
        const eqPhase = Math.floor(t * 11);
        for (let dx = -3; dx <= 3; dx++) {
          const h = ((dx + eqPhase) % 2 === 0 && Math.abs(dx) <= 2) ? 2 : 1;
          px(cx + dx + gx, cy + 6 + gy - (h - 1), 1, h, inkCol);
        }
      }

      if (!this.isMini && this.muted) {
        const zOff = Math.floor(t * 2) % 2;
        const zx = cx + 6, zy = cy - 7 - zOff;
        px(zx, zy, 3, 1, inkCol);
        px(zx + 1, zy + 1, 1, 1, inkCol);
        px(zx, zy + 2, 3, 1, inkCol);
      }

      if (!this.isMini && this.sparkles.length) {
        this.renderSparkles(ctx, size / 248, dt, cfg);
      }
    }

    renderClassicGreenOrb(ctx, size, t, dt, cfg, isDark, lv, liveAudio, blinkVal, flash) {
      const w = this.weights;
      const scale = this.isMini ? (size / 140) : (size / 240);
      const breath = Math.sin(t * 1.65) * 0.024 * cfg.breathAmp * (1 - w.mute * 0.55);
      const inhale = w.thinking * (0.018 + 0.012 * Math.sin(t * 1.35));
      const baseRadius = this.isMini
        ? size * 0.42
        : Math.max(20, 62 * scale * (1 + breath + inhale + liveAudio * 0.13 + flash * 0.075));
      const u = baseRadius / 56;
      const floatY = this.isMini ? 0 : Math.sin(t * 1.45) * 2.6 * scale * cfg.breathAmp * (1 - w.mute * 0.55);

      ctx.save();
      ctx.translate(size / 2, size / 2 + floatY);
      if (!this.isMini && Math.abs(this.jellyPos) > 0.0005) {
        ctx.scale(1 + this.jellyPos, 1 - this.jellyPos * 0.86);
      }

      // 1. Soft bottom drop shadow
      if (!this.isMini) {
        const shadowGrad = ctx.createRadialGradient(0, baseRadius * 0.22, baseRadius * 0.4, 0, baseRadius * 0.22, baseRadius * 1.4);
        shadowGrad.addColorStop(0, isDark ? 'rgba(3, 8, 10, 0.56)' : 'rgba(11, 66, 46, 0.20)');
        shadowGrad.addColorStop(1, 'rgba(3, 8, 10, 0)');
        ctx.fillStyle = shadowGrad;
        ctx.beginPath();
        ctx.arc(0, baseRadius * 0.22, baseRadius * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Classic deep emerald backplate
      const backPlate = ctx.createRadialGradient(-baseRadius * 0.2, -baseRadius * 0.22, baseRadius * 0.1, 0, 0, baseRadius * 1.04);
      backPlate.addColorStop(0, 'rgba(4, 56, 32, 0.98)');
      backPlate.addColorStop(0.75, 'rgba(2, 36, 20, 0.98)');
      backPlate.addColorStop(1, 'rgba(1, 20, 11, 0.98)');
      ctx.fillStyle = backPlate;
      ctx.beginPath();
      ctx.arc(0, 0, baseRadius * 1.01, 0, Math.PI * 2);
      ctx.fill();

      // 3. Outer emerald ambient glow
      if (!this.isMini) {
        const baseGlow = isDark ? 0.40 : 0.26;
        const ambientAlpha = Math.min(1, Math.max(0, (baseGlow * cfg.innerGlow) + w.listening * (0.14 + lv * 0.10) + flash * 0.20));
        const ambientGlow = ctx.createRadialGradient(0, 0, baseRadius * 0.56, 0, 0, baseRadius * 1.56);
        ambientGlow.addColorStop(0, `rgba(0, 238, 128, ${ambientAlpha.toFixed(3)})`);
        ambientGlow.addColorStop(1, 'rgba(0, 238, 128, 0)');
        ctx.fillStyle = ambientGlow;
        ctx.beginPath();
        ctx.arc(0, 0, baseRadius * 1.56, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. 72-segment organic wobbly emerald body
      ctx.beginPath();
      const segments = this.isMini ? 48 : 72;
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const deform = this.isMini ? 0 : (
          (Math.sin(a * 3 + t * 2.1) * (1.15 + w.listening * (1.7 + lv * 2.1)) +
            Math.cos(a * 2 - t * 1.5) * (0.75 + w.thinking * 1.45)) * scale * cfg.breathAmp
        );
        const rad = baseRadius + deform;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      const bodyGrad = ctx.createRadialGradient(-baseRadius * 0.28, -baseRadius * 0.3, baseRadius * 0.1, 0, 0, baseRadius * 1.06);
      bodyGrad.addColorStop(0, 'rgba(72, 252, 148, 0.88)');
      bodyGrad.addColorStop(0.50, 'rgba(0, 196, 98, 0.86)');
      bodyGrad.addColorStop(1, 'rgba(0, 96, 48, 0.95)');
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      const rimAlpha = Math.min(1, 0.72 + w.listening * 0.18 + flash * 0.24);
      ctx.strokeStyle = `rgba(110, 255, 178, ${rimAlpha.toFixed(3)})`;
      ctx.lineWidth = this.isMini ? 1.15 : 1.6 * scale;
      ctx.stroke();

      // 5. Clipped interior: thinking vortex, classic face & top glossy highlight
      ctx.save();
      ctx.clip();

      if (!this.isMini && w.thinking > 0.02) {
        ctx.save();
        ctx.rotate(t * 1.15);
        for (let arm = 0; arm < 3; arm++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          for (let step = 0; step <= 28; step++) {
            const p = step / 28;
            const angle = p * Math.PI * 1.55;
            const rad = baseRadius * (0.12 + p * 0.52);
            const vx = Math.cos(angle) * rad;
            const vy = Math.sin(angle) * rad;
            if (step === 0) ctx.moveTo(vx, vy);
            else ctx.lineTo(vx, vy);
          }
          ctx.strokeStyle = `rgba(255, 255, 255, ${(w.thinking * 0.34).toFixed(3)})`;
          ctx.lineWidth = 1.7 * u;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.restore();
      }

      // Classic face
      ctx.save();
      const cadence = Math.sin(t * 7.8);
      const tilt = this.isMini ? 0 : (
        w.listening * (0.14 + lv * 0.06 + Math.sin(t * 2.4) * 0.025) +
        w.thinking * Math.sin(t * 1.75 - 0.5) * 0.085 +
        w.speaking * Math.cos(t * 5.2) * 0.065
      );
      const dot =
        lv * 0.12 * w.idle +
        w.listening * (0.22 + lv * 0.78) +
        w.thinking * (0.12 + 0.22 * Math.sin(t * 3.2)) +
        w.speaking * (0.3 + Math.max(0, cadence) * 0.55) +
        flash * 0.5;
      const arcW = 1 + breath * 2 + w.listening * (0.04 + lv * 0.14) + w.speaking * cadence * 0.14 + flash * 0.2;
      const faceScale = this.isMini ? 1.05 : Math.max(0.88, Math.min(1.22, cfg.faceZoom || 0.90));
      const arcR = baseRadius * (0.54 + w.listening * 0.03 - w.thinking * 0.015) * faceScale;
      const swayX = this.isMini ? 0 : w.thinking * Math.sin(t * 1.35) * baseRadius * 0.025;
      const activeW = Math.max(0, Math.min(1, 1 - w.mute));
      const glowMul = cfg.faceGlow;

      // Speaking wave
      const speakEase = w.speaking * w.speaking * (3 - 2 * w.speaking);
      if (!this.isMini && speakEase > 0.008) {
        const waveY = baseRadius * 0.50;
        const spanW = arcR * (0.42 + 0.28 * speakEase);
        const amp = speakEase * 0.12 * baseRadius;
        ctx.beginPath();
        for (let x = -spanW; x <= spanW; x += 2) {
          const norm = x / spanW;
          const env = Math.cos(norm * Math.PI * 0.5);
          const wy = waveY + Math.sin(norm * 6 + t * 7) * amp * env;
          if (x === -spanW) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.strokeStyle = `rgba(222, 255, 238, ${(0.76 * speakEase * activeW).toFixed(3)})`;
        ctx.lineWidth = 2.0 * u;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      const gazeGain = 1 - w.thinking * 0.65;
      const gOffX = this.isMini ? 0 : this.gazeX * 3.8 * u * gazeGain;
      const gOffY = this.isMini ? 0 : this.gazeY * 2.8 * u * gazeGain;
      ctx.translate(swayX + gOffX * 0.45, gOffY * 0.35);
      ctx.rotate(tilt);

      // Top arch (classic mint -> warm golden progress fill in thinking/work mode)
      const goldProg = Math.max(0, Math.min(1, this.archGoldProgress || 0));
      const goldEase = goldProg * goldProg * (3 - 2 * goldProg);
      const aStart = Math.PI * 1.06;
      const aEnd = Math.PI * 1.94;
      const baseArchW = Math.max(1.4, 3.6 * u * arcW * (this.isMini ? 1.15 : 1));

      ctx.save();
      ctx.lineCap = 'round';
      if (goldEase < 0.995) {
        ctx.beginPath();
        ctx.arc(0, baseRadius * 0.025, arcR, aStart, aEnd, false);
        ctx.strokeStyle = `rgba(228, 255, 240, ${((0.82 + 0.18 * activeW) * (1 - goldEase * 0.35)).toFixed(3)})`;
        ctx.lineWidth = baseArchW;
        if (!this.isMini && activeW > 0.05) {
          ctx.shadowColor = `rgba(0, 255, 128, ${Math.min(1, 0.82 * activeW * glowMul).toFixed(3)})`;
          ctx.shadowBlur = 12 * u * activeW * glowMul;
        }
        ctx.stroke();
      }
      if (goldEase > 0.005) {
        const aCur = aStart + (aEnd - aStart) * goldEase;
        ctx.beginPath();
        ctx.arc(0, baseRadius * 0.025, arcR, aStart, aCur, false);
        ctx.strokeStyle = `rgba(255, 238, 16, ${(0.92 + 0.08 * activeW).toFixed(3)})`;
        ctx.lineWidth = baseArchW * 1.06;
        if (!this.isMini && activeW > 0.05) {
          ctx.shadowColor = `rgba(255, 220, 0, ${Math.min(1, 0.92 * activeW * glowMul).toFixed(3)})`;
          ctx.shadowBlur = 15 * u * activeW * glowMul;
        }
        ctx.stroke();
      }
      ctx.restore();

      // Eyes & happy blush
      const rx = Math.max(1.35, baseRadius * 0.075 * faceScale * (1 + dot * 0.24));
      const ry = Math.max(1.85, baseRadius * 0.105 * faceScale * (1 + dot * 0.20));
      const ix = arcR * (0.54 - w.thinking * 0.04);
      const iy = arcR * (0.34 - w.thinking * 0.015);
      const happyW = Math.max(0, Math.min(1, w.happy));
      const eyeAlpha = Math.min(1, 0.86 + 0.14 * activeW);

      if (!this.isMini && happyW > 0.02) {
        for (const d of [-1, 1]) {
          ctx.save();
          ctx.translate(d * (ix * 1.24) + gOffX * 0.55, iy + ry * 1.42 + gOffY * 0.5);
          const blushGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 2.1);
          blushGrad.addColorStop(0, `rgba(255, 165, 145, ${(0.48 * happyW).toFixed(3)})`);
          blushGrad.addColorStop(1, 'rgba(255, 165, 145, 0)');
          ctx.fillStyle = blushGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx * 2.1, rx * 1.25, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      for (const d of [-1, 1]) {
        ctx.save();
        ctx.translate(d * ix + gOffX * 0.55, iy + gOffY * 0.55);
        ctx.rotate(d * 0.1);

        if (w.mute > 0.45 && !this.isMini) {
          ctx.beginPath();
          ctx.arc(0, -rx * 0.2, rx * 1.15, Math.PI * 0.16, Math.PI * 0.84, false);
          ctx.strokeStyle = 'rgba(167, 214, 194, 0.72)';
          ctx.lineWidth = Math.max(1.4, 2.2 * u);
          ctx.lineCap = 'round';
          ctx.stroke();
        } else {
          const ovalAlpha = eyeAlpha * (1 - happyW);
          if (ovalAlpha > 0.02) {
            const curRy = Math.max(0.85, ry * (1 - blinkVal * 0.86));
            const curRx = rx * (1 + blinkVal * 0.18);
            ctx.beginPath();
            ctx.ellipse(0, 0, curRx, curRy, 0, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(232, 255, 242, ${ovalAlpha.toFixed(3)})`;
            if (!this.isMini) {
              ctx.shadowColor = `rgba(0, 255, 128, ${Math.min(1, 0.82 * glowMul).toFixed(3)})`;
              ctx.shadowBlur = 9 * u * glowMul;
            }
            ctx.fill();
          }

          if (!this.isMini && happyW > 0.02) {
            const smileR = rx * 1.28;
            ctx.beginPath();
            ctx.arc(0, smileR * 0.28, smileR, Math.PI * 1.14, Math.PI * 1.86, false);
            ctx.strokeStyle = `rgba(232, 255, 242, ${(eyeAlpha * happyW).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.5, 2.5 * u);
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.restore();

      // Top glossy specular highlight ellipse
      const specGrad = ctx.createLinearGradient(0, -baseRadius, 0, -baseRadius * 0.15);
      specGrad.addColorStop(0, 'rgba(210, 255, 232, 0.24)');
      specGrad.addColorStop(1, 'rgba(210, 255, 232, 0)');
      ctx.fillStyle = specGrad;
      ctx.beginPath();
      ctx.ellipse(0, -baseRadius * 0.56, baseRadius * 0.62, baseRadius * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 6. Listening side-arc soundwaves
      if (!this.isMini && w.listening > 0.008) {
        for (const side of [-1, 1]) {
          for (let k = 0; k < 3; k++) {
            const ph = (t * 0.85 + k / 3) % 1;
            const rad = baseRadius * (1.34 - ph * 0.28);
            const a = Math.min(1, w.listening * Math.sin(ph * Math.PI) * (0.24 + lv * 0.45) * 1.35);
            const half = 0.32 + lv * 0.12;
            const mid = side === 1 ? 0 : Math.PI;
            ctx.beginPath();
            ctx.arc(0, 0, rad, mid - half, mid + half);
            ctx.strokeStyle = `rgba(162, 214, 188, ${Math.max(0, a).toFixed(3)})`;
            ctx.lineWidth = 1.45 * u;
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        }
      }

      // 7. Celebration 4-point sparkles
      if (!this.isMini && this.sparkles.length > 0) {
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
          const r = sp.size * u * (0.65 + 0.5 * alpha);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.fillStyle = sp.warm
            ? `rgba(251, 191, 36, ${(alpha * 0.92).toFixed(3)})`
            : `rgba(52, 211, 153, ${(alpha * 0.88).toFixed(3)})`;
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

    drawFace(ctx, cx, cy, baseRx, baseRy, pal, cfg, lv, blinkVal) {
      const w = this.weights;
      const t = this.rawTime;
      const u = baseRx / 66;
      const zoom = this.isMini ? 1.08 : (cfg.faceZoom || 0.90);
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
   * 6. Standalone "Ayn" Customizer, Top-Left Logo Sync & Welcome Skin Selector
   * ========================================================================== */
  const AynCustomizer = {
    _activeInstance: null,

    injectLightTheme() {
      ensureBaseStylesInjected();
    },

    mount(options) {
      if (typeof document === 'undefined' || !document.body) return null;
      ensureBaseStylesInjected();
      if (this._activeInstance) return this._activeInstance;

      const opts = options || {};

      const MORE_ICON_SVG = `
        <svg data-ayn-icon="more" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2"></circle>
          <circle cx="12" cy="12" r="2"></circle>
          <circle cx="19" cy="12" r="2"></circle>
        </svg>
      `;

      const CLOSE_ICON_SVG = `
        <svg data-ayn-icon="close" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      `;

      // A. Create "Ayn" Trigger Button for Top Bar
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ayn-cust-btn';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Ayuni Appearance');
      btn.innerHTML = `
        <span class="ayn-cust-btn-dot" style="width:7px;height:7px;border-radius:999px;background:var(--ayn-accent);display:inline-block;flex-shrink:0;"></span>
        <span class="ayuni-wordmark"><span class="ayuni-ayn-green">Ay</span>u<span class="ayuni-ayn-green">n</span>i</span>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line>
          <line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line>
          <line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line>
          <line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line>
        </svg>
      `;

      function dedupeAynTriggerButtons() {
        if (!document.body) return;
        const allBtns = Array.from(document.querySelectorAll('button.ayn-cust-btn'));
        allBtns.forEach(b => {
          if (b !== btn) b.remove();
        });
      }

      function attachTopBarButton() {
        if (!document.body) return;
        dedupeAynTriggerButtons();

        if (opts.buttonContainer) {
          const customContainer = typeof opts.buttonContainer === 'string'
            ? document.querySelector(opts.buttonContainer)
            : opts.buttonContainer;
          if (customContainer) {
            if (btn.parentElement !== customContainer) {
              btn.style.position = '';
              btn.style.top = '';
              btn.style.right = '';
              btn.style.zIndex = '';
              customContainer.appendChild(btn);
            }
            return;
          }
        }

        const header = document.querySelector('.top-bar, .topbar, header');
        if (!header) {
          if (!btn.isConnected) {
            btn.style.position = 'fixed';
            btn.style.top = '12px';
            btn.style.right = '16px';
            btn.style.zIndex = '2147483640';
            document.body.appendChild(btn);
          }
          return;
        }

        const actionsRow = header.querySelector('.top-actions, .top-nav-right, .header-right, .nav-right, .actions, .header-actions') || header;
        const moreBtn = Array.from(header.querySelectorAll('button')).find(b =>
          b !== btn &&
          (b.getAttribute('data-ayn-more-icon') === 'true' || /^(更多|more)$/i.test((b.textContent || '').trim()))
        );

        let anchor = moreBtn || null;
        while (anchor && anchor.parentElement && anchor.parentElement !== actionsRow && anchor.parentElement !== header) {
          const parent = anchor.parentElement;
          if (parent.classList && parent.classList.contains('ayn-topbar-island')) break;
          const siblingBarControls = Array.from(parent.children).filter(child => {
            if (child === anchor || child === btn) return false;
            if (child.matches && child.matches('[role="menu"], .dropdown-menu, .more-menu, .more-popover, [class*="dropdown"], [class*="popover"], [class*="menu-"]')) {
              return false;
            }
            const cs = globalScope.getComputedStyle ? globalScope.getComputedStyle(child) : null;
            if (cs && (cs.display === 'none' || cs.position === 'absolute' || cs.position === 'fixed')) {
              return false;
            }
            return child.tagName === 'BUTTON' || !!child.querySelector('button');
          });
          if (siblingBarControls.length >= 1) break;
          anchor = parent;
        }

        const barRow = (anchor && anchor.parentElement && anchor.parentElement.classList && anchor.parentElement.classList.contains('ayn-topbar-island'))
          ? anchor.parentElement.parentElement
          : (anchor ? anchor.parentElement : actionsRow);

        if (anchor && barRow) {
          let personalIsland = barRow.querySelector(':scope > .ayn-topbar-island-personal');
          if (!personalIsland) {
            personalIsland = document.createElement('div');
            personalIsland.className = 'ayn-topbar-island ayn-topbar-island-personal';
            barRow.insertBefore(personalIsland, anchor);
          }
          btn.style.position = '';
          btn.style.top = '';
          btn.style.right = '';
          btn.style.zIndex = '';
          btn.style.marginLeft = '';
          btn.style.marginRight = '';
          if (anchor.parentElement !== personalIsland) {
            personalIsland.appendChild(anchor);
          }
          if (btn.parentElement !== personalIsland || btn.nextElementSibling !== anchor) {
            personalIsland.insertBefore(btn, anchor.parentElement === personalIsland ? anchor : personalIsland.firstChild);
          }

          let workIsland = barRow.querySelector(':scope > .ayn-topbar-island-work');
          if (!workIsland) {
            const workItems = Array.from(barRow.children).filter(child => {
              if (child === personalIsland || child === btn || child === anchor) return false;
              if (child.classList && (child.classList.contains('ayn-topbar-island') || child.classList.contains('ayn-topbar-island-divider') || child.classList.contains('brand') || child.classList.contains('brand-group'))) {
                return false;
              }
              if (child.querySelector && child.querySelector('canvas[data-ayn-top-logo="true"]')) {
                return false;
              }
              const cs = globalScope.getComputedStyle ? globalScope.getComputedStyle(child) : null;
              if (cs && (cs.display === 'none' || cs.position === 'absolute' || cs.position === 'fixed')) {
                return false;
              }
              return child.tagName === 'BUTTON' || !!child.querySelector('button');
            });

            if (workItems.length >= 1) {
              workIsland = document.createElement('div');
              workIsland.className = 'ayn-topbar-island ayn-topbar-island-work';
              barRow.insertBefore(workIsland, workItems[0]);
              workItems.forEach((item, idx) => {
                if (idx > 0) {
                  const divider = document.createElement('span');
                  divider.className = 'ayn-topbar-island-divider';
                  divider.setAttribute('aria-hidden', 'true');
                  workIsland.appendChild(divider);
                }
                workIsland.appendChild(item);
              });
            }
          }
          return;
        }

        if (actionsRow && btn.parentElement !== actionsRow) {
          btn.style.position = '';
          btn.style.top = '';
          btn.style.right = '';
          btn.style.zIndex = '';
          actionsRow.appendChild(btn);
        }
      }

      // B. Convert Top-Bar "More" to Icon, Remove Redundant Skin/Ayn Rows in More Menu, & Iconify Close Buttons
      function convertMoreButtonToIcon() {
        const header = document.querySelector('.top-bar, .topbar, header');
        if (!header) return;
        const buttons = header.querySelectorAll('button');
        buttons.forEach(b => {
          if (b === btn) return;
          const alreadyMarked = b.getAttribute('data-ayn-more-icon') === 'true';
          const txt = (b.textContent || '').trim();
          if (alreadyMarked) {
            if (!b.querySelector('svg[data-ayn-icon="more"]') || txt.length > 0) {
              b.innerHTML = MORE_ICON_SVG;
              b.setAttribute('aria-label', 'More');
              b.setAttribute('title', 'More');
            }
            return;
          }
          if (/^(更多|more|その他|더보기|más|plus|mehr)$/i.test(txt)) {
            b.setAttribute('data-ayn-more-icon', 'true');
            b.setAttribute('aria-label', 'More');
            b.setAttribute('title', 'More');
            b.innerHTML = MORE_ICON_SVG;
          }
        });
      }

      function cleanupMoreMenu() {
        document.querySelectorAll('.ayn-more-menu-row').forEach(el => el.remove());
        const menus = document.querySelectorAll('.dropdown-menu, .more-menu, .more-dropdown, .menu-popover, [role="menu"], [id*="more" i], [class*="more-menu" i], [class*="more-panel" i]');
        menus.forEach(menu => {
          if (!menu || menu.closest('.ayn-cust-drawer')) return;
          const txt = menu.textContent || '';
          if (!/外观皮肤|外觀皮膚|使用指南|锁定|鎖定|Language|Skin/i.test(txt)) return;

          const selects = menu.querySelectorAll('select');
          selects.forEach(sel => {
            const optsText = Array.from(sel.options || []).map(o => `${o.value} ${o.textContent}`).join(' ');
            if (/浅色|暗黑|淺色|翡翠|light|dark/i.test(optsText) && !/中文|English|日本語/i.test(optsText)) {
              const row = sel.closest('label, .menu-row, .setting-row, .more-row, .dropdown-item, div');
              if (row && row !== menu && !row.contains(menu)) {
                row.style.display = 'none';
              }
            }
          });
        });
      }

      function convertCloseButtonsToIcons() {
        if (!document.body) return;
        const buttons = document.querySelectorAll('button');
        buttons.forEach(b => {
          if (b === btn || b.getAttribute('data-ayn-more-icon') === 'true' || b.hasAttribute('data-skin-opt')) return;
          const alreadyMarked = b.getAttribute('data-ayn-close-icon') === 'true';
          const txt = (b.textContent || '').trim();
          if (alreadyMarked) {
            if (!b.querySelector('svg[data-ayn-icon="close"]') || txt.length > 0) {
              b.innerHTML = CLOSE_ICON_SVG;
              if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', 'Close');
              if (!b.getAttribute('title')) b.setAttribute('title', 'Close');
            }
            return;
          }
          const aria = (b.getAttribute('aria-label') || '').trim();
          const cls = `${b.id || ''} ${b.className || ''}`;
          const isCloseByText = /^(关闭|關閉|close|閉じる|닫기|cerrar|fermer|schließen|×|✕|✖|x)$/i.test(txt);
          const isCloseByMeta = /\b(close|btn-close|close-btn|modal-close|drawer-close|panel-close|wb-close)\b/i.test(cls) || /^(关闭|關閉|close|閉じる)/i.test(aria);
          if (!isCloseByText && !(isCloseByMeta && txt.length <= 10)) return;
          b.setAttribute('data-ayn-close-icon', 'true');
          if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', 'Close');
          if (!b.getAttribute('title')) b.setAttribute('title', 'Close');
          b.innerHTML = CLOSE_ICON_SVG;
        });
      }

      // C. Brand Logos & Favicon are fixed minimal marks (decoupled from stage avatar customization)
      let logoSyncTimer = 0;
      function syncFixedBrandLogosForTheme() {
        if (typeof globalScope.syncAyuniFaviconAndSlots === 'function') {
          try { globalScope.syncAyuniFaviconAndSlots(); } catch (_) {}
        }
      }

      // D. Update Welcome Screen Tagline, Footer & Top-Right Skin Switcher (including Re-Onboarding)
      let welcomeAttrObserver = null;
      let observedWelcomeEl = null;

      function findWelcomeRoot() {
        const el = document.querySelector(
          '#welcome-screen, #welcomeScreen, .welcome-screen, .welcome-overlay, .onboarding-screen, [data-ayn-welcome-root="true"]'
        );
        if (el) return el;
        const headings = document.querySelectorAll('h1, h2, h3, .welcome-title');
        for (let i = 0; i < headings.length; i++) {
          const txt = headings[i].textContent || '';
          if (/all you need is\s*ayn|a bot,\s*a assistant/i.test(txt)) {
            const container = headings[i].closest('section, main, [role="dialog"], div[id], div[class]');
            if (container && container !== document.body && container !== document.documentElement) {
              return container;
            }
          }
        }
        return null;
      }

      function tagLegalFooter(welcomeRoot) {
        const scopes = welcomeRoot ? [welcomeRoot, document.body] : [document.body];

        // Clear any stale nested tags so only the single outer footer bar is styled
        document.querySelectorAll('[data-ayn-footer="true"]').forEach(el => {
          el.removeAttribute('data-ayn-footer');
          el.removeAttribute('data-ayn-footer-pos');
        });

        let targetFooter = null;
        for (let s = 0; s < scopes.length && !targetFooter; s++) {
          const scope = scopes[s];
          if (!scope) continue;

          const footerCandidates = Array.from(
            scope.querySelectorAll('footer, .welcome-footer, .legal-footer, .compliance-footer')
          ).filter(el => {
            if (!el || el.closest('.ayn-cust-drawer') || el === welcomeRoot) return false;
            const txt = el.textContent || '';
            return /Pricing|Privacy|Terms/i.test(txt) && /Support|ayniwsupport/i.test(txt);
          });

          if (footerCandidates.length > 0) {
            // Pick the deepest single container that wraps both Support and legal links
            targetFooter = footerCandidates[footerCandidates.length - 1];
          } else {
            const links = scope.querySelectorAll('a');
            for (let i = 0; i < links.length; i++) {
              if (/Privacy Policy|Pricing & Terms|Terms of Service/i.test(links[i].textContent || '')) {
                let bar = links[i].parentElement;
                while (bar && bar !== document.body && bar !== welcomeRoot) {
                  const barTxt = bar.textContent || '';
                  const barHeight = bar.getBoundingClientRect().height;
                  if (/Support|ayniwsupport/i.test(barTxt) && barHeight > 0 && barHeight < 140) {
                    targetFooter = bar;
                    break;
                  }
                  bar = bar.parentElement;
                }
                if (targetFooter) break;
              }
            }
          }
        }

        if (targetFooter) {
          const cs = globalScope.getComputedStyle ? globalScope.getComputedStyle(targetFooter) : null;
          const pos = cs ? cs.position : '';
          targetFooter.setAttribute('data-ayn-footer', 'true');
          targetFooter.setAttribute('data-ayn-footer-pos', (pos === 'fixed' || pos === 'absolute') ? 'edge' : 'flow');
          targetFooter.style.pointerEvents = 'auto';

          // If the footer lives outside welcomeRoot, elevate it above welcomeRoot so clicks are never intercepted
          if (welcomeRoot && !welcomeRoot.contains(targetFooter) && globalScope.getComputedStyle) {
            const wStyle = globalScope.getComputedStyle(welcomeRoot);
            const isWelcomeVisible = wStyle.display !== 'none' && wStyle.visibility !== 'hidden';
            const welcomeZ = parseInt(wStyle.zIndex, 10) || 0;
            const footerZ = parseInt(cs ? cs.zIndex : '', 10) || 0;
            if (isWelcomeVisible && welcomeZ > 0 && footerZ <= welcomeZ) {
              if (pos === 'static') targetFooter.style.position = 'relative';
              targetFooter.style.zIndex = String(welcomeZ + 5);
            }
          }
        }
      }

      function updatePricingToZeroUsd(scope) {
        const root = scope || document.body;
        if (!root || typeof document.createTreeWalker !== 'function') return;

        const pricePattern = /(?:US\s*)?\$+\s*\d+(?:[.,]\d{1,2})?(?:\s*USD)?(?:\s*\/\s*(?:mo(?:nth)?|yr|year|wk|week|day|月|年))?|\b\d+(?:[.,]\d{1,2})?\s*USD(?:\s*\/\s*(?:mo(?:nth)?|yr|year|wk|week|day|月|年))?/gi;
        const containers = root.querySelectorAll(
          '[id*="legal" i], [id*="policy" i], [id*="terms" i], [id*="pricing" i], [class*="legal" i], [class*="pricing" i], .modal-card, .dialog-card, .modal-body, .modal-content, [role="dialog"]'
        );
        containers.forEach(container => {
          if (!container || container.closest('.ayn-cust-drawer')) return;
          const fullTxt = container.textContent || '';
          if (!/pric(e|ing)|plan|subscription|billing|tier|usd|\$/i.test(fullTxt)) return;

          const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
          let node;
          while ((node = walker.nextNode())) {
            const raw = node.nodeValue;
            if (!raw || !/(?:\$|USD)/i.test(raw)) continue;
            const updated = raw.replace(pricePattern, '$$0 USD');
            if (updated !== raw) {
              node.nodeValue = updated;
            }
          }
        });
      }

      function ensureConfirmModalsAboveWorkbench() {
        if (!document.body || !globalScope.getComputedStyle) return;

        // 1. Measure highest z-index among currently visible Workbench / Workspace panels
        let maxWorkbenchZ = 0;
        const wbPanels = document.querySelectorAll(
          '.workbench, .workspace, .wb-panel, .wb-drawer, .workbench-panel, .workspace-panel, [id*="workbench" i], [id*="workspace" i], [class*="workbench" i], [class*="workspace" i]'
        );
        wbPanels.forEach(el => {
          if (!el || el.closest('.ayn-cust-drawer, .ayn-cust-backdrop')) return;
          const cs = globalScope.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
          const z = parseInt(cs.zIndex, 10);
          if (!isNaN(z) && z > maxWorkbenchZ) maxWorkbenchZ = z;
        });

        if (maxWorkbenchZ <= 0) return;

        // 2. Only elevate outermost positioned modal/dialog overlays (never alter static inner children)
        const targetZ = Math.max(maxWorkbenchZ + 30, 10080);
        const overlaySelector = '[role="alertdialog"], [role="dialog"], .confirm-modal, .confirm-dialog, .modal-overlay, .modal-backdrop, .dialog-overlay, .modal';
        const dialogs = document.querySelectorAll(overlaySelector);
        dialogs.forEach(el => {
          if (!el || el.closest('.ayn-cust-drawer, .ayn-cust-backdrop')) return;
          if (el.getAttribute('data-ayn-welcome-root') === 'true') return;
          if (el.matches && el.matches('.workbench, .workspace, .wb-panel, .wb-drawer, .workbench-panel, .workspace-panel, [id*="workbench" i], [id*="workspace" i]')) return;
          if (el.parentElement && el.parentElement.closest(overlaySelector)) return;
          const cs = globalScope.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return;
          if (cs.position !== 'fixed' && cs.position !== 'absolute') return;
          const curZ = parseInt(cs.zIndex, 10);
          if (isNaN(curZ) || curZ <= maxWorkbenchZ) {
            el.style.zIndex = String(targetZ);
          }
        });
      }

      function ensureLegalModalsAboveWelcome(welcomeRoot) {
        if (!document.body || !welcomeRoot || !globalScope.getComputedStyle) return;
        const wStyle = globalScope.getComputedStyle(welcomeRoot);
        if (wStyle.display === 'none' || wStyle.visibility === 'hidden') return;
        const welcomeZ = parseInt(wStyle.zIndex, 10) || 0;
        const targetZ = Math.max(welcomeZ + 20, 10050);

        const modals = document.querySelectorAll(
          '[id*="legal" i], [id*="policy" i], [id*="terms" i], [id*="pricing" i], [class*="legal-modal" i], [class*="policy-modal" i], .modal-overlay, .modal-backdrop, .modal, .dialog-overlay, [role="dialog"]'
        );
        modals.forEach(el => {
          if (!el || el === welcomeRoot || el.closest('.ayn-cust-drawer, .ayn-cust-backdrop')) return;
          if (el.getAttribute('data-ayn-welcome-root') === 'true') return;
          const cs = globalScope.getComputedStyle(el);
          const curZ = parseInt(cs.zIndex, 10);
          if (isNaN(curZ) || curZ <= welcomeZ) {
            el.style.zIndex = String(targetZ);
          }
        });
      }

      function alignWelcomeCornerSkin(welcomeRoot, cornerEl) {
        if (!welcomeRoot || !cornerEl) return;
        if (cornerEl.closest && cornerEl.closest('.welcome-lang-corner')) {
          cornerEl.style.position = 'static';
          cornerEl.style.top = 'auto';
          cornerEl.style.right = 'auto';
          return;
        }
        const langSelect = welcomeRoot.querySelector('select, .lang-select, [id*="lang"], [class*="lang"]');
        if (!langSelect) return;
        langSelect.setAttribute('data-ayn-welcome-lang', 'true');
        const rootRect = welcomeRoot.getBoundingClientRect();
        const langRect = langSelect.getBoundingClientRect();
        if (rootRect.width > 0 && langRect.width > 0 && langRect.top < rootRect.top + 140) {
          const rightOffset = Math.max(16, Math.round(rootRect.right - langRect.left + 10));
          const topOffset = Math.max(8, Math.round(langRect.top - rootRect.top + (langRect.height - 32) / 2));
          cornerEl.style.right = `${rightOffset}px`;
          cornerEl.style.top = `${topOffset}px`;
        }
      }

      function updateWelcomeScreen() {
        if (!document.body) return;
        document.querySelectorAll('.ayn-welcome-skin-bar').forEach(el => el.remove());

        const welcomeRoot = findWelcomeRoot();
        tagLegalFooter(welcomeRoot);
        if (!welcomeRoot) return;

        welcomeRoot.setAttribute('data-ayn-welcome-root', 'true');
        ensureLegalModalsAboveWelcome(welcomeRoot);

        if (typeof MutationObserver !== 'undefined' && observedWelcomeEl !== welcomeRoot) {
          if (welcomeAttrObserver) welcomeAttrObserver.disconnect();
          observedWelcomeEl = welcomeRoot;
          welcomeAttrObserver = new MutationObserver(() => {
            requestAnimationFrame(() => {
              const cornerEl = welcomeRoot.querySelector('.ayn-welcome-corner-skin');
              if (cornerEl) alignWelcomeCornerSkin(welcomeRoot, cornerEl);
              tagLegalFooter(welcomeRoot);
              syncUI(AynAppearanceStore.get());
            });
          });
          welcomeAttrObserver.observe(welcomeRoot, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        }

        const innerCard = welcomeRoot.querySelector('.welcome-card, .welcome-content, .onboarding-card');
        if (innerCard) {
          innerCard.style.background = 'transparent';
          innerCard.style.boxShadow = 'none';
          innerCard.style.border = 'none';
        }

        const headings = welcomeRoot.querySelectorAll('h1, h2, h3, .welcome-title');
        headings.forEach(h => {
          if (h.getAttribute('data-ayn-headline') === 'v2' && /Ayuni/i.test(h.textContent || '')) return;
          if (/all you need is\s*(ayn|ayuni|ayni)|a bot,\s*a assistant|a assistant the friend/i.test(h.textContent || '')) {
            h.setAttribute('data-ayn-headline', 'v2');
            h.innerHTML =
              '<span class="ayn-headline-prefix">a assistant the friend</span>' +
              '<span class="ayn-headline-main"><span class="welcome-ayuni-wordmark">' +
              '<span class="ayuni-ayn-green">Ay</span>u<span class="ayuni-ayn-green">n</span>i' +
              '</span></span>';
          }
        });

        document.title = 'a assistant the friend Ayuni';

        let corner = welcomeRoot.querySelector('.ayn-welcome-corner-skin');
        const langCornerWrap = welcomeRoot.querySelector('.welcome-lang-corner');
        if (!corner) {
          if (getComputedStyle(welcomeRoot).position === 'static') {
            welcomeRoot.style.position = 'relative';
          }
          corner = document.createElement('div');
          corner.className = 'ayn-welcome-corner-skin';
          corner.setAttribute('role', 'group');
          const _wTr = (k, fb) => {
            try { if (typeof globalScope.t === 'function') { const v = globalScope.t(k); if (v && v !== k) return v; } } catch (_) {}
            return fb;
          };
          corner.setAttribute('aria-label', _wTr('welcomeSkinGroupAria', 'Appearance Skin'));
          corner.innerHTML = `
            <button type="button" class="ayn-icon-skin-btn" data-skin-opt="light" title="${_wTr('welcomeSkinLight', 'Light Skin')}" aria-label="${_wTr('welcomeSkinLight', 'Light Skin')}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="4"></circle>
                <line x1="12" y1="2" x2="12" y2="4"></line><line x1="12" y1="20" x2="12" y2="22"></line>
                <line x1="4.93" y1="4.93" x2="6.34" y2="6.34"></line><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"></line>
                <line x1="2" y1="12" x2="4" y2="12"></line><line x1="20" y1="12" x2="22" y2="12"></line>
                <line x1="4.93" y1="19.07" x2="6.34" y2="17.66"></line><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"></line>
              </svg>
            </button>
            <button type="button" class="ayn-icon-skin-btn" data-skin-opt="dark" title="${_wTr('welcomeSkinDark', 'Dark Skin')}" aria-label="${_wTr('welcomeSkinDark', 'Dark Skin')}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
              </svg>
            </button>
            <button type="button" class="ayn-icon-skin-btn" data-skin-opt="mono" title="${_wTr('welcomeSkinMono', 'Mono Skin')}" aria-label="${_wTr('welcomeSkinMono', 'Mono Skin')}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9"></circle>
                <path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"></path>
              </svg>
            </button>
          `;
          if (langCornerWrap) {
            corner.style.position = 'static';
            corner.style.top = 'auto';
            corner.style.right = 'auto';
            langCornerWrap.insertBefore(corner, langCornerWrap.firstChild);
          } else {
            welcomeRoot.appendChild(corner);
          }
          syncUI(AynAppearanceStore.get());
        }
        if (!langCornerWrap) {
          alignWelcomeCornerSkin(welcomeRoot, corner);
        }
      }

      function onWindowResize() {
        const welcomeRoot = findWelcomeRoot();
        const corner = welcomeRoot && welcomeRoot.querySelector('.ayn-welcome-corner-skin');
        if (welcomeRoot && corner) alignWelcomeCornerSkin(welcomeRoot, corner);
      }
      globalScope.addEventListener('resize', onWindowResize);

      // E. Backdrop & Slide-Over Drawer
      const backdrop = document.createElement('div');
      backdrop.className = 'ayn-cust-backdrop';
      backdrop.style.zIndex = '2147483644';

      const drawer = document.createElement('aside');
      drawer.className = 'ayn-cust-drawer';
      drawer.style.zIndex = '2147483646';
      drawer.setAttribute('aria-label', 'Ayuni Appearance Menu');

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

      const ct = function (k, fb) {
        try {
          if (typeof globalScope.t === 'function') {
            const v = globalScope.t(k);
            if (v && v !== k) return v;
          }
        } catch (_) {}
        return fb;
      };
      const getShapeLabel = function (shapeKey) {
        const keyMap = {
          minimal: 'custShapeMinimal',
          pixel: 'custShapePixel',
          square: 'custShapeSquare',
          alien: 'custShapeAlien',
          circle: 'custShapeCircle',
          cloud: 'custShapeCloud',
          classic: 'custShapeClassic'
        };
        const ik = keyMap[shapeKey] || 'custShapeClassic';
        return ct(ik, SHAPE_LABELS[shapeKey] || 'Classic Green Orb');
      };

      drawer.innerHTML = `
        <div class="ayn-cust-header">
          <div class="ayn-cust-title-wrap">
            <canvas class="ayn-cust-mini"></canvas>
            <div>
              <h3><span class="ayuni-wordmark"><span class="ayuni-ayn-green">Ay</span>u<span class="ayuni-ayn-green">n</span>i</span> <span data-cust-i18n="custTitleSuffix">${ct('custTitleSuffix', 'Appearance')}</span></h3>
              <p class="ayn-cust-sub" data-cust-i18n="custSubtitle">${ct('custSubtitle', 'Auto-saved · Stage avatar only')}</p>
            </div>
          </div>
          <button type="button" class="ayn-cust-close" data-ayn-close-icon="true" aria-label="${ct('custCloseTitle', 'Close')}" title="${ct('custCloseTitle', 'Close')}">${CLOSE_ICON_SVG}</button>
        </div>
        <div class="ayn-cust-body">
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span data-cust-i18n="custSkinTheme">${ct('custSkinTheme', 'Skin Theme')}</span><span class="ayn-cust-badge" data-role="themeTag">${ct('custThemeTagDark', 'Dark')}</span></div>
            <div class="ayn-cust-theme-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
              <button type="button" class="ayn-cust-pill" data-theme-opt="light" data-cust-i18n="custThemeLight">${ct('custThemeLight', '☀ Light')}</button>
              <button type="button" class="ayn-cust-pill" data-theme-opt="dark" data-cust-i18n="custThemeDark">${ct('custThemeDark', '☾ Dark')}</button>
              <button type="button" class="ayn-cust-pill" data-theme-opt="mono" data-cust-i18n="custThemeMono">${ct('custThemeMono', '◐ Mono')}</button>
            </div>
          </section>
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span data-cust-i18n="custSilhouette">${ct('custSilhouette', 'Silhouette')}</span><span class="ayn-cust-badge" data-role="shapeTag">${getShapeLabel('classic')}</span></div>
            <div class="ayn-cust-shape-grid">
              <button type="button" class="ayn-cust-pill" data-shape="minimal" data-cust-i18n="custShapeMinimal">${ct('custShapeMinimal', 'Minimal Mark')}</button>
              <button type="button" class="ayn-cust-pill" data-shape="pixel" data-cust-i18n="custShapePixel">${ct('custShapePixel', 'Cyber Pixel')}</button>
              <button type="button" class="ayn-cust-pill" data-shape="square" data-cust-i18n="custShapeSquare">${ct('custShapeSquare', 'Square')}</button>
              <button type="button" class="ayn-cust-pill" data-shape="alien" data-cust-i18n="custShapeAlien">${ct('custShapeAlien', 'Alien Cone')}</button>
              <button type="button" class="ayn-cust-pill" data-shape="circle" data-cust-i18n="custShapeCircle">${ct('custShapeCircle', 'Circle')}</button>
              <button type="button" class="ayn-cust-pill" data-shape="cloud" data-cust-i18n="custShapeCloud">${ct('custShapeCloud', 'Cloud')}</button>
              <button type="button" class="ayn-cust-pill ayn-cust-pill-classic" data-shape="classic"><span class="ayn-classic-dot" aria-hidden="true"></span><span data-cust-i18n="custShapeClassic">${ct('custShapeClassic', 'Classic Green Orb')}</span></button>
            </div>
          </section>
          <section class="ayn-cust-sec" data-preset-section="1">
            <div class="ayn-cust-sec-title"><span data-cust-i18n="custColorPalette">${ct('custColorPalette', 'Color Palette')}</span><span class="ayn-cust-badge" data-role="presetTag">${ct('custOriginalEmerald', 'Original Emerald')}</span></div>
            <div class="ayn-cust-preset-grid">${presetButtonsHtml}</div>
          </section>
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span data-cust-i18n="custWorkEffect">${ct('custWorkEffect', 'Work Mode Effect')}</span></div>
            <button type="button" class="ayn-cust-gold-btn" data-action="previewGold" data-cust-i18n="custPreviewGold">${ct('custPreviewGold', '✦ Preview Gold Arch Progress')}</button>
          </section>
          <section class="ayn-cust-sec">
            <div class="ayn-cust-sec-title"><span data-cust-i18n="custFaceTuning">${ct('custFaceTuning', 'Face & Glow Tuning')}</span></div>
            <div class="ayn-cust-sliders">
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label data-cust-i18n="custFaceZoom">${ct('custFaceZoom', 'Face Close-Up')}</label><span class="ayn-cust-sval" data-val="faceZoom">0.90×</span></div>
                <input type="range" data-key="faceZoom" min="0.90" max="1.32" step="0.02" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label data-cust-i18n="custEyeTilt">${ct('custEyeTilt', 'Eye Tilt')}</label><span class="ayn-cust-sval" data-val="eyeTilt">22°</span></div>
                <input type="range" data-key="eyeTilt" min="0" max="22" step="1" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label data-cust-i18n="custFaceGlow">${ct('custFaceGlow', 'Face Glow')}</label><span class="ayn-cust-sval" data-val="faceGlow">1.00</span></div>
                <input type="range" data-key="faceGlow" min="0.20" max="1.60" step="0.05" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label data-cust-i18n="custCenterGlow">${ct('custCenterGlow', 'Center Glow')}</label><span class="ayn-cust-sval" data-val="innerGlow">0.85</span></div>
                <input type="range" data-key="innerGlow" min="0.00" max="1.40" step="0.05" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label data-cust-i18n="custBreathing">${ct('custBreathing', 'Breathing')}</label><span class="ayn-cust-sval" data-val="breathAmp">1.00</span></div>
                <input type="range" data-key="breathAmp" min="0.20" max="1.80" step="0.05" />
              </div>
              <div class="ayn-cust-sfield">
                <div class="ayn-cust-shead"><label data-cust-i18n="custGoldDuration">${ct('custGoldDuration', 'Gold Arch Duration')}</label><span class="ayn-cust-sval" data-val="goldDuration">0.6s</span></div>
                <input type="range" data-key="goldDuration" min="0.6" max="4.0" step="0.2" />
              </div>
              <div class="ayn-cust-sfield" data-alien-only="1">
                <div class="ayn-cust-shead"><label data-cust-i18n="custConeTaper">${ct('custConeTaper', 'Cone Taper')}</label><span class="ayn-cust-sval" data-val="taper">0.34</span></div>
                <input type="range" data-key="taper" min="0.15" max="0.55" step="0.01" />
              </div>
              <div class="ayn-cust-sfield" data-alien-only="1">
                <div class="ayn-cust-shead"><label data-cust-i18n="custElongation">${ct('custElongation', 'Elongation')}</label><span class="ayn-cust-sval" data-val="elongation">1.14</span></div>
                <input type="range" data-key="elongation" min="1.00" max="1.30" step="0.01" />
              </div>
            </div>
          </section>
        </div>
        <div class="ayn-cust-footer">
          <button type="button" class="ayn-cust-fbtn-ghost" data-action="reset" data-cust-i18n="custReset">${ct('custReset', 'Reset Default')}</button>
          <button type="button" class="ayn-cust-fbtn-primary" data-action="copy" data-cust-i18n="custCopyJson">${ct('custCopyJson', 'Copy Config JSON')}</button>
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
        if (document.body) {
          if (!backdrop.isConnected) document.body.appendChild(backdrop);
          if (!drawer.isConnected) document.body.appendChild(drawer);
          if (!toast.isConnected) document.body.appendChild(toast);
        }
        isOpen = typeof next === 'boolean' ? next : !isOpen;
        if (isOpen) {
          syncUI(AynAppearanceStore.get());
        }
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

      function onDocumentClick(e) {
        const target = e.target;
        if (!target || !target.closest) return;

        const aynTrigger = target.closest('.ayn-cust-btn');
        if (aynTrigger) {
          e.preventDefault();
          setOpen();
          return;
        }

        const skinTrigger = target.closest('[data-skin-opt]');
        if (skinTrigger) {
          e.preventDefault();
          AynAppearanceStore.update({ theme: skinTrigger.dataset.skinOpt });
          return;
        }

        const footerAction = target.closest('[data-ayn-footer="true"] a, [data-ayn-footer="true"] button');
        if (footerAction) {
          const welcomeRoot = findWelcomeRoot();
          if (welcomeRoot) {
            ensureLegalModalsAboveWelcome(welcomeRoot);
            setTimeout(() => ensureLegalModalsAboveWelcome(welcomeRoot), 60);
          }
          setTimeout(() => updatePricingToZeroUsd(document.body), 60);
          setTimeout(() => updatePricingToZeroUsd(document.body), 200);
        }

        const clickedBtn = target.closest('button, a, [role="menuitem"]');
        if (clickedBtn) {
          const clickedTxt = clickedBtn.textContent || '';
          if (/重新引导|重新引導|初期ガイド|再体験|re-?onboard|welcome|guide/i.test(clickedTxt)) {
            ensureConfirmModalsAboveWorkbench();
            setTimeout(() => {
              ensureConfirmModalsAboveWorkbench();
              updateWelcomeScreen();
              syncUI(AynAppearanceStore.get());
            }, 60);
            setTimeout(() => {
              ensureConfirmModalsAboveWorkbench();
              updateWelcomeScreen();
            }, 220);
          } else if (/工作台|workspace|workbench|记录|記錄|历史|歷史|history|chat/i.test(clickedTxt)) {
          }
        }
      }

      function onDocumentChange(e) {
        if (AynAppearanceStore.isSyncingSelect()) return;
        const sel = e.target;
        if (!sel || sel.tagName !== 'SELECT') return;
     if (sel.id === 'topSkinSelect') return; // [theme-fix] 由 UI 的 change 处理器独占处理
        const selectedOpt = sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
        const valText = `${sel.value || ''} ${(selectedOpt && selectedOpt.textContent) || ''}`;
        if (/黑白|mono/i.test(valText)) {
          AynAppearanceStore.update({ theme: 'mono' });
        } else if (/暗黑|深色|dark/i.test(valText)) {
          AynAppearanceStore.update({ theme: 'dark' });
        } else if (/浅色|亮色|light/i.test(valText)) {
          AynAppearanceStore.update({ theme: 'light' });
        }
        // Re-apply More & Close icons immediately after language selector updates DOM text
        requestAnimationFrame(() => {
          convertMoreButtonToIcon();
          convertCloseButtonsToIcons();
          cleanupMoreMenu();
        });
        setTimeout(() => {
          convertMoreButtonToIcon();
          convertCloseButtonsToIcons();
          cleanupMoreMenu();
        }, 60);
      }

      document.addEventListener('click', onDocumentClick, false);
      document.addEventListener('change', onDocumentChange, false);
      drawer.querySelector('.ayn-cust-close').addEventListener('click', () => setOpen(false));
      backdrop.addEventListener('click', () => setOpen(false));
      globalScope.addEventListener('keydown', onKeyDown);

      function syncUI(cfg) {
        const activeTheme = (cfg.theme === 'light' || cfg.theme === 'dark' || cfg.theme === 'mono') ? cfg.theme : 'mono';        const isClassic = cfg.shape === 'classic';
        drawer.querySelector('[data-role="themeTag"]').textContent = activeTheme === 'dark'
          ? ct('custThemeTagDark', 'Dark')
          : (activeTheme === 'mono' ? ct('custThemeTagMono', 'Ink Mono') : ct('custThemeTagLight', 'Light'));
        drawer.querySelector('[data-role="shapeTag"]').textContent = getShapeLabel(cfg.shape);
        drawer.querySelector('[data-role="presetTag"]').textContent = isClassic
          ? ct('custOriginalEmerald', 'Original Emerald')
          : (AYN_PRESETS[cfg.preset] || AYN_PRESETS.twilight_violet).name;

        const presetSec = drawer.querySelector('[data-preset-section="1"]');
        if (presetSec) {
          presetSec.style.opacity = isClassic ? '0.52' : '1';
        }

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

        clearTimeout(logoSyncTimer);
        logoSyncTimer = setTimeout(() => {
          syncFixedBrandLogosForTheme();
        }, 20);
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
          showToast(ct('custToastPreviewGold', 'Replaying golden arch progress'));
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
        showToast(ct('custToastReset', 'Reset to default (Dark · Classic Green Orb)'));
      });

      drawer.querySelector('[data-action="copy"]').addEventListener('click', () => {
        const json = AynAppearanceStore.exportJSON(opts.orb ? opts.orb.workMode : false);
        const fallbackCopy = () => {
          const ta = document.createElement('textarea');
          ta.value = json;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand('copy');
            showToast(ct('custToastCopied', 'Copied Ayn appearance JSON'));
          } catch (err) {
            showToast(ct('custToastCopyFail', 'Copy failed — check browser permissions'));
          }
          ta.remove();
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(json)
            .then(() => showToast(ct('custToastCopied', 'Copied Ayn appearance JSON')))
            .catch(fallbackCopy);
        } else {
          fallbackCopy();
        }
      });

      let domObserver = null;
      let observerTimer = 0;
      let isSyncingDom = false;
      if (typeof MutationObserver !== 'undefined') {
        domObserver = new MutationObserver(() => {
          if (isSyncingDom) return;
          clearTimeout(observerTimer);
          observerTimer = setTimeout(() => {
            isSyncingDom = true;
            try {
              convertMoreButtonToIcon();
              attachTopBarButton();
              cleanupMoreMenu();
              convertCloseButtonsToIcons();
        syncFixedBrandLogosForTheme();
              updateWelcomeScreen();
              updatePricingToZeroUsd(document.body);
              ensureConfirmModalsAboveWorkbench();
            } catch (err) {
              console.error('[AynCustomizer] DOM sync error:', err);
            } finally {
              isSyncingDom = false;
            }
          }, 80);
        });
        domObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
      }

      const unsub = AynAppearanceStore.subscribe(syncUI);
      isSyncingDom = true;
      try {
        [
          convertMoreButtonToIcon,
          attachTopBarButton,
          cleanupMoreMenu,
          convertCloseButtonsToIcons,
          syncFixedBrandLogosForTheme,
          updateWelcomeScreen,
          () => updatePricingToZeroUsd(document.body),
          ensureConfirmModalsAboveWorkbench,
          () => syncUI(AynAppearanceStore.get())
        ].forEach(fn => {
          try { fn(); } catch (err) { console.error('[AynCustomizer] init step error:', err); }
        });
      } finally {
        isSyncingDom = false;
      }

      const refreshLanguage = () => {
        drawer.querySelectorAll('[data-cust-i18n]').forEach(el => {
          const key = el.getAttribute('data-cust-i18n');
          if (!key) return;
          const val = ct(key, '');
          if (val) el.textContent = val;
        });
        const closeBtn = drawer.querySelector('.ayn-cust-close');
        if (closeBtn) {
          const cLbl = ct('custCloseTitle', 'Close');
          closeBtn.title = cLbl;
          closeBtn.setAttribute('aria-label', cLbl);
        }
        const cornerGroup = document.querySelector('.ayn-welcome-corner-skin');
        if (cornerGroup) {
          cornerGroup.setAttribute('aria-label', ct('welcomeSkinGroupAria', 'Appearance Skin'));
          const bLight = cornerGroup.querySelector('[data-skin-opt="light"]');
          const bDark = cornerGroup.querySelector('[data-skin-opt="dark"]');
          const bMono = cornerGroup.querySelector('[data-skin-opt="mono"]');
          if (bLight) { const l = ct('welcomeSkinLight', 'Light Skin'); bLight.title = l; bLight.setAttribute('aria-label', l); }
          if (bDark) { const d = ct('welcomeSkinDark', 'Dark Skin'); bDark.title = d; bDark.setAttribute('aria-label', d); }
          if (bMono) { const m = ct('welcomeSkinMono', 'Mono Skin'); bMono.title = m; bMono.setAttribute('aria-label', m); }
        }
        syncUI(AynAppearanceStore.get());
      };

      const instance = {
        open: () => setOpen(true),
        close: () => setOpen(false),
        toggle: () => setOpen(),
        refreshLanguage: refreshLanguage,
        syncLogos: () => {
          syncFixedBrandLogosForTheme();
        },
        destroy: () => {
          unsub();
          if (domObserver) domObserver.disconnect();
          if (welcomeAttrObserver) welcomeAttrObserver.disconnect();
          clearTimeout(observerTimer);
          miniOrb.destroy();
          clearTimeout(toastTimer);
          clearTimeout(logoSyncTimer);
          document.removeEventListener('click', onDocumentClick, false);
          document.removeEventListener('change', onDocumentChange, false);
          globalScope.removeEventListener('keydown', onKeyDown);
          globalScope.removeEventListener('resize', onWindowResize);
          btn.remove();
          dedupeAynTriggerButtons();
          document.querySelectorAll('.ayn-welcome-skin-bar, .ayn-welcome-corner-skin, img[data-ayn-synced-logo="clone"], img[data-ayn-synced-logo="badge"]').forEach(el => el.remove());
          document.querySelectorAll('[data-ayn-replaced-logo="true"]').forEach(el => {
            el.style.display = '';
            el.removeAttribute('data-ayn-replaced-logo');
          });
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


  if (typeof document !== 'undefined') {
    const ensureAynCustomizerAutoMounted = () => {
      try {
        if (!AynCustomizer._activeInstance && document.body) {
          AynCustomizer.mount({ orb: globalScope.orb || null });
        }
      } catch (err) {
        console.error('[AynCustomizer] auto-mount error:', err);
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', ensureAynCustomizerAutoMounted, { once: true });
    } else {
      setTimeout(ensureAynCustomizerAutoMounted, 0);
    }
    globalScope.addEventListener('load', ensureAynCustomizerAutoMounted, { once: true });
  }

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