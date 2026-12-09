# EventPilot AI

> **Three agents. One reliable event plan.**

EventPilot AI turns basic event constraints (`eventType`, `eventDate`, budget in ₹, `guestCount`, `coordinatorCount`) into a coordinated run-of-day schedule, itemized budget, and dated checklist. Before you execute, a deterministic TypeScript verification engine and an independent AI auditor catch broken math, overlaps, and staffing bottlenecks and auto-correct them in a bounded repair loop.

- **Live Demo:** [Live Demo](<YOUR_VERCEL_URL>)
- **Tech Stack:** Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · Zod v4 · Gemini (`@google/genai`, `gemini-3.5-flash-lite`) · Vitest

---

## The Problem & Why EventPilot AI Is Different

- **The Problem:** Event decisions are tightly coupled—changing guest count, budget, or coordinator headcount silently breaks catering floors, schedules, and task ownership. Standard AI chatbots generate static text without verifying whether their own numbers, timelines, or team assignments actually work.
- **Our Differentiator ("Verified Planning, Not Generated Planning"):** Instead of three disconnected chat outputs, all three agents share one strict Zod-validated plan state (`lib/schema.ts`) backed by a **deterministic TypeScript verification engine** (`V1`–`V14` in `lib/validators.ts`) and a bounded **Autonomous Self-Correction Loop** (`lib/orchestrator.ts`).

---

## How the Agent Trio Works

```mermaid
flowchart LR
  I["Event Input"] --> F{"Feasible?"}
  F -->|No| S["Stop: Min Budget & Max Guests"]
  F -->|Yes| M["Mastermind (Roles & Tasks)"]
  M --> W["Workhorse (Schedule, Budget & Checklist)"]
  W --> D["Devil's Advocate (V1-V14 Rules + AI Audit)"]
  D --> Q{"Critical issues & rounds under 2?"}
  Q -->|Yes| R["Workhorse Repair (Targeted Fix)"]
  R --> D
  Q -->|No| P["Verified Plan + Readiness Score"]
```

| Agent / Engine | Source | Exact Responsibility |
|---|---|---|
| **Mastermind** | `buildMastermindPrompt` | Decomposes the event into 8–14 concrete tasks (`daysBeforeEvent`, acyclic `dependsOn[]`), `risksToWatch[]`, and roles capped to `coordinatorCount`. |
| **Workhorse** | `buildWorkhorsePrompt` & `buildRepairPrompt` | Builds the 24-hour schedule, ₹ budget lines (`quantity × unitCost` only), and dated checklist—and executes targeted repairs preserving unchanged IDs. |
| **Devil's Advocate** | `runCodeChecks` (`V1`–`V14`) + `buildCriticPrompt` | Code verifies budget ceiling, contingency, food floor, time windows, room/owner overlaps, task DAG/dates, coordinator headcount, concurrent sessions, workload balance, and staffing ratio; AI audits safety, buffers, and crowd flow. |

---

## Key Features

