"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { EVENT_STORAGE_KEY } from "@/lib/constants";
import {
  injectClashAndRepair,
  orchestratePlan,
  stressTestPlan,
  type OrchestrationResult,
  type TimelineEvent,
} from "@/lib/orchestrator";
import {
  addDaysToDate,
  getEventPresets,
  getTodayInIndia,
  type EventInput,
} from "@/lib/schema";
import { PersistedWorkspaceSchema } from "@/lib/workspace-schema";

interface PlanContextValue {
  input: EventInput;
  result: OrchestrationResult | null;
  isRunning: boolean;
  liveEvents: TimelineEvent[];
  completedTaskIds: Set<string>;
  acknowledgedIssueIds: Set<string>;
  hydrated: boolean;
  runPlan: (nextInput: EventInput) => Promise<OrchestrationResult | null>;
  applyAdjustedInput: (nextInput: EventInput) => Promise<OrchestrationResult | null>;
  retryRun: () => Promise<OrchestrationResult | null>;
  resetPlan: () => void;
  add50Guests: () => Promise<void>;
  cutBudget20: () => Promise<void>;
  runScenario: (nextInput: EventInput, label: string) => Promise<void>;
  injectClash: () => Promise<void>;
  toggleTask: (taskId: string) => void;
  toggleAcknowledgeIssue: (issueId: string) => void;
}

const PlanContext = createContext<PlanContextValue | null>(null);

function getDefaultInput(): EventInput {
  const today = getTodayInIndia();
  const firstPreset = getEventPresets(today)[0];
  if (firstPreset) return firstPreset.buildInput(today);
  return {
    eventType: "College TechFest",
    eventDate: addDaysToDate(today, 14),
    budget: 50000,
    guestCount: 300,
    coordinatorCount: 8,
    startTime: "10:00",
    durationHours: 6,
    foodFloorPerGuest: 80,
    notes: "",
  };
}

