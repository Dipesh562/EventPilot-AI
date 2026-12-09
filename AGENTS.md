# EventPilot AI

Read `docs/PRD.md`, `docs/CONTRACT.md`, and `docs/IMPLEMENTATION_PLAN.md` before any task. `docs/PRD.md` (`EventPilot_PRD.md`) and `docs/CONTRACT.md` are the source of truth.

## Rules
- Solo 4-hour hackathon. Choose the simplest working solution.
- Do only the current phase. No new dependency without asking.
- Inspect files before editing them.
- TypeScript strict, no `any`. Validate all external data with Zod.
- Code does arithmetic, date math, diffing, and rule checks (`V1`–`V10`). AI does planning and judgement.
- Never hardcode secrets. `GEMINI_API_KEY` must stay on the server.
- Never fake AI output, progress, or test results. Mocks only inside tests.
- Check current official docs before using Gemini or Next.js APIs.
- After each phase run tests, type check, and build. Fix failures before reporting.
- Report: implemented, files changed, tested, remaining issues, next action.
- Append the prompt used and its outcome to `PROMPTS.md`.

