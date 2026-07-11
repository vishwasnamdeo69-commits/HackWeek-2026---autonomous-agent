# BrowserPilot AI

**An autonomous browser agent.** Describe a task in plain language — BrowserPilot plans it,
drives a real Playwright browser to execute it, streams every action live, and hands back a
structured report. Built for HackWeek 2026.

> Compare iPhone 15 prices on Amazon and Flipkart · Search GitHub for browser automation repos ·
> Fill a demo contact form · Search weather in Delhi — no automation code, just a sentence.

---

## Overview

BrowserPilot is a two-part system:

- **`backend/`** — the agent core. Turns a prompt into a step-by-step plan (via Gemini, OpenAI,
  or Claude — configurable, with a deterministic fallback planner so it works with zero API keys),
  then executes that plan with real Playwright browser automation, streaming progress over
  Server-Sent Events.
- **`frontend/`** — a premium AI-operator dashboard (React + TypeScript + Vite + Tailwind +
  Framer Motion) that composes tasks, shows a live browser preview, an animated execution
  timeline, results, and task history.

Nothing is mocked: the browser really launches, really navigates, really clicks and types.

## Architecture

```
                     ┌──────────────────────────────┐
   User prompt  ───► │  Frontend (React dashboard)   │
                     └──────────────┬────────────────┘
                                    │ POST /api/tasks · SSE /api/tasks/:id/stream
                                    ▼
                     ┌──────────────────────────────┐
                     │        Express API            │
                     └──────────────┬────────────────┘
                                    ▼
                     ┌──────────────────────────────┐
                     │  planner.ts                   │  AI provider (Gemini / OpenAI / Claude)
                     │  → TaskPlan { goal, steps[] }  │  or heuristicPlanner.ts fallback
                     └──────────────┬────────────────┘
                                    ▼
                     ┌──────────────────────────────┐
                     │  executionEngine.ts            │
                     │  for each step:                │
                     │   actionExecutor → domAnalyzer  │──► BrowserController (Playwright)
                     │   retries · live events         │
                     └──────────────┬────────────────┘
                                    ▼
                     ┌──────────────────────────────┐
                     │  resultFormatter + AI summary  │──► historyStore (data/history.json)
                     └──────────────────────────────┘
```

## Folder structure

```
BrowserPilot/
├── backend/
│   └── src/
│       ├── agent/       planner, heuristic fallback planner, execution engine, event bus
│       ├── browser/     Playwright controller, action executor, DOM analyzer, selectors
│       ├── services/    AI providers (gemini/openai/claude), history store, task store
│       ├── routes/      REST + SSE endpoints
│       └── config/      environment loading
├── frontend/
│   └── src/
│       ├── components/  hero, composer, dashboard, preview, timeline, results, history
│       ├── store/       zustand task store (live execution state)
│       ├── hooks/       SSE stream hook, reduced-motion hook
│       └── utils/       API client, export (md/json/txt), formatting
├── LICENSE
└── README.md
```

## Setup

### 1. Backend

```bash
cd backend
npm install
npm run playwright:install
cp .env.example .env      # set AI_PROVIDER=gemini and GEMINI_API_KEY (or openai/claude)
npm run dev                # http://localhost:4000
```

No API key yet? Leave `.env` as-is — the backend automatically falls back to a deterministic
planner covering all the demo workflows below, so it's fully runnable with zero AI spend.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env      # VITE_API_BASE_URL=http://localhost:4000
npm run dev                # http://localhost:5173
```

Open `http://localhost:5173`, type a task, hit **Run task**.

## Configuring an AI provider

Set `AI_PROVIDER` in `backend/.env` to `gemini`, `openai`, or `claude`, then fill in the
matching key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`). All three
providers implement the same planning/summarizing interface, so switching is a one-line
env change — no code changes.

## Example prompts

- `Compare iPhone 15 prices on Amazon and Flipkart`
- `Search GitHub for browser automation repositories`
- `Search weather in Delhi`
- `Fill a demo contact form`
- `Search best gaming laptop under ₹80,000`

## Demo mode

Set `BROWSER_HEADLESS=false` in `backend/.env` to watch the real Chromium window drive
itself during a live demo, instead of running invisibly.

## Screenshots

_Add screenshots of the hero, live browser preview, and execution timeline here before
submitting._

## Demo video

_Add a short screen recording link here (task composer → live execution → results)._

## Known limitations

- Some e-commerce sites employ anti-bot protections that can block or CAPTCHA automated
  browsers; the agent retries with alternative selectors and reports failures gracefully
  rather than crashing.
- The heuristic fallback planner covers the demo workflow patterns well but is less flexible
  than an AI-generated plan for entirely novel task phrasing.
- Task history is stored in a local JSON file (`backend/data/history.json`) — fine for a
  HackWeek demo, but a real deployment would move this to a database.

## Future roadmap

- Voice command input
- Multi-agent collaboration on independent sub-tasks
- Parallel browser tabs for faster multi-site comparisons
- Scheduled / recurring automations
- Session recording and playback

## License

MIT — see [LICENSE](./LICENSE).
