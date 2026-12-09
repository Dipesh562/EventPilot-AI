# EventPilot AI

> Three agents share one event plan, verify the numbers in code, repair conflicts, and state honestly when a plan cannot work.

**Live demo:** _Deploy to Vercel and insert public URL here._

## The Problem
Event organisers make linked decisions across time, money, and owners. Changing one breaks the others, and a single LLM draft rarely catches its own arithmetic or schedule clashes. EventPilot AI separates **deterministic verification (code)** from **planning and judgement (AI)**.

## How the Three Agents Work Together

```text
Organiser Input ─► Feasibility Gate (code, 0 AI calls if impossible)
                        │
                        ▼
                 Mastermind (roles, 8–14 tasks, dependencies)
                        │
                        ▼
                 Workhorse (schedule, budget qty×unitCost, checklist)
                        │
                        ▼
      ┌───► Code Checks V1–V10 + Devil's Advocate (judgement)
      │                 │
      │     Critical issue & rounds < 2?
      └─────── Yes ── Workhorse Repair (code diffs -> Revision Ledger)
                        │
                        ▼
       Run Sheet (Schedule, Budget, Checklist, Issues + Status)
```

## Code Rules vs. AI Judgement

| Checked in Code (`lib/validators.ts`) | Reviewed by AI (`lib/prompts.ts`) |
|---|---|
| Feasibility: food floor + 5% contingency ≤ budget (`₹25,264` min / `178` max guests on `300 × ₹80` vs `₹15,000`) | Missing operational essentials (sound check, first aid, permissions) |
| `V1`–`V3`: Budget sum (`qty × unitCost`), ≥ 5% contingency, food floor | Setup & transition buffers between sessions |
| `V4`–`V5`: Event window bounds and shared-location / shared-owner overlaps (parallel rooms with distinct owners allowed) | Crowd flow bottlenecks and backup readiness |
| `V6`–`V10`: Checklist coverage, acyclic DAG, prerequisite due order, IST dates ≥ today, role names | Marks prior AI issues resolved only when listed in `resolvedIds` |

## Implemented Features
- **Event Brief & Presets:** Required/optional inputs with client + server Zod validation and 4 presets (`TechFest`, `Workshop`, `Birthday`, `Tight budget`).
- **Live Agent Handoff Log & Revision Ledger:** Real orchestrator callbacks (`aria-live`), struck-through before/after diffs tied to issue IDs, and `"X of N checks passed"` with honest status (`Checks passed`, `Needs your decision`, `Not feasible as entered`, `Partially checked`).
- **Stress Tests & Export:** `"+50 guests"`, `"Budget -20%"`, `"Inject a clash"` (labeled `"Injected for testing"` in timeline and ledger, no Mastermind re-run), `"Copy plan"` (Markdown), and print styles.

## Running Locally

```bash
cp .env.example .env.local
# Add your server-side GEMINI_API_KEY (default model: gemini-3.5-flash-lite)
npm install
npm test
npm run typecheck
npm run build
npm run start
```

## Prompt Craft & Documentation
- [docs/PRD.md](docs/PRD.md) — Source requirements and acceptance criteria
- [docs/CONTRACT.md](docs/CONTRACT.md) — Data contract, `V1`–`V10` rules, and API schema
- [docs/AGENT_PROMPTS.md](docs/AGENT_PROMPTS.md) & [PROMPTS.md](PROMPTS.md) — Runtime prompts and build log

## Honest Limitations
- Line-item rupee prices are **AI estimates, not vendor quotes**; the per-guest food floor is the **user's assumption**.
- Does not book vendors, process payments, or guarantee real-world availability.
- Automated unit/route/orchestrator tests use mocked agent callers for offline deterministic validation; live Gemini generation requires a valid server-side `GEMINI_API_KEY` in `.env.local`.

