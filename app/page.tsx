"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { EventForm } from "@/components/EventForm";
import type { TimelineEvent } from "@/lib/orchestrator";
import { usePlan } from "@/lib/plan-context";
import type { EventInput } from "@/lib/schema";

interface StepState {
  status: "waiting" | "active" | "done";
}

function deriveSteps(events: TimelineEvent[]): [StepState, StepState, StepState] {
  const m = events.filter((e) => e.agent === "Mastermind");
  const w = events.filter((e) => e.agent === "Workhorse");
  const v = events.filter(
    (e) =>
      e.agent === "Code Rules" ||
      e.agent === "Devil's Advocate" ||
      (e.agent === "Workhorse" && e.message.includes("Repair")),
  );

  return [
    { status: m.some((e) => e.status === "done") ? "done" : "active" },
    { status: w.length === 0 ? "waiting" : w.some((e) => e.status === "done") ? "done" : "active" },
    { status: v.length === 0 ? "waiting" : v.some((e) => e.status === "running") ? "active" : "done" },
  ];
}

export default function HomePage() {
  const router = useRouter();
  const { input, result, isRunning, liveEvents, runPlan, resetPlan } = usePlan();

  const handleSubmit = async (nextInput: EventInput) => {
    const out = await runPlan(nextInput);
    if (out) {
      router.push("/plan");
    }
  };

  const steps = deriveSteps(liveEvents);
  const labels = [
    "Structuring phases & tasks",
    "Drafting schedule, budget & checklist",
    "Checking conflicts & auto-fixing",
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#2563EB] text-[10px] font-bold text-white">
              EP
            </span>
            <h1 className="text-sm font-semibold tracking-tight text-[#0F172A]">
              EventPilot AI
            </h1>
          </div>

          {result && !isRunning && (
            <Link
              href="/plan"
              className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#2563EB] hover:bg-[#F8FAFC]"
            >
              Active Plan →
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        {isRunning ? (
          <section
            aria-label="Generating plan"
            aria-live="polite"
            className="mx-auto max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6"
          >
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-4 w-4 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin"
              />
              <h2 className="text-sm font-semibold text-[#0F172A]">{input.eventType}</h2>
            </div>

            <ol className="mt-5 space-y-2.5">
              {steps.map((st, idx) => (
                <li
                  key={labels[idx]}
                  className="flex items-center justify-between rounded-md border border-[#E2E8F0] px-3.5 py-2.5 text-xs"
                >
                  <span
                    className={
                      st.status === "waiting" ? "text-[#94A3B8]" : "font-medium text-[#0F172A]"
                    }
                  >
                    {idx + 1}. {labels[idx]}
                  </span>
                  <span
                    className={`font-semibold ${
                      st.status === "done"
                        ? "text-[#047857]"
                        : st.status === "active"
                          ? "text-[#2563EB]"
                          : "text-[#94A3B8]"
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
