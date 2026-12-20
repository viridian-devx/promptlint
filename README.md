# SlopClean *(Migrated to AntiSlop Studio)*

> **Notice — Merged into [AntiSlop Studio](https://github.com/Eric-gui-1/ai-slop-cleaner) v1.2.0:**
> All active development of both **SlopClean** (prose de-noiser for human readers) and **PromptLint** (prompt compiler/linter for AI models) now lives inside **[Eric-gui-1/ai-slop-cleaner](https://github.com/Eric-gui-1/ai-slop-cleaner)**. This repository is kept for historical reference.

**English** | [简体中文](./README.zh-CN.md)

A **zero-backend, privacy-first AI output de-noiser** written strictly for **human readers** — strip chatbot framing, corporate buzzwords, filler transitions, fence-sitting hedges, and robotic formatting while preserving natural paragraph rhythm and your real voice.

> **Not a prompt optimizer.** Prompt optimizers compile strict specs for *models* (`Task / Constraints / Output Format`). **SlopClean** edits prose for *humans*: it never inserts instruction templates, `{{placeholders}}`, or turns continuous essays into bullet checklists.

> **Repository note**: This project lives in the existing `Eric-gui-1/promptlint` repository so existing local links and bookmarks keep working.

---

## Features

- **Dual Engine — Works Without an API Key**
  - **Native Cleaner (No Key, Default)**: Instant in-browser regex & readability engine across **6 prose genres** (`Essay`, `Brief`, `Email`, `Social`, `Op-Ed`, `Reply`) with **6 toggleable cleaning rules** (`Cut Framing`, `Plain Words`, `Cut Fillers`, `Cut Hedging`, `Strip Emoji/Bold`, `Unwrap Lists to Prose`).
  - **Copy for Web AI**: One-click copies SlopClean's restrained copy-editor instructions + your draft so you can polish deeper in free ChatGPT, Claude, DeepSeek, or Gemini web chat.
  - **Optional BYOK (OpenAI-Compatible)**: Plug in your own endpoint & key (`DeepSeek`, `OpenAI`, `Gemini`, `OpenRouter`, `SiliconFlow`, or local `Ollama` with no key) stored strictly in browser `localStorage`.
- **5 Human-Voice Slop Categories**
  - `ai_framing` — Chatbot openers/closings (`"Certainly! Here is..."`, `"好的！希望这对你有帮助！"`) and formulaic wrap-ups (`"In conclusion,"`, `"总而言之，"`).
  - `buzzword` — Inflated AI/corporate clichés (`delve`, `leverage`, `synergy`, `赋能`, `抓手`, `闭环`, `颗粒度`).
  - `throat_clearing` — Padding transitions (`"In today's fast-paced world"`, `"值得注意的是"`).
  - `hedging` — Non-committal fence-sitting (`"It's a complex, nuanced topic"`, `"仁者见仁"`).
  - `mechanical_structure` — Bold-label stacks (`**Key point:**`), emoji clutter, em-dash overuse, and multi-line bullet lists in essays/emails.
- **Reader-Focused Metrics & Diff**
  - Circular **Human Voice Score (0–100)**, **estimated read time** (before → after), and **trim percentage** (`-37%`, `-66%`).
  - Unified **4-tab Inspector**: `Issues` (click any item to fix in place) · `Clean Prose` · `Light Trim` · `Diff` (word/char inline & side-by-side).
  - **Dropped-number guard**: Warns if a revised version loses key figures, percentages, or dates present in the original.
  - **Code & URL safety**: Masks fenced code blocks, inline backticks, and URLs so technical snippets and links are never mutated.
- **6 Built-in Bilingual Samples (Zero Key Demo)**
  - `AI Essay` · `Corp Brief` · `Stiff Email` · `Hype Post` · `Hedged Op-Ed` · `Chatty Reply` — ready to explore immediately in both English and Chinese.
- **Full Bilingual UI & Dual Themes**
  - Instant `中文 / EN` toggle + **Obsidian Dark** and **Gallery Light** modes.
- **Multi-Model Compare & Markdown Export**
  - Compare the native baseline against saved BYOK model profiles side by side; export clean Markdown reports and keep the last 10 runs in `localStorage`.

---

## Local Development

```bash
npm install
npm run dev      # Start Vite dev server
npm test         # Run Vitest unit & red-line simulation tests (27 tests)
npm run build    # TypeScript check + static production build (dist/)
npm run preview  # Preview the built app locally
```

---

## Tech Stack

- **Vite + React + TypeScript + Tailwind CSS**
- **`lucide-react`** — Crisp minimal UI icons
- **`diff`** — Word- and character-level inline/split Diff rendering
- **`vitest`** — Unit, edge-case, idempotency, and human-prose red-line tests

---

## Privacy & License

- **Zero backend**: Everything runs locally in your browser. API keys (if added) live only in `localStorage` and go directly to the endpoint you configure.
- **MIT License**
