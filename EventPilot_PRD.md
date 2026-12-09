# EventPilot AI: Product Requirements Document

Version 1.0 | 9 December 2026 | Solo build | Status: awaiting approval

> Three agents share one event plan, challenge it, repair it, and say honestly when it cannot work.

## 1. Competition constraints

Source: [event page](https://promptwarsxsyntaxsquad.devpost.com/) and [rules](https://promptwarsxsyntaxsquad.devpost.com/rules). Re-check the official WhatsApp group for changes.

| Constraint | Requirement |
|---|---|
| Participation | Individual only, no teams, no help from other people |
| Build window | 10:30 AM to 2:30 PM IST, 9 December 2026 |
| Originality | No projects, templates or code made before 10:30 AM. Open-source libraries are fine |
| Repository | Public, created on or after 10:30 AM, no secrets |
| Submit | Repo link, deployed link, README, prompts used, public LinkedIn post tagging Syntax Squad and Hack2skill, official form |
| Confidentiality | Do not share the challenge, prompts or solution during the competition unless organisers allow it |

The LinkedIn post is a required submission item and is also public sharing. Publish it at the time the organisers indicate.

### Judging (rules page, 100 points)

| Criterion | Points | How this product earns it |
|---|---|---|
| Creativity and Innovation | 20 | A critic the judge can test, and honest infeasibility verdicts |
| Problem-Solving | 20 | Overspending, clashes and forgotten tasks each have a named check |
| Output Quality | 20 | Usable schedule, itemised budget and dated checklist with owners |
| Prompt Clarity | 15 | Visible agent prompts and an honest prompt log |
| Accuracy and Relevance | 15 | Code does the arithmetic and rule checks; unit tested |
| Presentation | 10 | README, explanation, LinkedIn post |

The event overview page also lists output accuracy, prompt craft and efficiency (few attempts, no bloated prompting). Treat efficiency as a requirement too.

## 2. Problem

Event organisers make linked decisions about time, money and responsibilities. A change to one affects the others. Overspending, clashing timings and forgotten items surface too late. A single AI can draft a plan quickly but may not catch its own mistakes.

**The problem to solve is decision coordination, not checklist generation.**

## 3. Users

**Primary (assumption, not validated):** a student organising a college fest or workshop with a fixed budget and little planning experience.

**Secondary:** workshop hosts and family members planning a birthday party.

**Job to be done:** "Given what I have, give me a plan I can act on, and tell me what will go wrong."

## 4. Goals and non-goals

**Goals**
1. Turn four inputs into a schedule, budget split and checklist.
2. Show three agents working on one shared plan.
3. Detect problems, send them back, fix them and re-check.
4. State clearly what passed, what did not, and what is an estimate.

**Non-goals:** vendor booking, payments, accounts, database, messaging integrations, live collaboration, voice, ticketing, model training.

"Workhorse completes each step" is interpreted as producing the deliverable for each step. The app does not book or buy anything.

## 5. Core journey

1. User enters details or picks a preset.
2. Mastermind breaks the event into tasks, roles and dependencies.
3. Workhorse produces the schedule, budget and checklist.
4. Devil's Advocate audits with code rules and AI review.
5. Critical issues go back to Workhorse (at most 2 repair rounds).
6. Devil's Advocate re-checks.
7. User sees the plan, what changed and what still needs a decision.
8. User copies or prints the plan.
9. Optional: user stress-tests the plan.

## 6. Functional requirements

P0 must ship. P1 ships only if P0 is deployed and working by 12:50. P2 is skipped unless there is spare time.

### P0

| ID | Requirement | Acceptance criteria |
|---|---|---|
| F1 | Input form | Event type, date, budget (₹) and guests are required. Past dates, budget ≤ 0 and guests < 1 are rejected with a clear message |
| F2 | Optional inputs | Start time (default 10:00), duration hours (default 6), minimum food spend per guest (default ₹80, editable, 0 = no food), notes (max 500 characters) |
| F3 | Presets | TechFest (300, ₹50,000), Workshop (80, ₹15,000), Birthday (50, ₹25,000), Tight budget (300, ₹15,000). Dates are set in the future |
| F4 | Mastermind | Returns 8 to 14 tasks with ID, owner role, days before event and dependencies |
| F5 | Workhorse | Returns schedule, budget line items (quantity × unit cost) and checklist covering every Mastermind task |
| F6 | Devil's Advocate | Returns issues with severity, area, evidence and fix instruction |
| F7 | Correction loop | Critical issues trigger repair. Maximum 2 rounds. Unresolved issues stay visible |
| F8 | Activity timeline | Shows each real step as it happens. No scripted or timed fake messages |
| F9 | Revision ledger | Shows before and after values for what changed |
| F10 | Feasibility verdict | If the food floor plus contingency exceeds the budget, say so and show the minimum budget and maximum guests |
| F11 | Plan views | Schedule, Budget, Checklist, Issues |
| F12 | Status | Passed checks as "X of N", plus one status label |
| F13 | Failure states | Loading, API error, invalid AI output and retry button. Partial results are kept |

### P1

| ID | Requirement | Acceptance criteria |
|---|---|---|
| F14 | Stress test | "+50 guests" and "Budget −20%" rerun checks and repair on the current plan, without Mastermind |
| F15 | Challenge the critic | "Inject a clash" deliberately breaks the plan, labels it as injected, then audits and repairs |
| F16 | Export | Copy as Markdown and print stylesheet |

### P2

Saved plans in the browser, checkable tasks, "+1 hour delay" scenario.

## 7. Verification rules

These run in code and are never delegated to the AI.

| # | Check | Severity |
|---|---|---|
| V1 | Sum of (quantity × unit cost) ≤ budget | Critical |
| V2 | Contingency ≥ 5% of budget | Critical |
| V3 | Food total ≥ guests × food floor | Critical |
| V4 | Every schedule item ends after it starts and fits the event window | Critical |
| V5 | No overlap between items that share a location or owner role | Critical |
| V6 | Every Mastermind task appears in the checklist | Critical |
| V7 | Dependencies exist and contain no cycle | Critical |
| V8 | A prerequisite is due no later than the task that depends on it | Critical |
| V9 | No task is due before today | Critical |
| V10 | Every owner is a role defined by Mastermind | Warning |

Parallel activities in different rooms with different owners are valid and must not be flagged.

The AI critic looks only for judgement problems: missing items (sound check, first aid, permissions), unrealistic setup time, weak crowd flow and event-specific risks.

### Status labels

| Label | Meaning |
|---|---|
| Checks passed | No critical issue remains and the AI review ran |
| Needs your decision | Critical issues remain after 2 rounds |
| Not feasible as entered | The food floor and contingency do not fit the budget |
| Partially checked | Code checks ran but the AI review failed |

"Checks passed" means the listed checks passed. It does not guarantee a successful event.

## 8. Honesty requirements

- Label all prices as AI estimates, not vendor quotes.
- Label the food floor as the user's assumption.
- Never show a fixed demo response as live AI output.
- Label injected faults as injected.
- Do not claim bookings, predictions or trained models.

## 9. Non-functional requirements

| Area | Requirement |
|---|---|
| Security | API key server-side only; input validated on server; AI text rendered as plain text; notes treated as data, not instructions |
| Reliability | One retry on invalid AI output; per-call timeout of 45 s |
| Performance | Target under 60 s for a typical run (measure it; not yet verified) |
| Accessibility | Labelled inputs, keyboard use, visible focus, status not shown by colour alone, live region for agent updates |
| Responsive | Usable at 360 px width |
| Simplicity | One page, one API route, no database |

## 10. Success criteria

- The full journey works on the public URL in a private window.
- All verification unit tests pass.
- TechFest preset yields a budget at or under ₹50,000 or states why not.
- Tight budget preset returns "Not feasible as entered": minimum budget ₹25,264, maximum 178 guests at ₹80 per head.
- No secret appears in the repository history or browser bundle.
- README, prompt log, LinkedIn post and form are complete by 2:15 PM.

## 11. Differentiation

| Common approach | EventPilot |
|---|---|
| Three agents print three answers | Three agents revise one shared plan |
| "The AI reviewed it" | Named checks with evidence |
| Forces any budget to fit | Refuses to starve line items and explains the trade-off |
| Correction is claimed | Judge can break the plan and watch the repair |

Do not claim that no competitor does this. That has not been established.

## 12. Risks

| Risk | Mitigation |
|---|---|
| Old model name fails | `gemini-2.5-flash` is deprecated. Use `gemini-3.8-flash` from an environment variable |
| API quota or latency | Test the key early; fallback model `gemini-3.5-flash-lite` |
| Repair breaks valid parts | Re-run all checks after every repair |
| AI critic invents issues | Require evidence; only code rules and clearly justified items are critical |
| AI games the budget | Food floor and quantity × unit cost |
| Scope overrun | Feature freeze at 1:45 PM |
| Late deployment | Deploy a skeleton within the first 35 minutes |

## 13. Demo script (about 2 minutes)

1. State the problem in one sentence.
2. Run the TechFest preset and narrate the live handoffs.
3. Open the revision ledger. If the first draft passed, say so and move to step 4.
4. Press "Inject a clash" and show detection and repair.
5. Run the Tight budget preset and show the honest verdict.
6. Close: "Code checks the numbers, AI checks the judgement, the organiser makes the call."

## 14. Open decisions

1. Approve this scope.
2. Confirm a working Gemini API key with access to the chosen model.
3. Product name "EventPilot AI" has not been checked for existing use.
