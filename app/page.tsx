"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactElement } from "react";
import { EventForm } from "@/components/EventForm";
import type { TimelineEvent } from "@/lib/orchestrator";
import { usePlan } from "@/lib/plan-context";
import type { EventInput } from "@/lib/schema";

interface StepState {
  status: "waiting" | "active" | "done";
}

function deriveSteps(events: TimelineEvent[]): [StepState, StepState, StepState] {
  const mastermind = events.filter((e) => e.agent === "Mastermind");
  const workhorse = events.filter((e) => e.agent === "Workhorse");
  const verify = events.filter(
    (e) =>
      e.agent === "Code Rules" ||
      e.agent === "Devil's Advocate" ||
      (e.agent === "Workhorse" && e.message.includes("Repair")),
  );

  return [
    { status: mastermind.some((e) => e.status === "done") ? "done" : "active" },
    {
      status:
        workhorse.length === 0
          ? "waiting"
          : workhorse.some((e) => e.status === "done")
            ? "done"
            : "active",
    },
    {
      status:
        verify.length === 0
          ? "waiting"
          : verify.some((e) => e.status === "running")
            ? "active"
            : "done",
    },
  ];
}

const STEP_LABELS = [
  "Structuring phases & tasks",
  "Drafting schedule, budget & checklist",
  "Checking conflicts & auto-fixing",
];

export default function HomePage(): ReactElement {
  const router = useRouter();
  const { input, result, isRunning, liveEvents, runPlan, resetPlan } = usePlan();

  const handleSubmit = async (nextInput: EventInput): Promise<void> => {
    const out = await runPlan(nextInput);
    if (out) {
      router.push("/plan");
    }
  };

  const steps = deriveSteps(liveEvents);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <nav
          aria-label="Primary navigation"
          className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6"
        >
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#2563EB] text-[10px] font-bold text-white"
            >
              EP
            </span>
            <span className="text-sm font-semibold tracking-tight text-[#0F172A]">
              EventPilot AI
            </span>
          </div>

          {result && !isRunning && (
            <Link
              href="/plan"
              className="rounded-md border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#1D4ED8] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
            >
              Active Plan →
            </Link>
          )}
        </nav>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-10 focus:outline-none sm:px-6">
        {isRunning ? (
          <section
            role="status"
            aria-label="Generating plan"
            aria-live="polite"
            className="mx-auto max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6"
          >
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent"
              />
              <h1 className="text-sm font-semibold text-[#0F172A]">Building {input.eventType}</h1>
            </div>

            <ol className="mt-5 space-y-2.5">
              {steps.map((st, idx) => (
                <li
                  key={STEP_LABELS[idx]}
                  className="flex items-center justify-between rounded-md border border-[#E2E8F0] px-3.5 py-2.5 text-xs"
                >
                  <span
                    className={
                      st.status === "waiting" ? "text-[#475569]" : "font-medium text-[#0F172A]"
                    }
                  >
                    {idx + 1}. {STEP_LABELS[idx]}
                  </span>
                  <span
                    className={`font-semibold ${
                      st.status === "done"
                        ? "text-[#065F46]"
                        : st.status === "active"
                          ? "text-[#1D4ED8]"
                          : "text-[#475569]"
                    }`}
                  >
                    {st.status === "done" ? "Done" : st.status === "active" ? "Working" : "Queued"}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <EventForm
            initialValue={input}
            isRunning={isRunning}
            onSubmit={handleSubmit}
            onReset={resetPlan}
            hasResult={result !== null}
          />
        )}
      </main>
    </div>
  );
}
