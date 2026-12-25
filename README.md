# Ayuni (Ayn) Web

**Private, local-first AI assistant and minimalist reading/writing studio** designed for zero-build static hosting on Cloudflare Pages.

All conversations, writing drafts, bookmarks, memory vault entries, and API keys are stored locally in your browser (`localStorage` / `IndexedDB`). A lightweight Cloudflare Pages Function (`/api/fetch`) provides edge-cached web reading and CORS-safe remote Markdown fetching.

---

## Features

- **Dual-Brain Multi-Provider Architecture (BYOK)**: Supports Gemini, Anthropic (Claude), OpenAI (GPT), Qwen, DeepSeek, and local Ollama. Configure separate **Fast** (conversation & tool calling) and **Slow** (deep background tasks) models in `js/config/models-config.js`.
- **Voice & Text Stage**: Interactive Cyber-Arc orb with Web Speech voice input/output and text chat modes.
- **Unified Reading & Writing Studio**:
  - Read local **PDF, Markdown (`.md`), TXT, Word (`.docx`), Excel (`.xlsx`/`.xls`), and CSV** files directly in the browser.
  - Import **remote Markdown (`.md` / `.markdown`)** URLs (automatically converts GitHub `blob` URLs to raw links and falls back to `/api/fetch?mode=raw_md` when CORS is blocked).
  - Free-writing Markdown canvas with inline `/` AI formatting commands and selection quick actions (`Format MD`, `Polish`, `Explain`, `Quote`).
- **Background Task Brain**: Run deep research tasks asynchronously and monitor progress from the top Activity Island popover.
- **Themes & Localization**: Built-in `dark`, `light`, and `mono` themes with multi-language UI support.

---

## Local Development (Wrangler)

Because Ayuni Web uses a Cloudflare Pages Function (`functions/api/fetch.js`) to handle `/api/fetch` requests (web page extraction and remote `.md` CORS proxy), **local development must be started with Cloudflare Wrangler** rather than a plain static file server.

### Prerequisites

- **Node.js** 18+ (includes `npx`)
- **Wrangler CLI** (used via `npx`, or install globally with `npm install -g wrangler`)

### Start Locally

Run the following command from the project root directory:

```bash
npx wrangler pages dev .
```

By default, Wrangler starts the local server at `http://localhost:8788` and automatically mounts `functions/api/fetch.js` at `http://localhost:8788/api/fetch`.

#### Useful Options

```bash
# Specify a custom port
npx wrangler pages dev . --port 8788

# Enable automatic live reload on file changes
npx wrangler pages dev . --live-reload
```

#### Optional Environment Variables (`.dev.vars`)

If you want `/api/fetch` to authenticate with Jina Reader (`r.jina.ai`) during fallback fetches, create a `.dev.vars` file in the project root (do **not** commit this file):

```ini
JINA_API_KEY=your_jina_api_key_here
```

#### Local Testing Tips

- **Bypassing browser cache**: After updating JS/CSS files, open DevTools (`Network` tab) and check **Disable cache**, or perform a hard refresh (`Cmd/Ctrl + Shift + R`).
- **Testing fresh default configs**: Open an incognito/private window to verify first-run defaults without existing `localStorage` state.

---

## Deployment (Cloudflare Pages)

### Option 1: GitHub Integration (Recommended)

Connect your repository to **Cloudflare Pages**:

- **Build command**: *(leave empty for zero-build static deployment)*
- **Build output directory**: `.` (root directory)

Cloudflare Pages automatically detects and deploys `functions/api/fetch.js` alongside the static assets.

### Option 2: Direct CLI Deployment via Wrangler

```bash
npx wrangler pages deploy . --project-name <your-pages-project-name>
```

---

## Default Model Configuration

Provider presets and default models are maintained in `js/config/models-config.js`. Default Fast models are tuned for reliable instruction following and tool calling, while ultra-lightweight models remain selectable in `fastPresets`.

| Provider | Default Fast Model (`defaultModel`) | Default Slow Model (`defaultTaskModel`) |
| :--- | :--- | :--- |
| **Gemini** *(default)* | `gemini-4-hydrogen` | `gemini-4-carbon` |
| **Anthropic** | `claude-sonnet-5-5` | `claude-sonnet-5-5` |
| **GPT (OpenAI)** | `gpt-6-astra` | `gpt-6.1-sol` |
| **Qwen** | `qwen3.7-plus` | `qwen3.8-max` |
| **DeepSeek** | `deepseek-chat` | `deepseek-v4-pro` |
| **Ollama** *(local)* | `qwen2.5:7b` | `qwen2.5:14b` |

> Note: Existing users with saved provider settings in browser `localStorage` keep their current configuration unless they reset settings or switch models manually.

---

## Project Structure

```text
.
├── index.html                    # Main application entry
├── css/
│   └── main.css                  # Core styles & dark/light/mono themes
├── js/
│   ├── config/
│   │   ├── models-config.js      # Provider presets & default Fast/Slow models
│   │   └── i18n-patch.js         # Multi-language strings
│   ├── services/
│   │   ├── remote-md.js          # Remote .md/.markdown import & CORS fallback
│   │   ├── task-brain.js         # Background task queue & activity monitor
│   │   └── ...                   # LLM client, conversation & storage services
│   └── ui/
│       ├── ui-controller.js      # Main stage & workspace UI controller
│       ├── unified-studio.js     # Reading & Writing Studio
│       └── brand-and-app-sync.js # Orb renderer & brand synchronization
└── functions/
    └── api/
        └── fetch.js              # Cloudflare Pages Function (/api/fetch)
```
