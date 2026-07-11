# BrowserPilot AI — Backend (Agent Core)

The planning + browser-automation engine behind BrowserPilot AI. Given a natural-language
prompt, it plans a step-by-step browser workflow, executes it with a real Playwright-driven
Chromium instance, streams live progress over SSE, and produces a structured execution report.

## Architecture

```
POST /api/tasks {prompt}
        │
        ▼
   planner.ts ──(AI provider)──► Gemini / OpenAI / Claude
        │  (falls back to heuristicPlanner.ts if no key / call fails)
        ▼
   TaskPlan { goal, steps[] }
        │
        ▼
 executionEngine.ts  ──creates──►  BrowserController (Playwright)
        │
        ├─ for each step ─► actionExecutor.ts ─► domAnalyzer.ts (extraction)
        │                         │
        │                         └─ selectors.ts (per-site + generic fallbacks)
        │
        ├─ emits ExecutionEvents ─► eventBus.ts ─► GET /api/tasks/:id/stream (SSE)
        │
        └─ on completion ─► resultFormatter.ts ─► historyStore.ts (data/history.json)
```

Every task run gets its **own** `BrowserController` (its own browser/context/page), so
concurrent tasks never interfere with each other.

## Reliability features

- **Verified AI connectivity.** At startup the backend actually calls the configured
  provider with a trivial ping — not just "is a key string present" — and logs
  `✅ Gemini connected successfully` or `❌ Gemini API key invalid` accordingly. The
  heuristic planner is only ever used for legitimate reasons (no key, provider
  unavailable, timeout, rate limit) — a misconfigured key is logged loudly as an error,
  never silently swallowed.
- **Intent-based planning.** The planner (AI or heuristic) extracts the actual subject
  of a request instead of transcribing the sentence — "Can you check the price of
  iPhone 16 in Google?" becomes the query `"iPhone 16 price"`.
- **Direct site routing.** `src/browser/siteRegistry.ts` maps ~17 well-known sites
  (GitHub, Wikipedia, Amazon, Flipkart, StackOverflow, MDN, React docs, npm, YouTube,
  Reddit, Facebook, LinkedIn, X, Gmail, Google Docs, Hacker News, Vercel) to their home
  URLs. Both the heuristic planner and the AI system prompt route straight to a named
  site instead of going through Google, and `agent/planSanitizer.ts` rewrites any
  AI-produced step that still routes through a search engine when the step clearly
  names a known site — a safety net that holds even if the model doesn't fully comply.
- **CAPTCHA-aware execution.** `browser/captchaDetector.ts` checks the URL and page
  text after every navigation/search. If a CAPTCHA/verification page is detected, the
  engine stops retrying immediately, emits a `captcha_detected` SSE event, sets the
  task to `paused`, and polls the page until it clears (or the user stops the task) —
  then resumes the *same* step with no restart and no lost browser state.
- **Resilient search chain.** General web-search steps (no specific site named) try
  Google → DuckDuckGo → Bing in order via `browser/searchEngines.ts`, emitting a
  `search_engine_fallback` event if it had to hop engines. A CAPTCHA on any engine is
  surfaced immediately rather than silently hopping to the next one.
- **Organic-result selection.** `domAnalyzer.findFirstOrganicResult` waits for the
  real results container (not just `domcontentloaded`), then skips known
  sponsored/ad selectors before returning the first real result.

### CAPTCHA pause/resume, concretely

1. `captchaDetector.detectCaptcha()` runs after every navigate/search action, checking
   both the URL (`/sorry`, `recaptcha`, `cf-challenge`, ...) and a short scan of page
   text ("unusual traffic", "verify you are human", ...).
2. If detected, `executionEngine.handleCaptchaPause()` sets the task's status to
   `paused`, emits `captcha_detected` (with the reason + URL) over SSE, and calls
   `waitForCaptchaResolution()`, which polls every few seconds for up to 10 minutes.
3. The Playwright browser/context/page are never closed during this wait — same
   browser, same cookies, same tab.
4. Once the CAPTCHA clears (or the URL moves on), the engine emits `captcha_resolved`,
   sets the task back to `running`, and retries the *same step* fresh (not the whole
   plan) — nothing upstream is re-run.
5. If the user hits Stop while paused, the poll aborts immediately and the task ends
   as `stopped`.

**Limitation:** the frontend's browser preview is a stream of screenshots, not an
interactive frame — a human can only actually solve the CAPTCHA by looking at the
real Chromium window, which means this feature needs `BROWSER_HEADLESS=false` for a
live demo. In headless mode, CAPTCHA pauses will still be detected and reported
correctly, but nobody can click through them, so the wait will eventually time out.

## Setup

```bash
cd backend
npm install
npm run playwright:install   # downloads the Chromium binary Playwright drives
cp .env.example .env
# edit .env — set AI_PROVIDER and the matching API key (defaults to gemini)
npm run dev
```

The server starts on `http://localhost:4000` by default.

> **No API key configured?** The backend still works — `planner.ts` automatically falls
> back to `heuristicPlanner.ts`, a deterministic planner covering the demo workflows
> (product comparison, GitHub search, demo form fill, weather, generic search+summarize).
> This means the agent is fully runnable and demoable even with zero AI spend.

## API

| Method | Route                     | Description                                   |
|--------|---------------------------|------------------------------------------------|
| GET    | `/api/health`              | Provider + browser-mode status check           |
| POST   | `/api/tasks`                | Body `{ prompt }` — starts a new task run       |
| GET    | `/api/tasks`                | Lists recent in-memory task runs                |
| GET    | `/api/tasks/:id`            | Snapshot of a task's status/plan/result         |
| GET    | `/api/tasks/:id/stream`     | SSE stream of live `ExecutionEvent`s            |
| POST   | `/api/tasks/:id/stop`       | Cooperatively cancels a running task            |
| GET    | `/api/history?q=`           | Persisted task history (optionally filtered)    |
| DELETE | `/api/history/:id`          | Deletes a history entry                         |

### `ExecutionEvent` types streamed over SSE

`plan_created`, `step_started`, `step_retrying`, `step_completed`, `step_failed`,
`browser_state` (live screenshot/URL/title), `log`, `captcha_detected`,
`captcha_resolved`, `search_engine_fallback`, `task_completed`, `task_failed`,
`task_stopped`.

## Switching AI providers

Set `AI_PROVIDER` in `.env` to `gemini`, `openai`, or `claude`, and fill in the matching
`*_API_KEY`. All three providers implement the same `AIProvider` interface
(`generatePlan`, `summarize`) in `src/services/ai/`, so switching is a one-line env change
— no code changes required.

## Demo mode (no browser window)

By default `BROWSER_HEADLESS=true` runs Chromium invisibly. Set it to `false` in `.env`
to watch the real browser window drive itself — great for live HackWeek demos.

## Next step

The `frontend/` app (React + Vite + Tailwind dashboard) consumes this API and the SSE
stream to render the live timeline, browser preview, and results panels.
