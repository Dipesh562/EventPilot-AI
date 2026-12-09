# Prompt Log — EventPilot AI

Honest log of prompts, runtime agent instructions, and verification outcomes (including errors encountered and resolved).

## Runtime Agent Prompts
Defined in [lib/prompts.ts](lib/prompts.ts) and documented in [docs/AGENT_PROMPTS.md](docs/AGENT_PROMPTS.md):
- Shared preamble isolating user inputs inside `<event_data>` tags (stripping `</?event_data>` breakouts) and framing costs as rupee estimates with no bookings.
- **Mastermind:** Produces `roles[]`, 8–14 `tasks[]`, and `risksToWatch[]`.
- **Workhorse:** Produces `schedule[]`, `budget[]` (`quantity × unitCost` without totals), and `checklist[]`.
- **Devil's Advocate:** Reviews safety, crowd flow, and setup buffers without duplicating `V1`–`V10`, tracking `resolvedIds[]`.
- **Workhorse Repair:** Applies targeted fixes while preserving unaffected IDs and original budget/food/contingency constraints.

## Phase Build Log

### Phase 1–6: Core P0 Pipeline & Run-Sheet UI
- **Goal:** Scaffold Next.js App Router + strict TypeScript + Tailwind v4 + Zod + `@google/genai` + Vitest, build `lib/schema.ts`, `lib/validators.ts`, `lib/llm.ts`, `lib/prompts.ts`, `app/api/agent/route.ts`, `lib/orchestrator.ts`, and `EventForm`, `AgentTimeline`, `PlanView`.
- **Failure & Fix:** `next build` failed initially in sandbox/Windows with `connect EACCES 127.0.0.1` from Turbopack child-process sockets and offline font fetch errors. Fixed by enabling `experimental.turbopackPluginRuntimeStrategy: "forceWorkerThreads"` in `next.config.ts` and running `next build` with network access for `next/font/google`.
- **Result:** `vitest run` (27 tests), `tsc --noEmit`, and `next build` passed. Chrome browser QA subagent could not attach because `DevToolsActivePort` (Chrome remote debugging) was not enabled on the host.

### Phase 7–9: Stress Tests, Clash Injection, Export, Hardening & Docs
- **Goal:** Implement `+50 guests`, `Budget -20%`, `Inject a clash`, Markdown export + print stylesheet, security/copy audit, and `README.md`.
- **Changes & Fixes:** Extracted shared `runAuditAndRepairLoop` in `lib/orchestrator.ts` (avoiding Mastermind calls during stress/clash runs), added `injectScheduleClash` (`Injected for testing` badges in timeline & ledger), added `lib/export.ts`, added `content-length` pre-check in `app/api/agent/route.ts`, added `ArrowLeft`/`ArrowRight` tab keyboard support and exact `V10`-aware status text in `components/PlanView.tsx`.
- **Verification:** Re-running full `npm test`, `npm run typecheck`, and `npm run build` after final edits.
