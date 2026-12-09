"use client";

import type { ReactElement } from "react";
import { normalizeText } from "@/lib/format";
import type { Draft, MastermindPlan } from "@/lib/schema";

interface WorkloadEntry {
  role: string;
  tasks: number;
  sessions: number;
}

function buildTeamWorkload(plan: MastermindPlan | null, draft: Draft): WorkloadEntry[] {
  const workloadMap = new Map<string, WorkloadEntry>();

  if (plan) {
    for (const role of plan.roles) {
      const key = normalizeText(role.name);
      if (key && !workloadMap.has(key)) {
        workloadMap.set(key, { role: role.name.trim(), tasks: 0, sessions: 0 });
      }
    }
  }

  for (const item of draft.checklist) {
    const key = normalizeText(item.ownerRole);
    const entry = workloadMap.get(key) ?? { role: item.ownerRole.trim(), tasks: 0, sessions: 0 };
    entry.tasks += 1;
    workloadMap.set(key, entry);
  }

  for (const session of draft.schedule) {
    const key = normalizeText(session.ownerRole);
    const entry = workloadMap.get(key) ?? {
      role: session.ownerRole.trim(),
      tasks: 0,
      sessions: 0,
    };
    entry.sessions += 1;
    workloadMap.set(key, entry);
  }

  return Array.from(workloadMap.values());
}

/** Visualizes task and schedule session distribution across event coordinator roles. */
export function TeamWorkloadCard({
  plan,
  draft,
}: {
  plan: MastermindPlan | null;
  draft: Draft;
}): ReactElement | null {
  const workload = buildTeamWorkload(plan, draft);
  if (workload.length === 0) return null;

  const maxUnits = Math.max(1, ...workload.map((w) => w.tasks + w.sessions));

  return (
    <section
      aria-labelledby="team-workload-heading"
      className="rounded-xl border border-[#E2E8F0] bg-white p-5"
    >
      <h2 id="team-workload-heading" className="text-sm font-semibold text-[#0F172A]">
        Team Workload
      </h2>
      <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {workload.map((member) => {
          const pct = Math.round(((member.tasks + member.sessions) / maxUnits) * 100);
          return (
            <li key={member.role} className="rounded-md border border-[#E2E8F0] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#0F172A]">{member.role}</span>
                <span className="text-[#475569] tabular-nums">
                  {member.tasks} tasks · {member.sessions} sessions
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`${member.role} workload`}
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]"
              >
                <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

