"use client";

import { useState, type FormEvent } from "react";
import {
  diffCalendarDays,
  EventInputSchema,
  getEffectiveCoordinatorCount,
  getEventPresets,
  getTodayInIndia,
  type EventInput,
} from "@/lib/schema";
import { formatINR } from "@/lib/validators";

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
  coordinatorCount: string;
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
    coordinatorCount: String(getEffectiveCoordinatorCount(input)),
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
  const [showOptional, setShowOptional] = useState(false);

  const applyInput = (next: EventInput, presetId: string | null = null) => {
    setForm(toFormState(next));
    setErrors({});
    setActivePresetId(presetId);
  };

  const validateAndSubmit = (candidateInput: EventInput | null = null) => {
    const candidate = candidateInput ?? {
      eventType: form.eventType,
      eventDate: form.eventDate,
      budget: form.budget === "" ? Number.NaN : Number(form.budget),
      guestCount: form.guestCount === "" ? Number.NaN : Number(form.guestCount),
      coordinatorCount:
        form.coordinatorCount.trim() === "" ? undefined : Number(form.coordinatorCount),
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
      nextErrors.eventDate = `Date cannot be before ${today}.`;
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    onSubmit(parsed.data);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    validateAndSubmit(null);
  };

  const inputClass =
    "mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-2 focus:outline-offset-0 focus:outline-[#2563EB]/20 disabled:bg-[#F8FAFC] disabled:text-[#64748B]";

  return (
    <section
      aria-label="Event setup"
      className="mx-auto max-w-2xl rounded-xl border border-[#E2E8F0] bg-white p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[#0F172A]">Plan an Event</h2>
        {hasResult && onReset && (
          <button
            type="button"
            onClick={onReset}
            disabled={isRunning}
            className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
          >
            Reset
          </button>
        )}
      </div>

      {/* 1-Click Presets */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {presets.map((preset) => {
          const sample = preset.buildInput(today);
          const selected = activePresetId === preset.id;
          return (
            <div
              key={preset.id}
              className={`rounded-md border p-2.5 transition-colors ${
                selected
                  ? "border-[#2563EB] bg-[#EFF6FF]/60"
                  : "border-[#E2E8F0] bg-[#F8FAFC]/60 hover:border-[#CBD5E1]"
              }`}
            >
              <button
                type="button"
                disabled={isRunning}
                onClick={() => applyInput(sample, preset.id)}
                className="w-full text-left disabled:opacity-50"
              >
                <div className="text-xs font-semibold text-[#0F172A]">{preset.label}</div>
                <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                  {sample.guestCount} · {formatINR(sample.budget)}
                </div>
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => {
                  applyInput(sample, preset.id);
                  validateAndSubmit(sample);
                }}
                className="mt-1.5 text-[11px] font-medium text-[#2563EB] hover:underline disabled:opacity-50"
              >
                Run →
              </button>
            </div>
          );
        })}
      </div>

      {/* 5 Crisp Inputs */}
      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="eventType" className="block text-xs font-medium text-[#475569]">
              Event type
            </label>
            <input
              id="eventType"
              type="text"
              required
              disabled={isRunning}
              value={form.eventType}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((p) => ({ ...p, eventType: e.target.value }));
              }}
              placeholder="College TechFest"
              aria-invalid={Boolean(errors.eventType)}
              className={inputClass}
            />
            {errors.eventType && (
              <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                {errors.eventType}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="eventDate" className="block text-xs font-medium text-[#475569]">
              Date
            </label>
            <input
              id="eventDate"
              type="date"
              required
              disabled={isRunning}
              value={form.eventDate}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((p) => ({ ...p, eventDate: e.target.value }));
              }}
              aria-invalid={Boolean(errors.eventDate)}
              className={`${inputClass} tabular-nums`}
            />
            {errors.eventDate && (
              <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                {errors.eventDate}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="budget" className="block text-xs font-medium text-[#475569]">
              Budget (₹)
            </label>
            <input
              id="budget"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              disabled={isRunning}
              value={form.budget}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((p) => ({ ...p, budget: e.target.value }));
              }}
              placeholder="50000"
              aria-invalid={Boolean(errors.budget)}
              className={`${inputClass} tabular-nums`}
            />
            {errors.budget && (
              <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                {errors.budget}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="guestCount" className="block text-xs font-medium text-[#475569]">
              Guests
            </label>
            <input
              id="guestCount"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              disabled={isRunning}
              value={form.guestCount}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((p) => ({ ...p, guestCount: e.target.value }));
              }}
              placeholder="300"
              aria-invalid={Boolean(errors.guestCount)}
              className={`${inputClass} tabular-nums`}
            />
            {errors.guestCount && (
              <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                {errors.guestCount}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="coordinatorCount" className="block text-xs font-medium text-[#475569]">
              Coordinators
            </label>
            <input
              id="coordinatorCount"
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              step={1}
              required
              disabled={isRunning}
              value={form.coordinatorCount}
              onChange={(e) => {
                setActivePresetId(null);
                setForm((p) => ({ ...p, coordinatorCount: e.target.value }));
              }}
              placeholder="8"
              aria-invalid={Boolean(errors.coordinatorCount)}
              className={`${inputClass} tabular-nums`}
            />
            {errors.coordinatorCount && (
              <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                {errors.coordinatorCount}
              </p>
            )}
          </div>
        </div>

        {/* Additional details link */}
        <div>
          <button
            type="button"
            onClick={() => setShowOptional((p) => !p)}
            aria-expanded={showOptional}
            className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
          >
            {showOptional ? "Hide details −" : "Additional details (optional) +"}
          </button>

          {showOptional && (
            <div className="mt-3 space-y-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="startTime" className="block text-xs font-medium text-[#475569]">
                    Start time
                  </label>
                  <input
                    id="startTime"
                    type="time"
                    disabled={isRunning}
                    value={form.startTime}
                    onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                    className={`${inputClass} tabular-nums`}
                  />
                  {errors.startTime && (
                    <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                      {errors.startTime}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="durationHours" className="block text-xs font-medium text-[#475569]">
                    Hours
                  </label>
                  <input
                    id="durationHours"
                    type="number"
                    min={1}
                    max={18}
                    step={0.5}
                    disabled={isRunning}
                    value={form.durationHours}
                    onChange={(e) => setForm((p) => ({ ...p, durationHours: e.target.value }))}
                    className={`${inputClass} tabular-nums`}
                  />
                  {errors.durationHours && (
                    <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                      {errors.durationHours}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="foodFloorPerGuest" className="block text-xs font-medium text-[#475569]">
                    Food floor (₹/guest)
                  </label>
                  <input
                    id="foodFloorPerGuest"
                    type="number"
                    min={0}
                    step={1}
                    disabled={isRunning}
                    value={form.foodFloorPerGuest}
                    onChange={(e) => setForm((p) => ({ ...p, foodFloorPerGuest: e.target.value }))}
                    className={`${inputClass} tabular-nums`}
                  />
                  {errors.foodFloorPerGuest && (
                    <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                      {errors.foodFloorPerGuest}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="notes" className="block text-xs font-medium text-[#475569]">
                  Notes ({form.notes.length}/500)
                </label>
                <textarea
                  id="notes"
                  rows={2}
                  maxLength={500}
                  disabled={isRunning}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Rooms, equipment, or menu constraints..."
                  className={inputClass}
                />
                {errors.notes && (
                  <p role="alert" className="mt-1 text-xs text-[#BE123C]">
                    {errors.notes}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={isRunning}
          className="w-full rounded-md bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
        >
          {isRunning ? "Building plan…" : "Build my plan"}
        </button>
      </form>
    </section>
  );
}
