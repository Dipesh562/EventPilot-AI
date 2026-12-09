"use client";

import { useRef, useState } from "react";
import { AgentTimeline } from "@/components/AgentTimeline";
import { EventForm } from "@/components/EventForm";
import { PlanView } from "@/components/PlanView";
import {
  injectClashAndRepair,
  orchestratePlan,
  stressTestPlan,
  type OrchestrationResult,
  type TimelineEvent,
} from "@/lib/orchestrator";
import { getEventPresets, getTodayInIndia, type EventInput } from "@/lib/schema";

export default function HomePage() {
  const [defaultInput, setDefaultInput] = useState<EventInput>(() => {
    const today = getTodayInIndia();
    const first = getEventPresets(today)[0]!;
    return first.buildInput(today);
  });
  const [formKey, setFormKey] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [liveEvents, setLiveEvents] = useState<TimelineEvent[]>([]);
  const [result, setResult] = useState<OrchestrationResult | null>(null);
  const lastSubmittedInput = useRef<EventInput | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const runPlan = async (input: EventInput) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    lastSubmittedInput.current = input;
    setIsRunning(true);
    setLiveEvents([]);
    setResult(null);

    const out = await orchestratePlan(input, {
      signal: controller.signal,
      onEvent: (ev) => {
        setLiveEvents((prev) => [...prev, ev]);
      },
    });

    if (!controller.signal.aborted) {
      setResult(out);
      setIsRunning(false);
    }
  };

  const handleApplyAdjustedInput = (nextInput: EventInput) => {
    setDefaultInput(nextInput);
    setFormKey((k) => k + 1);
    void runPlan(nextInput);
  };

  const handleRetry = () => {
    if (lastSubmittedInput.current) {
      void runPlan(lastSubmittedInput.current);
    }
  };

  const handleReset = () => {
    abortControllerRef.current?.abort();
    setIsRunning(false);
    setLiveEvents([]);
    setResult(null);
  };

  const handleAdd50Guests = async () => {
    if (!result || isRunning) return;
    const nextInput: EventInput = {
      ...result.input,
      guestCount: result.input.guestCount + 50,
    };
    setDefaultInput(nextInput);
    setFormKey((k) => k + 1);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    lastSubmittedInput.current = nextInput;
    setIsRunning(true);
    setLiveEvents([]);
    const snapshot = result;
    setResult(null);

    const out = await stressTestPlan({
      previousResult: snapshot,
      nextInput,
      label: "+50 guests",
      options: {
        signal: controller.signal,
        onEvent: (ev) => setLiveEvents((prev) => [...prev, ev]),
      },
    });
    if (!controller.signal.aborted) {
      setResult(out);
      setIsRunning(false);
    }
  };

  const handleCutBudget20 = async () => {
    if (!result || isRunning) return;
    const nextInput: EventInput = {
      ...result.input,
      budget: Math.max(1, Math.round(result.input.budget * 0.8)),
    };
    setDefaultInput(nextInput);
    setFormKey((k) => k + 1);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    lastSubmittedInput.current = nextInput;
    setIsRunning(true);
    setLiveEvents([]);
    const snapshot = result;
    setResult(null);

    const out = await stressTestPlan({
      previousResult: snapshot,
      nextInput,
      label: "Budget -20%",
      options: {
        signal: controller.signal,
        onEvent: (ev) => setLiveEvents((prev) => [...prev, ev]),
      },
    });
    if (!controller.signal.aborted) {
      setResult(out);
      setIsRunning(false);
    }
  };

  const handleInjectClash = async () => {
    if (!result || !result.draft || !result.plan || isRunning) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsRunning(true);
    setLiveEvents([]);
    const snapshot = result;
    setResult(null);

    const out = await injectClashAndRepair({
      previousResult: snapshot,
      options: {
        signal: controller.signal,
        onEvent: (ev) => setLiveEvents((prev) => [...prev, ev]),
      },
    });
    if (!controller.signal.aborted) {
      setResult(out);
      setIsRunning(false);
    }
  };

  const showWorkspace = isRunning || result !== null || liveEvents.length > 0;

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#16202E]">
      <header className="border-b border-[#D8DEE6] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#2447D8] text-xs font-extrabold text-white"
              >
                EP
              </span>
              <h1 className="font-display text-xl font-extrabold tracking-tight text-[#16202E] sm:text-2xl">
                EventPilot AI
              </h1>
            </div>
            <p className="mt-1 text-sm text-[#516075]">
              Three agents share one event run sheet, verify the numbers in code, repair conflicts, and tell you honestly when a plan cannot work.
            </p>
          </div>
          <div className="text-xs font-medium text-[#516075]">
            Code checks the rules · AI checks the judgement
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="print:hidden">
          <EventForm
            key={formKey}
            initialValue={defaultInput}
            isRunning={isRunning}
            onSubmit={runPlan}
            onReset={handleReset}
            hasResult={showWorkspace}
          />
        </div>

        {showWorkspace && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
            <div className="lg:sticky lg:top-4">
              <AgentTimeline events={liveEvents} isRunning={isRunning} />
            </div>

            <div>
              {isRunning && !result ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-[#D8DEE6] bg-white p-6 shadow-xs"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="h-5 w-5 rounded-full border-2 border-[#2447D8] border-t-transparent animate-spin"
                    />
                    <h2 className="font-display text-lg font-bold text-[#16202E]">
                      Coordinating your event run sheet...
                    </h2>
                  </div>
                  <p className="mt-2 text-sm text-[#516075]">
                    Follow live handoffs in the Agent Handoff Log. Code checks and Devil&apos;s Advocate review run automatically once the draft is ready.
                  </p>
                </div>
              ) : (
                result && (
                  <PlanView
                    result={result}
                    isRunning={isRunning}
                    onRetry={handleRetry}
                    onApplyAdjustedInput={handleApplyAdjustedInput}
                    onAdd50Guests={handleAdd50Guests}
                    onCutBudget20={handleCutBudget20}
                    onInjectClash={handleInjectClash}
                  />
                )
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

