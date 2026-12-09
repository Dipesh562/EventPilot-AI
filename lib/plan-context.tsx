"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  injectClashAndRepair,
  orchestratePlan,
  stressTestPlan,
  type OrchestrationResult,
  type TimelineEvent,
} from "@/lib/orchestrator";
import {
  getEffectiveCoordinatorCount,
  getEventPresets,
  getTodayInIndia,
  type EventInput,
} from "@/lib/schema";

const STORAGE_KEY = "eventpilot-workspace-v1";

interface PersistedState {
  input: EventInput;
  result: OrchestrationResult | null;
  completedTaskIds: string[];
  acknowledgedIssueIds: string[];
}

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
  return getEventPresets(today)[0]!.buildInput(today);
}

export function PlanProvider({ children }: { children: ReactNode }) {
  const [input, setInput] = useState<EventInput>(getDefaultInput);
  const [result, setResult] = useState<OrchestrationResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [liveEvents, setLiveEvents] = useState<TimelineEvent[]>([]);
  const [completedTaskIds, setCompletedTaskIds] = useState<Set<string>>(() => new Set());
  const [acknowledgedIssueIds, setAcknowledgedIssueIds] = useState<Set<string>>(() => new Set());
  const [hydrated, setHydrated] = useState(false);

  const lastSubmittedInput = useRef<EventInput | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Hydrate from localStorage on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        if (parsed.input) {
          setInput({
            ...parsed.input,
            coordinatorCount: getEffectiveCoordinatorCount(parsed.input),
          });
        }
        if (parsed.result !== undefined && parsed.result !== null) {
          setResult({
            ...parsed.result,
            input: {
              ...parsed.result.input,
              coordinatorCount: getEffectiveCoordinatorCount(parsed.result.input),
            },
          });
        } else if (parsed.result === null) {
          setResult(null);
        }
        if (Array.isArray(parsed.completedTaskIds)) {
          setCompletedTaskIds(new Set(parsed.completedTaskIds));
        }
        if (Array.isArray(parsed.acknowledgedIssueIds)) {
          setAcknowledgedIssueIds(new Set(parsed.acknowledgedIssueIds));
        }
      }
    } catch {
      // Ignore corrupt storage
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist to localStorage on state changes
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: PersistedState = {
        input,
        result,
        completedTaskIds: Array.from(completedTaskIds),
        acknowledgedIssueIds: Array.from(acknowledgedIssueIds),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, input, result, completedTaskIds, acknowledgedIssueIds]);

  const runPlan = useCallback(async (nextInput: EventInput): Promise<OrchestrationResult | null> => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    lastSubmittedInput.current = nextInput;
    setInput(nextInput);
    setIsRunning(true);
    setLiveEvents([]);
    setResult(null);
    setCompletedTaskIds(new Set());
    setAcknowledgedIssueIds(new Set());

    const out = await orchestratePlan(nextInput, {
      signal: controller.signal,
      onEvent: (ev) => {
        setLiveEvents((prev) => [...prev, ev]);
      },
    });

    if (!controller.signal.aborted) {
      setResult(out);
      setIsRunning(false);
      return out;
    }
    return null;
  }, []);

  const applyAdjustedInput = useCallback(
    async (nextInput: EventInput) => runPlan(nextInput),
    [runPlan],
  );

  const retryRun = useCallback(async () => {
    const target = lastSubmittedInput.current ?? input;
    return runPlan(target);
  }, [input, runPlan]);

  const resetPlan = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsRunning(false);
    setLiveEvents([]);
    setResult(null);
    setCompletedTaskIds(new Set());
    setAcknowledgedIssueIds(new Set());
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const runScenario = useCallback(
    async (nextInput: EventInput, label: string) => {
      if (!result || isRunning) return;
      setInput(nextInput);
      lastSubmittedInput.current = nextInput;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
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
    [isRunning, result],
  );

  const add50Guests = useCallback(async () => {
    if (!result) return;
    await runScenario(
      { ...result.input, guestCount: result.input.guestCount + 50 },
      "+50 guests",
    );
  }, [result, runScenario]);

  const cutBudget20 = useCallback(async () => {
    if (!result) return;
    await runScenario(
      { ...result.input, budget: Math.max(1, Math.round(result.input.budget * 0.8)) },
      "Budget -20%",
    );
  }, [result, runScenario]);

  const injectClash = useCallback(async () => {
    if (!result || !result.draft || !result.plan || isRunning) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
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
  }, [isRunning, result]);

  const toggleTask = useCallback((taskId: string) => {
    setCompletedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }, []);

  const toggleAcknowledgeIssue = useCallback((issueId: string) => {
    setAcknowledgedIssueIds((prev) => {
      const next = new Set(prev);
      if (next.has(issueId)) next.delete(issueId);
      else next.add(issueId);
      return next;
    });
  }, []);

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

export function usePlan() {
  const ctx = useContext(PlanContext);
  if (!ctx) {
    throw new Error("usePlan must be used within a PlanProvider");
  }
  return ctx;
}