- **Autonomous Self-Correction Loop:** Runs deterministic checks + AI audit and triggers up to **2 repair rounds** (`lib/orchestrator.ts`). Computes exact diffs in code (`diffDrafts`), renders plain-English field-level changes on `/plan/review`, suppresses no-op diffs, surfaces unresolvable trade-offs under **Needs Your Decision** with **"Mark as Handled"**, and includes **"Inject a clash"** to test overlap detection and repair live.
- **Deterministic Readiness Score (0–100):** Computed purely in code (`passedCount / totalCount * 100`) from 14 TypeScript validators (`V1`–`V14`)—never guessed by an LLM. Zero AI calls are made if `foodFloor × guestCount + 5% contingency > budget` (shows exact minimum viable budget and max feasible guests instead).
- **Coordinator & Workload Intelligence:** Enforces `coordinatorCount` (1–50) across Mastermind role caps, Workhorse assignment, `V11`–`V14` checks (unique role cap, peak concurrent session limit, workload balance, and `> 60:1` crowd-to-coordinator advisory), **Team Workload** bars on `/plan`, and coordinator filter pills on `/plan/schedule` and `/plan/checklist`.
- **What-If Stress Test Simulator:** Adjust **Guests** (`+50 Guests`), **Budget** (`Budget -20%`), **Coordinators** (`-2 Coordinators`), or custom numbers on `/plan/budget` (`stressTestPlan`); reruns feasibility, deterministic checks, critic, and repair without regenerating Mastermind tasks.
- **Multi-Page Executive Workspace:**
  - `/` — Event setup with 4 one-click presets (`TechFest`, `Workshop`, `Birthday`, `Tight budget`), 5 crisp inputs, collapsible optional constraints, and 3-step live progress.
  - `/plan` — Overview with Readiness Score, Budget/Schedule/Tasks KPIs, Feasibility recovery card (when unviable), Needs Attention actions, 1-line auto-fix summary, and Team Workload.
  - `/plan/schedule` — Chronological timeline with durations, conflict badge, and coordinator filter pills.
  - `/plan/budget` — Segmented category bar, itemized ₹ table (rationales via hover tooltip, labeled *AI estimates*), and What-If simulator.
  - `/plan/checklist` — Phase-grouped tasks (`Early Prep`, `Final Week`, `Event Day`), IST due dates, resolved dependency names, `All / Pending / Done` tabs, and coordinator filter pills.
  - `/plan/review` — Plain-English Needs Your Decision list, grouped Auto-Fixes Applied, **"Inject a clash"**, and collapsed Agent Summary.
- **Local Persistence & Export:** Automatic `localStorage` persistence (`eventpilot-workspace-v1` via `PlanProvider`) and 3 export options: **Copy Markdown** (including Team Responsibilities Summary), **Copy JSON**, and **Print** (`@media print` stylesheet).

---

## Quick Start & Deployment

### Prerequisites
- **Node.js** 20+ LTS (matches `@types/node` `^22.0.0`)
- **Gemini API key** (`GEMINI_API_KEY`, configured in `.env.example` with `GEMINI_MODEL=gemini-3.5-flash-lite`)

### Run Locally

```bash
git clone https://github.com/Dipesh562/EventPilot-AI.git
cd EventPilot-AI
npm install
cp .env.example .env.local
# Edit .env.local and add GEMINI_API_KEY (keep GEMINI_MODEL=gemini-3.5-flash-lite)
npm run dev
```

*(On Windows PowerShell, use `Copy-Item .env.example .env.local`.)* Open **http://localhost:3000**.

### Run Tests & Build

```bash
npm test       # Vitest (39 tests: validators, orchestrator loop, API route, review helpers)
npm run typecheck
npm run build
```

### Deploy to Vercel
1. Import the GitHub repository into **Vercel**.
2. Add Environment Variables matching `.env.example`: `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite`.
3. Deploy and verify the live URL in a private browser window.

---

## Project Structure

```text
├── app/
│   ├── api/agent/
│   │   ├── route.ts            # POST /api/agent (150 KB cap, Zod + date/feasibility gates, Gemini SDK)
│   │   └── route.test.ts       # API validation and error-handling tests
│   ├── plan/
│   │   ├── page.tsx            # /plan — Executive Overview & Team Workload
│   │   ├── schedule/page.tsx   # /plan/schedule — Timeline & coordinator filter
│   │   ├── budget/page.tsx     # /plan/budget — Segmented bar, table & What-If simulator
│   │   ├── checklist/page.tsx  # /plan/checklist — Phase checklist, IST dates & filters
│   │   └── review/
│   │       ├── page.tsx        # /plan/review — Decisions, plain-English fixes & Inject clash
│   │       └── review-helpers.test.ts
│   ├── globals.css             # Theme tokens, tabular numerals & print styles
│   ├── layout.tsx              # Inter font & PlanProvider wrapper
│   └── page.tsx                # / — Event setup & 3-step live generation screen
├── components/
│   ├── AppShell.tsx            # Slim sidebar/mobile nav, Export menu & New Event
│   ├── EventForm.tsx           # Presets, 5 core inputs, optional drawer & Zod validation
│   └── review-helpers.ts       # Plain-English diff parser & no-op suppression
├── lib/
│   ├── schema.ts               # Zod schemas, defaults, date/time helpers & presets
│   ├── validators.ts           # Feasibility gate, V1–V14 rules, diffDrafts & clash injection
│   ├── validators.test.ts      # Deterministic validator, staffing & diff unit tests
│   ├── orchestrator.ts         # Bounded 2-round loop, stressTestPlan & injectClashAndRepair
│   ├── orchestrator.test.ts    # Fake-agent loop, critic failure & infeasibility tests
│   ├── prompts.ts              # Builder functions wrapping <event_data> for the 3 agents
│   ├── llm.ts                  # Server-side @google/genai wrapper (45s timeout, 1 schema retry)
│   ├── export.ts               # Markdown exporter with Team Responsibilities Summary
│   └── plan-context.tsx        # Client state, Scenario runner & localStorage persistence
├── PROMPTS.md                  # Canonical runtime system prompt specification
├── README.md
├── .env.example
├── next.config.ts
├── package.json
└── vitest.config.ts
```

