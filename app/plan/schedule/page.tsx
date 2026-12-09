"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { usePlan } from "@/lib/plan-context";
import { parseTimeToMinutes } from "@/lib/schema";

function formatDuration(start: string, end: string): string {
  const s = parseTimeToMinutes(start);
  const e = end === "24:00" ? 24 * 60 : parseTimeToMinutes(end);
  if (s === null || e === null || e <= s) return "—";
  const mins = e - s;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs === 0) return `${rem}m`;
  if (rem === 0) return `${hrs}h`;
  return `${hrs}h ${rem}m`;
}

function ScheduleContent() {
  const { result } = usePlan();
  const [selectedCoord, setSelectedCoord] = useState("all");

  if (!result) return null;

  const { input, draft, checks } = result;
  const scheduleClean = ["V4", "V5", "V12"].every(
    (id) => checks.find((c) => c.id === id)?.passed ?? true,
  );

  if (!draft) {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-lg font-semibold text-[#0F172A]">Schedule</h1>
        <Link href="/plan" className="mt-3 inline-block text-xs font-medium text-[#2563EB] hover:underline">
          ← Back to Overview
        </Link>
      </div>
    );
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
          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
            {input.eventDate} · {input.startTime} ({input.durationHours}h) · {visible.length} sessions
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            scheduleClean ? "bg-[#ECFDF5] text-[#047857]" : "bg-[#FFF1F2] text-[#BE123C]"
          }`}
        >
          {scheduleClean ? "Conflict-free" : "Overlap flagged"}
        </span>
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

      <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9]">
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
                <span className="ml-1.5 text-[11px] text-[#64748B]">
                  {formatDuration(item.start, item.end)}
                </span>
              </div>
              <div className="text-sm font-medium text-[#0F172A]">{item.activity}</div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <span>{item.location}</span>
              <span>·</span>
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

export default function SchedulePage() {
  return (
    <AppShell>
      <ScheduleContent />
    </AppShell>
  );
}
