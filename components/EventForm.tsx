"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import {
  DEFAULT_DURATION_HOURS,
  DEFAULT_FOOD_FLOOR_PER_GUEST,
  DEFAULT_START_TIME,
} from "@/lib/constants";
import {
  diffCalendarDays,
  EventInputSchema,
  getEffectiveCoordinatorCount,
  getEventPresets,
  getTodayInIndia,
  type EventInput,
} from "@/lib/schema";
import { CoreEventFields } from "./CoreEventFields";
import {
  OptionalDetailsFields,
  type FieldErrors,
  type FormDraftState,
} from "./OptionalDetailsFields";
import { PresetGrid } from "./PresetGrid";

interface EventFormProps {
  initialValue: EventInput;
  isRunning: boolean;
  onSubmit: (input: EventInput) => void;
  onReset?: () => void;
  hasResult?: boolean;
}

const VALID_FIELD_KEYS = new Set<keyof EventInput>([
  "eventType",
  "eventDate",
  "budget",
  "guestCount",
  "coordinatorCount",
  "startTime",
  "durationHours",
  "foodFloorPerGuest",
  "notes",
]);

function toFormFieldKey(segment: unknown): keyof EventInput | undefined {
  if (typeof segment !== "string") return undefined;
  return VALID_FIELD_KEYS.has(segment as keyof EventInput)
    ? (segment as keyof EventInput)
    : undefined;
}

function toFormState(input: EventInput): FormDraftState {
  return {
    eventType: input.eventType,
    eventDate: input.eventDate,
    budget: String(input.budget),
    guestCount: String(input.guestCount),
    coordinatorCount: String(getEffectiveCoordinatorCount(input)),
    startTime: input.startTime,
    durationHours: String(input.durationHours),
    foodFloorPerGuest: String(input.foodFloorPerGuest),
    notes: input.notes,
  };
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

/** Accessible setup form validating core event parameters with Zod before planning begins. */
export function EventForm({
  initialValue,
  isRunning,
  onSubmit,
  onReset,
  hasResult = false,
}: EventFormProps): ReactElement {
  const [today] = useState<string>(() => getTodayInIndia());
  const [presets] = useState(() => getEventPresets(today));
  const [form, setForm] = useState<FormDraftState>(() => toFormState(initialValue));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [showOptional, setShowOptional] = useState(false);

  const applyInput = (next: EventInput, presetId: string | null = null): void => {
    setForm(toFormState(next));
    setErrors({});
    setActivePresetId(presetId);
  };

  const handleCoreFieldChange = (field: keyof FormDraftState, value: string): void => {
    setActivePresetId(null);
    setForm((p) => ({ ...p, [field]: value }));
  };

  const validateAndSubmit = (candidateInput: EventInput | null = null): void => {
    const candidate = candidateInput ?? {
      eventType: form.eventType,
      eventDate: form.eventDate,
      budget: form.budget === "" ? Number.NaN : Number(form.budget),
      guestCount: form.guestCount === "" ? Number.NaN : Number(form.guestCount),
      coordinatorCount:
        form.coordinatorCount.trim() === "" ? undefined : Number(form.coordinatorCount),
      startTime: form.startTime.trim() || DEFAULT_START_TIME,
      durationHours: form.durationHours === "" ? DEFAULT_DURATION_HOURS : Number(form.durationHours),
      foodFloorPerGuest:
        form.foodFloorPerGuest === ""
          ? DEFAULT_FOOD_FLOOR_PER_GUEST
          : Number(form.foodFloorPerGuest),
      notes: form.notes,
    };

    const parsed = EventInputSchema.safeParse(candidate);
    const nextErrors: FieldErrors = {};

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = toFormFieldKey(issue.path[0]);
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    if (diffCalendarDays(today, parsed.data.eventDate) < 0) {
      nextErrors.eventDate = `Date cannot be before ${today}.`;
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    onSubmit(parsed.data);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    validateAndSubmit(null);
  };

  const inputClass =
    "mt-1 block w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 disabled:bg-[#F8FAFC] disabled:text-[#475569]";

  return (
    <section
      aria-labelledby="event-form-heading"
      className="mx-auto max-w-2xl rounded-xl border border-[#E2E8F0] bg-white p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h1 id="event-form-heading" className="text-lg font-semibold text-[#0F172A]">
          Plan an Event
        </h1>
        {hasResult && onReset && (
          <button
            type="button"
            onClick={onReset}
            disabled={isRunning}
            className={`rounded px-2 py-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] ${FOCUS_RING}`}
          >
            Reset
          </button>
        )}
      </div>

      <PresetGrid
        presets={presets}
        today={today}
        activePresetId={activePresetId}
        disabled={isRunning}
        onSelect={(sample, id) => applyInput(sample, id)}
        onQuickRun={(sample, id) => {
          applyInput(sample, id);
          validateAndSubmit(sample);
        }}
      />

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <CoreEventFields
          form={form}
          errors={errors}
          disabled={isRunning}
          inputClass={inputClass}
          onFieldChange={handleCoreFieldChange}
        />

        <div>
          <button
            type="button"
            onClick={() => setShowOptional((p) => !p)}
            aria-expanded={showOptional}
            aria-controls="optional-event-details"
            className={`rounded text-xs font-medium text-[#475569] hover:text-[#0F172A] ${FOCUS_RING}`}
          >
            {showOptional ? "Hide details −" : "Additional details (optional) +"}
          </button>

          {showOptional && (
            <OptionalDetailsFields
              form={form}
              errors={errors}
              disabled={isRunning}
              inputClass={inputClass}
              onChange={setForm}
            />
          )}
        </div>

        <button
          type="submit"
          disabled={isRunning}
          className={`w-full rounded-md bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60 ${FOCUS_RING}`}
        >
          {isRunning ? "Building plan…" : "Build my plan"}
        </button>
      </form>
    </section>
  );
}