---

## Recommended Demo Flow (2 Minutes)

1. **Test Presets & Instant Feasibility:** On `/`, click **TechFest** (`300 guests · ₹50,000 · 8 coordinators`) and watch the 3-step build and verification flow finish on `/plan`. To demonstrate the zero-AI feasibility gate, try **Tight budget** (`300 guests · ₹15,000`) or set **300 guests, 2 coordinators** to trigger staffing intelligence.
2. **Inspect Overview (`/plan`):** Review the deterministic **Readiness Score**, **Team Workload** distribution bars, **Needs Attention** actions (if any), and the 1-line auto-fix summary.
3. **Inspect Self-Correction (`/plan/review`):** See plain-English field-level repairs grouped by problem, then click **"Inject a clash"** to overlap two sessions in code and watch Devil's Advocate catch it and Workhorse repair it.
4. **Stress-Test & Export (`/plan/budget`):** Click **+50 Guests** or **-2 Coordinators** and hit **Re-check** to trigger a targeted re-audit without calling Mastermind, filter `/plan/schedule` or `/plan/checklist` by coordinator, and click **Export → Copy Markdown**.

---

## Key Prompts Used (Problem Statement to Production)

All runtime agent system prompts live in [lib/prompts.ts](./lib/prompts.ts) and are documented canonically in [PROMPTS.md](./PROMPTS.md). Below are the pivotal product and engineering prompts that shaped EventPilot AI:

<details>
<summary><strong>Stage 1 — Deep Problem Analysis & Scoping</strong></summary>

- **Goal:** Deconstruct the "Agent Trio" event planner challenge before writing code—identify core pain points (budget drift, hidden task dependency cycles, schedule overlaps), target users, explicit facts vs. assumptions, and what separates a genuine collaborative loop from a 3-prompt wrapper.
- **Outcome:** Separated planning cleanly into Mastermind (structure), Workhorse (operations), and Devil's Advocate (verification), establishing user assumptions (`foodFloorPerGuest`, budget) up front.

</details>

<details>
<summary><strong>Stage 2 — Market & Competitor Research</strong></summary>

- **Goal:** Benchmark existing event tools (Eventbrite, Cvent, Planning Pod, Airtable, Eventio) to uncover where a lightweight AI planner adds real differentiation.
- **Outcome:** Shifted positioning from generic event management to *verified event decision intelligence*—catching unrealistic constraints before execution.

</details>

<details>
<summary><strong>Stage 3 — Product Differentiation & MVP Feature Lock</strong></summary>

- **Goal:** Score candidate features on user value, originality, 4-hour feasibility, and demo impact; lock the MVP around high-signal verification workflows while cutting out-of-scope bloat (auth, DB, vendor payments).
- **Outcome:** Locked three flagship differentiators: **Autonomous Self-Correction Loop**, **Deterministic Readiness Score**, and **What-If Stress Simulator**.

</details>

<details>
<summary><strong>Stage 4 — System Architecture & 4-Hour Blueprint</strong></summary>

