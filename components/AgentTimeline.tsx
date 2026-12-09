"use client";

import type { TimelineEvent } from "@/lib/orchestrator";

interface AgentTimelineProps {
  events: TimelineEvent[];
  isRunning: boolean;
}

function StatusGlyph({ status }: { status: TimelineEvent["status"] }) {
  switch (status) {
    case "running":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[#2447D8] border-t-transparent animate-spin"
        />
      );
    case "done":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ECF7F0] text-xs font-bold text-[#176B42] border border-[#176B42]/25"
        >
          ✓
        </span>
      );
    case "warning":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FEF6E6] text-xs font-bold text-[#8F5600] border border-[#8F5600]/30"
        >
          !
        </span>
      );
    case "error":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FDF0EF] text-xs font-bold text-[#B3261E] border border-[#B3261E]/30"
        >
          ✕
        </span>
      );
  }
}

function statusLabel(status: TimelineEvent["status"]): string {
  switch (status) {
    case "running":
      return "Running";
    case "done":
      return "Done";
    case "warning":
      return "Flagged";
    case "error":
      return "Stopped";
  }
}

export function AgentTimeline({ events, isRunning }: AgentTimelineProps) {
  return (
    <aside
      aria-label="Agent activity timeline"
      className="rounded-xl border border-[#D8DEE6] bg-white p-4 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#E5EAF0] pb-3">
        <div>
          <h2 className="font-display text-base font-bold tracking-tight text-[#16202E]">
            Agent Handoff Log
          </h2>
          <p className="text-xs text-[#516075]">
            Live steps from Mastermind, Workhorse, Code Rules, and Devil&apos;s Advocate
          </p>
        </div>
        {isRunning && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-2.5 py-1 text-xs font-semibold text-[#2447D8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2447D8] animate-pulse" aria-hidden="true" />
            Live
          </span>
        )}
      </div>

      <ol
        aria-live="polite"
        aria-relevant="additions text"
        className="mt-3 space-y-3"
      >
        {events.length === 0 ? (
          <li className="rounded-lg border border-dashed border-[#D8DEE6] bg-[#F7F8FA] p-3 text-sm text-[#516075]">
            Submit event details or choose a preset to watch real agent handoffs here.
          </li>
        ) : (
          events.map((ev) => (
            <li
              key={ev.id}
              className="flex items-start gap-2.5 rounded-lg border border-[#EEF1F5] bg-[#FAFBFC] p-2.5"
            >
              <div className="mt-0.5">
                <StatusGlyph status={ev.status} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#16202E]">
                    {ev.agent}
                  </span>
                  <div className="flex items-center gap-2 text-[11px] text-[#516075] tabular-nums">
                    <span>{statusLabel(ev.status)}</span>
                    <span>{ev.timestamp}</span>
                  </div>
                </div>
                <p className="mt-1 text-sm leading-snug text-[#273549] break-words">
                  {ev.message}
                </p>
              </div>
            </li>
          ))
        )}
      </ol>
    </aside>
  );
}

