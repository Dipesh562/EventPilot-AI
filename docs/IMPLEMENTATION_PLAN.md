
# EventPilot AI — Implementation Plan

## 1. Workspace Audit & Current State

Inspected `d:\projectss\PROMPT HACKTHON`:
- **Existing documents:**
  - `EventPilot_PRD.md` — Product requirements, P0/P1/P2 scope, verification rules `V1`–`V10`, honesty & security criteria.
  - `EventPilot_Antigravity_Plan.md` — Approved stack, data contract, `POST /api/agent` contract, orchestrator loop, agent prompts, and UI design tokens.
- **Implemented before this work:** None (`package.json`, source files, tests, and `.env*` files did not exist).
- **Tooling verified:** Node `v24.18.0`, npm `11.16.0`, git `2.53.0`. `GEMINI_API_KEY` is not yet configured in the environment.

---

## 2. First Complete User Journey (Essential P0 Journey)

The essential end-to-end journey turns organiser inputs into a verified, revised event run sheet:

1. **Input & Validation (`F1`–`F3`):** Organiser selects a preset (`TechFest`, `Workshop`, `Birthday`, `Tight budget`) or fills `eventType`, `eventDate`, `budget` (₹), `guestCount`, `startTime` (default `10:00`), `durationHours` (default `6`), `foodFloorPerGuest` (default `₹80`), and `notes` (max 500 chars). Past dates, non-positive budgets/guests, and midnight-crossing windows are rejected on both client and server.
2. **Deterministic Feasibility Check (`F10`):** Before calling any AI model, code checks `guestCount * foodFloorPerGuest + ceil(budget * 0.05) <= budget`. If infeasible (such as `Tight budget`: 300 guests, ₹15,000, ₹80/guest), execution stops with **0 AI calls** and displays `"Not feasible as entered"`, minimum viable budget (₹25,264), and maximum feasible guests (178).
3. **Three-Agent Orchestration (`F4`–`F7`):** Client orchestrator drives `POST /api/agent` step by step:
   - **Mastermind:** Produces `roles[]`, 8–14 `tasks[]` (`id`, `ownerRole`, `daysBeforeEvent`, `dependsOn[]`), and `risksToWatch[]`.
   - **Workhorse:** Produces run-of-day `schedule[]`, itemised `budget[]` (`quantity`, `unitCost`), and `checklist[]`.
   - **Verification + Devil's Advocate:** Code runs `V1`–`V10` (`ruleIssues`); AI Critic checks safety/operational judgement (`ai` issues + `resolvedIds[]`).
   - **Repair Loop (max 2 rounds):** Critical issues trigger Workhorse repair; code diffs the old and new drafts into the **Revision Ledger** and re-runs `V1`–`V10` + Critic.
4. **Live Run Sheet & Recovery (`F8`, `F9`, `F11`–`F13`):**
   - Status bar (`"X of N checks passed"` + status badge: `Checks passed`, `Needs your decision`, `Not feasible as entered`, or `Partially checked`).
   - Live `AgentTimeline` (`aria-live`) wired to real orchestrator events.
   - `PlanView` tabs (`Schedule`, `Budget`, `Checklist`, `Issues`), **Revision Ledger**, honest AI-estimate / user-assumption labels, and error recovery preserving partial progress with retry.

---

## 3. Minimal Vertical Slices

1. **Slice 1 — Scaffold, Config & Structured LLM Wrapper**
   - Next.js App Router (strict TypeScript), Tailwind CSS v4, Zod, `@google/genai`, Vitest, `.gitignore`, `.env.example`, `AGENTS.md`, `PROMPTS.md`, `lib/llm.ts` (45s timeout, JSON Schema enforcement, Zod parse + 1 retry).
   - Gate: `tsc --noEmit` and `npm run build` pass.
2. **Slice 2 — Domain Contract & Pure Verification Engine**
   - `lib/schema.ts` (schemas, presets, IST date utilities), `lib/validators.ts` (feasibility check, `V1`–`V10`, draft diffing, status resolution), `lib/validators.test.ts`.
   - Gate: `vitest run` passes all deterministic rules, cycle/order checks, overlap checks, and feasibility cases.
3. **Slice 3 — Agent Prompts, Hardened API Route & Orchestrator**
   - `lib/prompts.ts`, `app/api/agent/route.ts` (`maxDuration = 120`, server Zod validation, body cap, sanitized errors), `lib/orchestrator.ts`, `lib/orchestrator.test.ts`.
   - Gate: Orchestrator tests pass (clean pass, 1 repair, 2 rounds unresolved, critic failure, infeasible short-circuit).
4. **Slice 4 — Run-Sheet UI & End-to-End Verification**
   - `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `components/EventForm.tsx`, `components/AgentTimeline.tsx`, `components/PlanView.tsx`.
   - Gate: `vitest`, `tsc --noEmit`, `npm run build`, and browser verification at desktop + `360px` width (validation, Tight budget verdict, and live/error flow).
5. **Follow-up (After Core Journey Verified):** P1 stress tests (`+50 guests`, `Budget -20%`, `Inject a clash`) and Markdown/print export.