- **Prompt Summary:** *"Act as a principal software architect specialising in rapid AI-powered application development. Design the simplest reliable architecture for EventPilot AI + Autonomous Self-Correction Engine covering stack, shared JSON schema, hybrid AI + deterministic validation pipeline, API endpoints, failure handling, and a phased build sequence."*
- **Outcome:** Single-repo Next.js App Router + strict TypeScript + Zod (`lib/schema.ts`) + pure `validators.ts` (`V1`–`V14`) + bounded 2-round `orchestrator.ts` + stateless Vercel deployment.

</details>

<details>
<summary><strong>Stage 5 — Production Multi-Page UX & Plain-English Review Redesign</strong></summary>

- **Prompt Summary:** *"Transform the prototype into a calm, production-ready multi-page Next.js app. Remove raw background logs, duplicate diff panels, internal IDs, and broken no-op red→green diffs. Surface clear 'Needs Your Decision' actions and field-level plain-English fixes across dedicated Overview, Schedule, Budget, Checklist, and Review pages."*
- **Outcome:** Implemented `PlanProvider` with `localStorage` persistence and 6 focused views (`/`, `/plan`, `/plan/schedule`, `/plan/budget`, `/plan/checklist`, `/plan/review`) with human-readable diff parsing (`components/review-helpers.ts`).

</details>

<details>
<summary><strong>Stage 6 — Event Coordinators & Staffing Intelligence</strong></summary>

- **Prompt Summary:** *"Add `coordinatorCount` end-to-end across Zod schemas, all three agent prompts, deterministic validators (role headcount cap, same-coordinator double-booking, workload balance, guest-to-coordinator ratio), What-If simulation, per-coordinator filters, export, and Vitest unit tests."*
- **Outcome:** Added `coordinatorCount` (`1–50`, backward-compatible defaults), checks `V11`–`V14`, coordinator filter pills across Schedule/Checklist, Team Workload visualization on `/plan`, and grouped Team Responsibilities Summary in Markdown exports.

</details>

<details>
<summary><strong>Stage 7 — Final Minimalist Polish (Stitch) & Repo Cleanup</strong></summary>

- **Prompt Summary:** *"Audit and remove duplicate planning docs, dead code, and unused assets; apply a minimalist Stitch-guided UI design system; enforce an aggressive copy diet eliminating paragraphs and jargon while keeping 100% of core features and tests passing."*
- **Outcome:** Removed redundant planning/doc clutter and legacy components, standardized the minimalist Inter/slate SaaS palette via Stitch (`AppShell.tsx` + 6 streamlined routes), and kept all 39 Vitest tests passing.

</details>

<details>
<summary><strong>Stage 8 — Runtime Agent System Prompts (<code>lib/prompts.ts</code> / <code>PROMPTS.md</code>)</strong></summary>

- **Shared Preamble:** Isolates user data inside `<event_data>` tags (preventing prompt injection), enforces JSON-only output matching Zod schemas, labels all ₹ costs as estimates, and forbids claiming anything is booked.
- **Mastermind (`buildMastermindPrompt`):** Produces 8–14 tasks (`daysBeforeEvent`, acyclic `dependsOn[]`), risks, and `<= coordinatorCount` roles.
- **Workhorse (`buildWorkhorsePrompt` & `buildRepairPrompt`):** Generates and repairs schedules, `quantity × unitCost` budgets, and checklists without dropping food floors or the 5% contingency reserve.
- **Devil's Advocate (`buildCriticPrompt`):** Audits safety, buffers, crowd flow, and coordinator bandwidth (max 6 evidence-cited issues, resolves prior AI issues only via `resolvedIds[]`).
- **Full Spec:** See [PROMPTS.md](./PROMPTS.md) and [lib/prompts.ts](./lib/prompts.ts).

</details>

---

## Transparency & Limitations

- Line-item budget prices are **AI estimates, not vendor quotes**; the minimum food spend per guest is the organiser's input assumption (`₹80/guest` default).
- Does not book vendors, process payments, or check real venue availability.
