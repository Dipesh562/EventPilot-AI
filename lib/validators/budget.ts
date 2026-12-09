import { CONTINGENCY_RATE } from "../constants";
import { formatINR } from "../format";
import type { BudgetLine, Draft, EventInput, FeasibilityResult } from "../schema";
import { failedRule, passedRule, type SingleRuleOutcome } from "./types";

/** Computes exact rupee subtotal for a single budget line (`quantity * unitCost`). */
export function getBudgetLineTotal(line: Pick<BudgetLine, "quantity" | "unitCost">): number {
  return Math.round(line.quantity * line.unitCost * 100) / 100;
}

/** Sums all item subtotals across the budget table cleanly in code. */
export function getBudgetTotal(
  budget: ReadonlyArray<Pick<BudgetLine, "quantity" | "unitCost">>,
): number {
  const sum = budget.reduce((acc, line) => acc + getBudgetLineTotal(line), 0);
  return Math.round(sum * 100) / 100;
}

/** Sums budget line subtotals for one category. */
export function getCategoryTotal(
  budget: ReadonlyArray<BudgetLine>,
  category: BudgetLine["category"],
): number {
  return getBudgetTotal(budget.filter((line) => line.category === category));
}

/** Pre-flight deterministic feasibility check ensuring food floor + 5% reserve fit the budget. */
export function checkFeasibility(input: EventInput): FeasibilityResult {
  const foodTotal = Math.round(input.guestCount * input.foodFloorPerGuest * 100) / 100;
  const minContingency = Math.ceil(input.budget * CONTINGENCY_RATE);
  const reserveFactorPct = Math.round((1 - CONTINGENCY_RATE) * 100);
  const minRequiredBudget =
    foodTotal <= 0 ? 1 : Math.ceil(Number(((foodTotal * 100) / reserveFactorPct).toFixed(6)));
  const maxGuestsAtBudget =
    input.foodFloorPerGuest <= 0
      ? null
      : Math.max(0, Math.floor((input.budget - minContingency) / input.foodFloorPerGuest));

  const feasible = foodTotal + minContingency <= input.budget;
  if (feasible) {
    return { feasible: true, foodTotal, minContingency, minRequiredBudget, maxGuestsAtBudget };
  }

  return {
    feasible: false,
    foodTotal,
    minContingency,
    minRequiredBudget,
    maxGuestsAtBudget,
    reason:
      `Food floor (${input.guestCount} × ${formatINR(input.foodFloorPerGuest)} = ${formatINR(foodTotal)}) ` +
      `plus 5% contingency (${formatINR(minContingency)}) requires ${formatINR(foodTotal + minContingency)}, ` +
      `which exceeds the ${formatINR(input.budget)} budget.`,
  };
}

/** V1: Verifies total spend across all budget lines does not exceed total budget. */
export function checkBudgetSpend(input: EventInput, draft: Draft): SingleRuleOutcome {
  const totalSpend = getBudgetTotal(draft.budget);
  if (totalSpend <= input.budget) {
    return passedRule(
      "V1",
      "Total spend within budget",
      "critical",
      `${formatINR(totalSpend)} of ${formatINR(input.budget)} used.`,
    );
  }
  const overBy = Math.round((totalSpend - input.budget) * 100) / 100;
  const evidence = `Budget lines total ${formatINR(totalSpend)}, which is ${formatINR(overBy)} over the ${formatINR(input.budget)} budget.`;
  const fix = `Reduce non-essential quantities or unit costs by at least ${formatINR(overBy)} while keeping food at or above ${formatINR(input.guestCount * input.foodFloorPerGuest)} and contingency at or above 5%.`;
  return failedRule("V1", "Total spend within budget", "critical", "budget", evidence, fix);
}

/** V2: Verifies contingency line allocation meets the minimum 5% reserve rule. */
export function checkContingency(input: EventInput, draft: Draft): SingleRuleOutcome {
  const contingencyTotal = getCategoryTotal(draft.budget, "contingency");
  const requiredExact = input.budget * CONTINGENCY_RATE;
  const requiredDisplay = Math.ceil(requiredExact);

  if (contingencyTotal >= requiredExact) {
    return passedRule(
      "V2",
      "Contingency ≥ 5% of budget",
      "critical",
      `${formatINR(contingencyTotal)} allocated (minimum ${formatINR(requiredDisplay)}).`,
    );
  }
  const shortfall = Math.ceil(requiredExact - contingencyTotal);
  const evidence = `Contingency is ${formatINR(contingencyTotal)}, below the 5% minimum (${formatINR(requiredDisplay)}).`;
  const fix = `Increase the contingency budget line by at least ${formatINR(shortfall)} to reach ${formatINR(requiredDisplay)}.`;
  return failedRule("V2", "Contingency ≥ 5% of budget", "critical", "budget", evidence, fix);
}

/** V3: Verifies allocated food total meets guestCount * foodFloorPerGuest. */
export function checkFoodFloor(input: EventInput, draft: Draft): SingleRuleOutcome {
  const requiredFood = Math.round(input.guestCount * input.foodFloorPerGuest * 100) / 100;
  const foodTotal = getCategoryTotal(draft.budget, "food");

  if (foodTotal >= requiredFood) {
    return passedRule(
      "V3",
      "Food meets per-guest floor",
      "critical",
      requiredFood === 0
        ? "No minimum food spend set (₹0)."
        : `${formatINR(foodTotal)} allocated (floor ${formatINR(requiredFood)}).`,
    );
  }
  const shortfall = Math.round((requiredFood - foodTotal) * 100) / 100;
  const evidence = `Food budget is ${formatINR(foodTotal)}, below the user assumption floor of ${formatINR(requiredFood)} (${input.guestCount} × ${formatINR(input.foodFloorPerGuest)}).`;
  const fix = `Increase food quantity or unit cost to reach at least ${formatINR(requiredFood)} (+${formatINR(shortfall)}).`;
  return failedRule("V3", "Food meets per-guest floor", "critical", "budget", evidence, fix);
}

