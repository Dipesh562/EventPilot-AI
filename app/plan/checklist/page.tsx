"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { usePlan } from "@/lib/plan-context";
import { addDaysToDate, type ChecklistItem } from "@/lib/schema";

type FilterMode = "all" | "pending" | "completed";

function groupByPhase(items: ChecklistItem[]) {
  const sorted = [...items].sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent);
  return [
    { id: "early", title: "Early Prep", items: sorted.filter((i) => i.daysBeforeEvent >= 7) },
    { id: "week", title: "Final Week", items: sorted.filter((i) => i.daysBeforeEvent >= 1 && i.daysBeforeEvent <= 6) },
    { id: "day", title: "Event Day", items: sorted.filter((i) => i.daysBeforeEvent === 0) },
  ].filter((g) => g.items.length > 0);
}

function ChecklistContent() {
  const { result, completedTaskIds, toggleTask } = usePlan();
  const [filter, setFilter] = useState<FilterMode>("all");
  const [selectedCoord, setSelectedCoord] = useState("all");

  if (!result) return null;

  const { input, plan, draft } = result;

  if (!draft) {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-lg font-semibold text-[#0F172A]">Checklist</h1>
        <Link href="/plan" className="mt-3 inline-block text-xs font-medium text-[#2563EB] hover:underline">
          ← Back to Overview
        </Link>
      </div>
    );
  }

  const taskTitleMap = new Map((plan?.tasks ?? []).map((t) => [t.id, t.title]));
  const taskDepsMap = new Map((plan?.tasks ?? []).map((t) => [t.id, t.dependsOn]));
  const coordinators = Array.from(
    new Set(draft.checklist.map((i) => i.ownerRole.trim()).filter(Boolean)),
  );

  const scoped =
    selectedCoord === "all"
      ? draft.checklist
      : draft.checklist.filter((c) => c.ownerRole.trim() === selectedCoord);
  const doneCount = scoped.filter((c) => completedTaskIds.has(c.taskId)).length;
  const groups = groupByPhase(scoped);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Checklist</h1>
          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
            {doneCount} / {scoped.length} done
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white p-0.5 print:hidden">
          {(["all", "pending", "completed"] as FilterMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilter(mode)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize ${
                filter === mode ? "bg-[#EFF6FF] text-[#2563EB]" : "text-[#64748B]"
              }`}
            >
              {mode === "completed" ? "Done" : mode}
            </button>
          ))}
        </div>
      </header>

      {coordinators.length > 1 && (
        <div className="flex flex-wrap gap-1.5 print:hidden">
          <button
            type="button"
            onClick={() => setSelectedCoord("all")}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${
              selectedCoord === "all"
                ? "bg-[#EFF6FF] text-[#2563EB]"
                : "border border-[#E2E8F0] bg-white text-[#475569]"
            }`}
          >
            All
          </button>
          {coordinators.map((coord) => (
            <button
              key={coord}
              type="button"
              onClick={() => setSelectedCoord(coord)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                selectedCoord === coord
                  ? "bg-[#EFF6FF] text-[#2563EB]"
                  : "border border-[#E2E8F0] bg-white text-[#475569]"
              }`}
            >
              {coord}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {groups.map((group) => {
          const groupDone = group.items.filter((i) => completedTaskIds.has(i.taskId)).length;
          const pct = Math.round((groupDone / group.items.length) * 100);
          const visible = group.items.filter((item) => {
            const done = completedTaskIds.has(item.taskId);
            if (filter === "pending") return !done;
            if (filter === "completed") return done;
            return true;
          });
          if (visible.length === 0) return null;

          return (
            <section key={group.id} className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between text-xs">
                <h2 className="font-semibold text-[#0F172A]">{group.title}</h2>
                <span className="font-medium text-[#047857] tabular-nums">
                  {groupDone}/{group.items.length}
                </span>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div className="h-full rounded-full bg-[#047857]" style={{ width: `${pct}%` }} />
              </div>

              <ul className="mt-3 divide-y divide-[#F1F5F9]">
                {visible.map((item) => {
                  const checked = completedTaskIds.has(item.taskId);
                  const due = addDaysToDate(input.eventDate, -item.daysBeforeEvent);
                  const depTitles = (taskDepsMap.get(item.taskId) ?? [])
                    .map((id) => taskTitleMap.get(id))
                    .filter((t): t is string => Boolean(t));

                  return (
                    <li key={item.taskId} className="flex items-start gap-3 py-3 first:pt-2 last:pb-0">
                      <input
                        id={`chk-${item.taskId}`}
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTask(item.taskId)}
                        className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`chk-${item.taskId}`}
                            className={`cursor-pointer text-sm font-medium ${
                              checked ? "line-through text-[#94A3B8]" : "text-[#0F172A]"
                            }`}
                          >
                            {item.action}
                          </label>
                          <span className="text-xs text-[#64748B] tabular-nums">{due}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                          <span className="rounded bg-[#F8FAFC] px-2 py-0.5 font-medium text-[#334155] ring-1 ring-[#E2E8F0]">
                            {item.ownerRole}
                          </span>
                          {depTitles.length > 0 && <span>After: {depTitles.join(", ")}</span>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function ChecklistPage() {
  return (
    <AppShell>
      <ChecklistContent />
    </AppShell>
  );
}
