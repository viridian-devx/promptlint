# PromptLint

**English** | [简体中文](./README.zh-CN.md)

> ESLint for AI prompts — lint flaws, strip fluff, lock guardrails, and inspect inline diffs in a zero-backend static web app.

PromptLint never forces an API key or locks features behind a server. It runs out of the box with a **bilingual (English / 简体中文) Native Engine** that detects anti-patterns, applies one-click `--fix` rewrites, builds structured specs, and bundles a copy-ready prompt for free Web AI chats. Power users can optionally plug in their own OpenAI-compatible key (BYOK) or local Ollama endpoint.

---

## Dual-Mode Architecture

| Mode | API Key | Cost | What You Get |
| --- | --- | --- | --- |
| **Native Engine (Default)** | None required | \$0 | 45+ bilingual lint rules, 6 conflict detectors, code-block masking, one-click `eslint --fix`, guardrail builder blocks, intent-aware Concise/Strict compilation, inline/split diff, and **Copy for Web AI** bundle. |
| **Own API Key (BYOK, Optional)** | Your key (or none for local Ollama) | Direct to provider | Deep semantic LLM rewrites, connection testing, `response_format` fallback retry, fault-tolerant JSON parsing, and side-by-side multi-model comparison. |

## Key Features

- **Full Bilingual UI & Engine (`EN` / `中文`)**: Instant language switcher in the header (persisted in `localStorage`). Both the interface, samples, lint diagnostics, fixer patches, compiler outputs, and Markdown exports work natively in English and Simplified Chinese — and prompt language is auto-detected independently of the UI locale.
- **6 Specialized Scenarios & Samples**: `General`, `Code`, `Agent` (prompt-injection isolation, tool-failure fallback, structured schema), `Analysis`, `Writing`, and `Academic` (no fabricated DOIs/citations, neutral tone). Each scenario ships with a curated bilingual sample.
- **Studio Craft UI**: Velvety obsidian dark mode and crisp gallery light mode with a circular clarity ring gauge, single unified `Issues | Concise | Strict Spec | Diff` inspector above the fold, and collapsible Guardrail Blocks.
- **Real-Time Static Checks & One-Click `--fix`**:
  - Detects vague qualifiers, fake personas, conversational filler, pep talk, 6 logical conflict pairs (length, tone, scope, audience, factuality, format), missing target reader, wall-of-text run-ons, and missing guardrails/formats.
  - Safely masks fenced ```` ``` ```` code blocks so code samples are never falsely flagged.
  - Click any issue to apply a deterministic fix in place while keeping the pre-fix text in the Diff view.
- **Guardrail Builder Blocks**: Toggle constraints and formats (`No Guessing`, `No Preamble`, `Source Only`, `Minimal Diff`, `Bullets ≤5`, `Table`, `JSON Only`, `≤ 150 Words`) directly into your draft.
- **Placeholder Protection**: Preserves `{{variables}}`, `{var}`, `<tag>`, and `[placeholders]`, and warns if an optimized rewrite drops any variable.
- **Multi-Model Compare & History**: Save multiple endpoint profiles to benchmark side-by-side against the Native Baseline. The last 10 runs are saved locally, and reports export cleanly to Markdown (`.md`).

## Supported BYOK Endpoints

| Provider | Base URL | Default Model | API Key |
| --- | --- | --- | --- |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | Required |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | Required |
| Gemini (OpenAI-compatible) | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` | Required |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini` | Required |
| SiliconFlow | `https://api.siliconflow.cn/v1` | `Qwen/Qwen2.5-72B-Instruct` | Required |
| Ollama (Local) | `http://localhost:11434/v1` | `qwen2.5:7b` | Not required |

> **Privacy**: API keys, profiles, history, theme, and language preferences stay exclusively in browser `localStorage`. Requests go directly from your browser to your configured endpoint with no intermediary server. For local Ollama, start with `OLLAMA_ORIGINS=*` if CORS blocks browser requests.

## Tech Stack

- React 18 + TypeScript (strict) + Vite 6
- Tailwind CSS 3 (RGB CSS-variable Graphite / Paper theme tokens)
- `lucide-react` & `diff` v9 (`diffWordsWithSpace` / `diffChars`)
- `vitest` v5 unit tests

## Local Development

```bash
npm install
npm run dev      # Start dev server (http://localhost:5173)
npm test         # Run unit tests
npm run build    # Typecheck + production build (dist/)
```

## Deployment (GitHub Pages / Vercel)

`vite.config.ts` sets `base: './'`, so the build works out of the box on Vercel, Netlify, or GitHub Pages. To automate GitHub Pages, copy [`docs/github-pages-workflow.yml.example`](./docs/github-pages-workflow.yml.example) to `.github/workflows/deploy.yml`, push to `main`, and select **GitHub Actions** under **Settings → Pages**.

## License

[MIT](./LICENSE)
