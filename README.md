# Ayn (`All you need is Ayn`)

Local-first, voice-driven AI assistant web application. Zero build step (`npm`-free) — deploy directly to Cloudflare Pages, GitHub Pages, or run locally with Python.

## Directory Structure

```text
.
├── index.html                  # App shell & module entry
├── css/
│   └── main.css                # Full dark glassmorphism stylesheet
└── js/
    ├── config/
    │   ├── app-config.js       # Version, DEBUG_MODE, ORB_THEME
    │   ├── services.js         # Externalized query service URLs & i18n keys
    │   ├── i18n.js             # 7-language dictionary & t() helper
    │   └── constants.js        # Storage keys, LLM provider presets, personas
    ├── core/
    │   ├── storage.js          # Safe localStorage wrapper
    │   ├── brand.js            # Brand & provider SVG logos, favicon/manifest
    │   ├── store-and-state.js  # Logger, Store, SkillStore, BookmarkStore, AppState
    │   └── orb-renderer.js     # Canvas orb renderer
    ├── audio/
    │   └── voice-io.js         # Mic AnalyserNode, Web Speech STT & TTS
    ├── services/
    │   ├── llm.js              # Multi-provider BYOK LLM adapter
    │   ├── realtime-data.js    # ServiceRegistry & RealtimeDataService
    │   ├── profile.js          # Long-term UserProfile
    │   ├── lock-screen.js      # Salted SHA-256 LockManager
    │   ├── task-brain.js       # TaskBrain, PDF reader, WebFetcher
    │   ├── conversation.js     # Full-duplex Conversation state machine
    │   ├── help-guide.js       # HelpGuide modal & guided chat
    │   └── compliance.js       # Legal & Compliance modal
    └── ui/
        ├── ui-controller.js    # UI rendering & interaction controller
        └── bootstrap.js        # App initialization & background scheduler
```

## Local Run

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` in Chrome, Edge, or Safari.
