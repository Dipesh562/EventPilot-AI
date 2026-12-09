"use client";

import { useState, type FormEvent } from "react";
import {
  diffCalendarDays,
  EventInputSchema,
  getEventPresets,
  getTodayInIndia,
  type EventInput,
} from "@/lib/schema";

interface EventFormProps {
  initialValue: EventInput;
  isRunning: boolean;
  onSubmit: (input: EventInput) => void;
  onReset?: () => void;
  hasResult?: boolean;
}

type FieldErrors = Partial<Record<keyof EventInput, string>>;

interface FormDraftState {
  eventType: string;
  eventDate: string;
  budget: string;
  guestCount: string;
  startTime: string;
  durationHours: string;
  foodFloorPerGuest: string;
  notes: string;
}

function toFormState(input: EventInput): FormDraftState {
  return {
    eventType: input.eventType,
    eventDate: input.eventDate,
    budget: String(input.budget),
    guestCount: String(input.guestCount),
    startTime: input.startTime,
    durationHours: String(input.durationHours),
    foodFloorPerGuest: String(input.foodFloorPerGuest),
    notes: input.notes,
  };
}

export function EventForm({
  initialValue,
  isRunning,
  onSubmit,
  onReset,
  hasResult = false,
}: EventFormProps) {
  const [today] = useState<string>(() => getTodayInIndia());
  const [presets] = useState(() => getEventPresets(today));
  const [form, setForm] = useState<FormDraftState>(() => toFormState(initialValue));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [showOptional, setShowOptional] = useState<boolean>(false);

  // Sync external updates (e.g. "Use minimum budget" quick-fix button)
  const applyInput = (next: EventInput, presetId: string | null = null) => {
    setForm(toFormState(next));
    setErrors({});
    setActivePresetId(presetId);
  };

  const handlePresetClick = (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    applyInput(preset.buildInput(today), preset.id);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const candidate = {
      eventType: form.eventType,
      eventDate: form.eventDate,
      budget: form.budget === "" ? Number.NaN : Number(form.budget),
      guestCount: form.guestCount === "" ? Number.NaN : Number(form.guestCount),
      startTime: form.startTime.trim() || "10:00",
      durationHours: form.durationHours === "" ? 6 : Number(form.durationHours),
      foodFloorPerGuest: form.foodFloorPerGuest === "" ? 80 : Number(form.foodFloorPerGuest),
      notes: form.notes,
    };

    const parsed = EventInputSchema.safeParse(candidate);
    const nextErrors: FieldErrors = {};

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof EventInput | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    if (diffCalendarDays(today, parsed.data.eventDate) < 0) {
      nextErrors.eventDate = `Event date cannot be in the past (today in IST is ${today}).`;
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    onSubmit(parsed.data);
  };

  const inputBaseClass =
    "mt-1 block w-full rounded-lg border border-[#C6D0DC] bg-white px-3 py-2 text-sm text-[#16202E] placeholder:text-[#7B8A9E] focus:border-[#2447D8] focus:outline-2 focus:outline-offset-0 focus:outline-[#2447D8]/25 disabled:bg-[#F1F4F8] disabled:text-[#516075]";

  return (
    <section
      aria-label="Event parameters"
      className="rounded-xl border border-[#D8DEE6] bg-white p-4 sm:p-6 shadow-xs"
    >
      <div className="flex flex-col gap-3 border-b border-[#E5EAF0] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-[#16202E]">
            1. Event Brief
          </h2>
          <p className="text-sm text-[#516075]">
            Enter your constraints or load a preset to run the three-agent planner and auditor.
          </p>
        </div>
        {hasResult && onReset && (
          <button
            type="button"
            onClick={onReset}
            disabled={isRunning}
            className="self-start rounded-lg border border-[#C6D0DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#16202E] hover:bg-[#F7F8FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:opacity-50"
          >
            Clear output
          </button>
        )}
      </div>

      {/* Presets */}
      <div className="mt-4">
        <span className="block text-xs font-semibold uppercase tracking-wide text-[#516075]">
          Quick presets
        </span>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {presets.map((preset) => {
            const selected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isRunning}
                onClick={() => handlePresetClick(preset.id)}
                className={`rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:opacity-50 ${
                  selected
                    ? "border-[#2447D8] bg-[#EEF2FF] text-[#16202E]"
                    : "border-[#D8DEE6] bg-[#FAFBFC] text-[#16202E] hover:border-[#98A8BD] hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-bold">{preset.label}</span>
                  {selected && (
                    <span className="text-[11px] font-semibold text-[#2447D8]">Loaded</span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-[#516075] tabular-nums">{preset.summary}</div>
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        {/* Core 4 required inputs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="eventType" className="block text-xs font-semibold text-[#16202E]">
              Event type <span className="text-[#B3261E]">*</span>
            </label>
            <input
              id="eventType"
              name="eventType"
              type="text"
              required
              disabled={isRunning}
              value={form.eventType}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((prev) => ({ ...prev, eventType: e.target.value }));
              }}
              placeholder="e.g. College TechFest"
              aria-invalid={Boolean(errors.eventType)}
              aria-describedby={errors.eventType ? "eventType-error" : undefined}
              className={inputBaseClass}
            />
            {errors.eventType && (
              <p id="eventType-error" role="alert" className="mt-1 text-xs font-medium text-[#B3261E]">
                {errors.eventType}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="eventDate" className="block text-xs font-semibold text-[#16202E]">
              Event date <span className="text-[#B3261E]">*</span>
            </label>
            <input
              id="eventDate"
              name="eventDate"
              type="date"
              required
              disabled={isRunning}
              value={form.eventDate}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((prev) => ({ ...prev, eventDate: e.target.value }));
              }}
              aria-invalid={Boolean(errors.eventDate)}
              aria-describedby={errors.eventDate ? "eventDate-error" : undefined}
              className={`${inputBaseClass} tabular-nums`}
            />
            {errors.eventDate && (
              <p id="eventDate-error" role="alert" className="mt-1 text-xs font-medium text-[#B3261E]">
                {errors.eventDate}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="budget" className="block text-xs font-semibold text-[#16202E]">
              Total budget (₹) <span className="text-[#B3261E]">*</span>
            </label>
            <input
              id="budget"
              name="budget"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              disabled={isRunning}
              value={form.budget}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((prev) => ({ ...prev, budget: e.target.value }));
              }}
              placeholder="50000"
              aria-invalid={Boolean(errors.budget)}
              aria-describedby={errors.budget ? "budget-error" : undefined}
              className={`${inputBaseClass} tabular-nums`}
            />
            {errors.budget && (
              <p id="budget-error" role="alert" className="mt-1 text-xs font-medium text-[#B3261E]">
                {errors.budget}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="guestCount" className="block text-xs font-semibold text-[#16202E]">
              Expected guests <span className="text-[#B3261E]">*</span>
            </label>
            <input
              id="guestCount"
              name="guestCount"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              disabled={isRunning}
              value={form.guestCount}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((prev) => ({ ...prev, guestCount: e.target.value }));
              }}
              placeholder="300"
              aria-invalid={Boolean(errors.guestCount)}
              aria-describedby={errors.guestCount ? "guestCount-error" : undefined}
              className={`${inputBaseClass} tabular-nums`}
            />
            {errors.guestCount && (
              <p id="guestCount-error" role="alert" className="mt-1 text-xs font-medium text-[#B3261E]">
                {errors.guestCount}
              </p>
            )}
          </div>
        </div>

        {/* Optional inputs toggle / fields */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowOptional((prev) => !prev)}
            aria-expanded={showOptional}
            className="text-xs font-semibold text-[#2447D8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8]"
          >
            {showOptional ? "Hide optional settings" : "Edit optional settings"} (start{" "}
            {form.startTime || "10:00"}, {form.durationHours || "6"} hrs, food floor ₹
            {form.foodFloorPerGuest || "80"}/guest)
          </button>

          {showOptional && (
            <div className="mt-3 space-y-4 rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3 sm:p-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="startTime" className="block text-xs font-semibold text-[#16202E]">
                    Start time (24h)
                  </label>
                  <input
                    id="startTime"
                    name="startTime"
                    type="time"
                    disabled={isRunning}
                    value={form.startTime}
                    onChange={(e) => setForm((prev) => ({ ...prev, startTime: e.target.value }))}
                    aria-invalid={Boolean(errors.startTime)}
                    aria-describedby={errors.startTime ? "startTime-error" : undefined}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                  {errors.startTime && (
                    <p id="startTime-error" role="alert" className="mt-1 text-xs font-medium text-[#B3261E]">
                      {errors.startTime}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="durationHours" className="block text-xs font-semibold text-[#16202E]">
                    Duration (hours)
                  </label>
                  <input
                    id="durationHours"
                    name="durationHours"
                    type="number"
                    min={1}
                    max={18}
                    step={0.5}
                    disabled={isRunning}
                    value={form.durationHours}
                    onChange={(e) => setForm((prev) => ({ ...prev, durationHours: e.target.value }))}
                    aria-invalid={Boolean(errors.durationHours)}
                    aria-describedby={errors.durationHours ? "durationHours-error" : undefined}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                  {errors.durationHours && (
                    <p id="durationHours-error" role="alert" className="mt-1 text-xs font-medium text-[#B3261E]">
                      {errors.durationHours}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="foodFloorPerGuest"
                    className="block text-xs font-semibold text-[#16202E]"
                  >
                    Food floor / guest (₹, 0 = none)
                  </label>
                  <input
                    id="foodFloorPerGuest"
                    name="foodFloorPerGuest"
                    type="number"
                    min={0}
                    step={1}
                    disabled={isRunning}
                    value={form.foodFloorPerGuest}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, foodFloorPerGuest: e.target.value }))
                    }
                    aria-invalid={Boolean(errors.foodFloorPerGuest)}
                    aria-describedby={errors.foodFloorPerGuest ? "foodFloor-error" : undefined}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                  {errors.foodFloorPerGuest && (
                    <p id="foodFloor-error" role="alert" className="mt-1 text-xs font-medium text-[#B3261E]">
                      {errors.foodFloorPerGuest}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="notes" className="block text-xs font-semibold text-[#16202E]">
                    Organiser notes (optional)
                  </label>
                  <span className="text-[11px] text-[#516075] tabular-nums">
                    {form.notes.length}/500
                  </span>
                </div>
                <textarea
                  id="notes"
                  name="notes"
                  rows={2}
                  maxLength={500}
                  disabled={isRunning}
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Rooms, special gear, vegetarian menu, parking constraints..."
                  aria-invalid={Boolean(errors.notes)}
                  aria-describedby={errors.notes ? "notes-error" : undefined}
                  className={inputBaseClass}
                />
                {errors.notes && (
                  <p id="notes-error" role="alert" className="mt-1 text-xs font-medium text-[#B3261E]">
                    {errors.notes}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#516075]">
            Arithmetic, date rules, and budget minimums are verified in code — never trusted to AI.
          </p>
          <button
            type="submit"
            disabled={isRunning}
            className="inline-flex w-full items-center justify-center rounded-lg bg-[#2447D8] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#1C38B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isRunning ? "Agents working..." : "Build my plan"}
          </button>
        </div>
      </form>
    </section>
  );
}

