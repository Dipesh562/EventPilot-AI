# Contract

## Data
| Object | Fields |
|---|---|
| EventInput | eventType, eventDate, budget, guestCount, startTime (default 10:00), durationHours (default 6), foodFloorPerGuest (default 80, 0 = no food), notes (max 500 chars) |
| Role | name, headcount |
| Task | id, title, ownerRole, daysBeforeEvent, dependsOn[] |
| MastermindPlan | roles[], tasks[] (8 to 14), risksToWatch[] |
| ScheduleItem | id, start HH:MM, end HH:MM, activity, location, ownerRole |
| BudgetLine | id, category, item, quantity, unitCost, rationale |
| ChecklistItem | taskId, action, ownerRole, daysBeforeEvent |
| Draft | version, schedule[], budget[], checklist[] |
| Issue | id, source (rule or ai), severity (critical or warning), area, evidence, fix |
| Change | issueId, what, before, after |

Budget categories: food, venue, equipment, decoration, marketing, logistics, other, contingency.
Amounts are rupees. Totals are computed in code. Due dates are computed in code.
"Today" is the date in India (`Asia/Kolkata`). Events do not cross midnight.

## Feasibility (before any AI call)
required = guests × foodFloorPerGuest + ceil(5% of budget).
Infeasible if required > budget.
minimumBudget = ceil(guests × floor / 0.95).
maxGuests = floor((budget - ceil(5% of budget)) / floor).

## Checks
| # | Check | Severity |
|---|---|---|
| V1 | sum(quantity × unitCost) <= budget | critical |
| V2 | contingency >= 5% of budget | critical |
| V3 | food total >= guests × floor | critical |
| V4 | each item ends after it starts and fits the window | critical |
| V5 | no overlap for items sharing a location or owner | critical |
| V6 | every Mastermind task is in the checklist | critical |
| V7 | dependencies exist and have no cycle | critical |
| V8 | prerequisite due no later than dependent task | critical |
| V9 | no task due before today | critical |
| V10 | every owner is a Mastermind role | warning |

## Status
- `Checks passed`: no critical issue left and the AI critic ran.
- `Needs your decision`: critical issues remain after 2 repair rounds.
- `Not feasible as entered`: feasibility failed.
- `Partially checked`: code checks ran but the critic failed.
Display `"X of N checks passed"` with the status.

## API: POST /api/agent
| step | body | returns |
|---|---|---|
| mastermind | input | MastermindPlan |
| workhorse | input, plan | Draft |
| critic | input, plan, draft, ruleIssues, previousIssues | issues[], resolvedIds[] |
| repair | input, plan, draft, issues | Draft, notes[] |

Errors: short safe message and a `retryable` flag.

## Orchestrator logic
1. Feasibility. Stop if infeasible.
2. Mastermind, then Workhorse.
3. Code checks, then critic.
4. While critical issues exist and rounds < 2: repair, rerun all code checks, critic with previousIssues.
5. Changes come from diffing drafts in code.
6. Set status. AI calls: 3 minimum, 7 maximum, excluding retries.

## UI notes
Concept: an event run sheet. One memorable element: the revision ledger (old value struck through, new value beside it, cause beside that).
Colours: paper `#F7F8FA`, ink `#16202E`, cobalt `#2447D8`, amber `#8F5600`, red `#B3261E`, green `#176B42`.
Type: Bricolage Grotesque headings, Source Sans 3 body, tabular numerals for money and times.
Layout: form first; then status bar, timeline left, tabs right; one column on mobile.
Buttons say what happens: `"Build my plan"`, `"Inject a clash"`, `"Copy plan"`.
Accessibility: words and icons with colour, `aria-live` timeline, visible focus, reduced motion respected.