function toggleSetValue(setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string): void {
  setter((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
}

/** Provides persistent event state, agent execution controls, and checklist tracking across routes. */
export function PlanProvider({ children }: { children: ReactNode }): ReactElement {
  const [input, setInput] = useState<EventInput>(getDefaultInput);
  const [result, setResult] = useState<OrchestrationResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [liveEvents, setLiveEvents] = useState<TimelineEvent[]>([]);
  const [completedTaskIds, setCompletedTaskIds] = useState<Set<string>>(() => new Set());
  const [acknowledgedIssueIds, setAcknowledgedIssueIds] = useState<Set<string>>(() => new Set());
  const [hydrated, setHydrated] = useState(false);

  const lastSubmittedInput = useRef<EventInput | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(EVENT_STORAGE_KEY);
      if (raw) {
        const parsedJson: unknown = JSON.parse(raw);
        const validated = PersistedWorkspaceSchema.safeParse(parsedJson);
        if (validated.success) {
          setInput(validated.data.input);
          setResult(validated.data.result);
          setCompletedTaskIds(new Set(validated.data.completedTaskIds));
          setAcknowledgedIssueIds(new Set(validated.data.acknowledgedIssueIds));
        } else {
          window.localStorage.removeItem(EVENT_STORAGE_KEY);
        }
      }
    } catch {
      try {
        window.localStorage.removeItem(EVENT_STORAGE_KEY);
      } catch {
        // Ignore unavailable storage
      }
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload = {
        input,
        result,
        completedTaskIds: Array.from(completedTaskIds),
        acknowledgedIssueIds: Array.from(acknowledgedIssueIds),
      };
      window.localStorage.setItem(EVENT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, input, result, completedTaskIds, acknowledgedIssueIds]);

  const startAbortScope = useCallback((): AbortController => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    return controller;
  }, []);

  const runPlan = useCallback(
    async (nextInput: EventInput): Promise<OrchestrationResult | null> => {
      const controller = startAbortScope();
      lastSubmittedInput.current = nextInput;
      setInput(nextInput);
      setIsRunning(true);
      setLiveEvents([]);
      setResult(null);
      setCompletedTaskIds(new Set());
      setAcknowledgedIssueIds(new Set());

      const out = await orchestratePlan(nextInput, {
        signal: controller.signal,
        onEvent: (ev) => setLiveEvents((prev) => [...prev, ev]),
      });

      if (!controller.signal.aborted) {
        setResult(out);
        setIsRunning(false);
        return out;
      }
      return null;
    },
    [startAbortScope],
  );

  const applyAdjustedInput = useCallback(
    async (nextInput: EventInput): Promise<OrchestrationResult | null> => runPlan(nextInput),
    [runPlan],
  );

  const retryRun = useCallback(async (): Promise<OrchestrationResult | null> => {
    const target = lastSubmittedInput.current ?? input;
    return runPlan(target);
  }, [input, runPlan]);

  const resetPlan = useCallback((): void => {
    abortControllerRef.current?.abort();
    setIsRunning(false);
    setLiveEvents([]);
    setResult(null);
    setCompletedTaskIds(new Set());
    setAcknowledgedIssueIds(new Set());
    try {
      window.localStorage.removeItem(EVENT_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
  }, []);

  const runScenario = useCallback(
    async (nextInput: EventInput, label: string): Promise<void> => {
      if (!result || isRunning) return;
      setInput(nextInput);
      lastSubmittedInput.current = nextInput;

      const controller = startAbortScope();
      setIsRunning(true);
      setLiveEvents([]);
      const snapshot = result;

      const out = await stressTestPlan({
        previousResult: snapshot,
        nextInput,
        label,
        options: {
          signal: controller.signal,
          onEvent: (ev) => setLiveEvents((prev) => [...prev, ev]),
        },
      });
      if (!controller.signal.aborted) {
        setResult(out);
        setIsRunning(false);
      }
    },
    [isRunning, result, startAbortScope],
  );

  const add50Guests = useCallback(async (): Promise<void> => {
    if (!result) return;
    await runScenario(
      { ...result.input, guestCount: result.input.guestCount + 50 },
      "+50 guests",
    );
  }, [result, runScenario]);

  const cutBudget20 = useCallback(async (): Promise<void> => {
    if (!result) return;
    await runScenario(
      { ...result.input, budget: Math.max(1, Math.round(result.input.budget * 0.8)) },
      "Budget -20%",
    );
  }, [result, runScenario]);

  const injectClash = useCallback(async (): Promise<void> => {
    if (!result || !result.draft || !result.plan || isRunning) return;
    const controller = startAbortScope();
    setIsRunning(true);
    setLiveEvents([]);
    const snapshot = result;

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
  }, [isRunning, result, startAbortScope]);

  const toggleTask = useCallback(
    (taskId: string): void => toggleSetValue(setCompletedTaskIds, taskId),
    [],
  );

  const toggleAcknowledgeIssue = useCallback(
    (issueId: string): void => toggleSetValue(setAcknowledgedIssueIds, issueId),
    [],
  );

  return (
    <PlanContext.Provider
      value={{
        input,
        result,
        isRunning,
        liveEvents,
        completedTaskIds,
        acknowledgedIssueIds,
        hydrated,
        runPlan,
        applyAdjustedInput,
        retryRun,
        resetPlan,
        add50Guests,
        cutBudget20,
        runScenario,
        injectClash,
        toggleTask,
        toggleAcknowledgeIssue,
      }}
    >
      {children}
    </PlanContext.Provider>
  );
}

/** Accesses active EventPilot workspace state and agent runners within PlanProvider. */
export function usePlan(): PlanContextValue {
  const ctx = useContext(PlanContext);
  if (!ctx) {
    throw new Error("usePlan must be used within a PlanProvider");
  }
  return ctx;
}
