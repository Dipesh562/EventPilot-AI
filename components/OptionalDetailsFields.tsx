"use client";

import type { ReactElement } from "react";
import { MAX_DURATION_HOURS, MAX_NOTES_LENGTH, MIN_DURATION_HOURS } from "@/lib/constants";
import type { EventInput } from "@/lib/schema";

export interface FormDraftState {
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

export type FieldErrors = Partial<Record<keyof EventInput, string>>;

interface OptionalDetailsFieldsProps {
  form: FormDraftState;
  errors: FieldErrors;
  disabled: boolean;
  inputClass: string;
  onChange: (updater: (prev: FormDraftState) => FormDraftState) => void;
}

/** Progressive-disclosure inputs for schedule bounds, food floor, and organizer notes. */
export function OptionalDetailsFields({
  form,
  errors,
  disabled,
  inputClass,
  onChange,
}: OptionalDetailsFieldsProps): ReactElement {
  return (
    <div
      id="optional-event-details"
      className="mt-3 space-y-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="startTime" className="block text-xs font-medium text-[#334155]">
            Start time
          </label>
          <input
            id="startTime"
            type="time"
            disabled={disabled}
            value={form.startTime}
            aria-invalid={Boolean(errors.startTime)}
            aria-describedby={errors.startTime ? "startTime-error" : undefined}
            onChange={(e) => onChange((p) => ({ ...p, startTime: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.startTime && (
            <p id="startTime-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
              {errors.startTime}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="durationHours" className="block text-xs font-medium text-[#334155]">
            Hours
          </label>
          <input
            id="durationHours"
            type="number"
            min={MIN_DURATION_HOURS}
            max={MAX_DURATION_HOURS}
            step={0.5}
            disabled={disabled}
            value={form.durationHours}
            aria-invalid={Boolean(errors.durationHours)}
            aria-describedby={errors.durationHours ? "durationHours-error" : undefined}
            onChange={(e) => onChange((p) => ({ ...p, durationHours: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.durationHours && (
            <p id="durationHours-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
              {errors.durationHours}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="foodFloorPerGuest" className="block text-xs font-medium text-[#334155]">
            Food floor (₹/guest)
          </label>
          <input
            id="foodFloorPerGuest"
            type="number"
            min={0}
            step={1}
            disabled={disabled}
            value={form.foodFloorPerGuest}
            aria-invalid={Boolean(errors.foodFloorPerGuest)}
            aria-describedby={errors.foodFloorPerGuest ? "foodFloorPerGuest-error" : undefined}
            onChange={(e) => onChange((p) => ({ ...p, foodFloorPerGuest: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.foodFloorPerGuest && (
            <p id="foodFloorPerGuest-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
              {errors.foodFloorPerGuest}
            </p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="notes" className="block text-xs font-medium text-[#334155]">
          Notes ({form.notes.length}/{MAX_NOTES_LENGTH})
        </label>
        <textarea
          id="notes"
          rows={2}
          maxLength={MAX_NOTES_LENGTH}
          disabled={disabled}
          value={form.notes}
          aria-invalid={Boolean(errors.notes)}
          aria-describedby={errors.notes ? "notes-error" : undefined}
          onChange={(e) => onChange((p) => ({ ...p, notes: e.target.value }))}
          placeholder="Rooms, equipment, or menu constraints..."
          className={inputClass}
        />
        {errors.notes && (
          <p id="notes-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
            {errors.notes}
          </p>
        )}
      </div>
    </div>
  );
}

