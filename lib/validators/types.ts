import type { Issue } from "../schema";

export interface RuleCheckSummary {
  id: string;
  label: string;
  severity: "critical" | "warning";
  passed: boolean;
  detail: string;
}

export interface VerificationResult {
  checks: RuleCheckSummary[];
  issues: Issue[];
  passedCount: number;
  totalCount: number;
  hasCritical: boolean;
}

export interface SingleRuleOutcome {
  check: RuleCheckSummary;
  issue?: Issue;
}

/** Creates a passing deterministic check outcome. */
export function passedRule(
  id: string,
  label: string,
  severity: "critical" | "warning",
  detail: string,
): SingleRuleOutcome {
  return {
    check: { id, label, severity, passed: true, detail },
  };
}

/** Creates a failing deterministic check outcome paired with its actionable issue. */
export function failedRule(
  id: string,
  label: string,
  severity: "critical" | "warning",
  area: string,
  evidence: string,
  fix: string,
): SingleRuleOutcome {
  return {
    check: { id, label, severity, passed: false, detail: evidence },
    issue: { id, source: "rule", severity, area, evidence, fix },
  };
}

