"use client";

import { useState, type ReactElement } from "react";
import { AppShell } from "@/components/AppShell";
import { CoordinatorFilterBar } from "@/components/CoordinatorFilterBar";
import { MissingDraftCard } from "@/components/MissingDraftCard";
import { formatDuration } from "@/lib/format";
import { usePlan } from "@/lib/plan-context";

function ScheduleContent(): ReactElement | null {
  const { result } = usePlan();
  const [selectedCoord, setSelectedCoord] = useState("all");

  if (!result) return null;

  const { input, draft, checks } = result;
  const scheduleClean = ["V4", "V5", "V12"].every(
    (id) => checks.find((c) => c.id === id)?.passed ?? true,
  );

  if (!draft) {
    return <MissingDraftCard title="Schedule" />;
  }

  const coordinators = Array.from(
    new Set(draft.schedule.map((i) => i.ownerRole.trim()).filter(Boolean)),
  );
  const visible =
    selectedCoord === "all"
      ? draft.schedule
      : draft.schedule.filter((i) => i.ownerRole.trim() === selectedCoord);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Schedule</h1>
          <p className="mt-0.5 text-xs text-[#475569] tabular-nums">
            {input.eventDate} · {input.startTime} ({input.durationHours}h) · {visible.length} sessions
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            scheduleClean ? "bg-[#ECFDF5] text-[#065F46]" : "bg-[#FFF1F2] text-[#BE123C]"
          }`}
        >
          {scheduleClean ? "Conflict-free" : "Overlap flagged"}
        </span>
      </header>

      <CoordinatorFilterBar
        coordinators={coordinators}
        selected={selectedCoord}
        onSelect={setSelectedCoord}
      />

      <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E2E8F0] bg-white">
        {visible.map((item) => (
          <div
            key={item.id}
            className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-4">
              <div className="w-28 shrink-0 tabular-nums">
                <span className="text-xs font-semibold text-[#0F172A]">
                  {item.start}–{item.end}
                </span>
                <span className="ml-1.5 text-[11px] text-[#475569]">
                  {formatDuration(item.start, item.end)}
                </span>
              </div>
              <div className="text-sm font-medium text-[#0F172A]">{item.activity}</div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <span>{item.location}</span>
              <span aria-hidden="true">·</span>
              <span className="rounded bg-[#F8FAFC] px-2 py-0.5 font-medium text-[#334155] ring-1 ring-[#E2E8F0]">
                {item.ownerRole}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SchedulePage(): ReactElement {
  return (
    <AppShell>
      <ScheduleContent />
    </AppShell>
  );
}
