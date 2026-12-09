"use client";

import type { ReactElement } from "react";
import { MAX_COORDINATORS, MIN_COORDINATORS } from "@/lib/constants";
import type { FieldErrors, FormDraftState } from "./OptionalDetailsFields";

interface CoreEventFieldsProps {
  form: FormDraftState;
  errors: FieldErrors;
  disabled: boolean;
  inputClass: string;
  onFieldChange: (field: keyof FormDraftState, value: string) => void;
}

/** Accessible 5-field primary grid for Event Type, Date, Budget, Guests, and Coordinators. */
export function CoreEventFields({
  form,
  errors,
  disabled,
  inputClass,
  onFieldChange,
}: CoreEventFieldsProps): ReactElement {
  return (
    <>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="eventType" className="block text-xs font-medium text-[#334155]">
            Event type
          </label>
          <input
            id="eventType"
            type="text"
            required
            disabled={disabled}
            value={form.eventType}
            onChange={(e) => onFieldChange("eventType", e.target.value)}
            placeholder="College TechFest"
            aria-invalid={Boolean(errors.eventType)}
            aria-describedby={errors.eventType ? "eventType-error" : undefined}
            className={inputClass}
          />
          {errors.eventType && (
            <p id="eventType-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
              {errors.eventType}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="eventDate" className="block text-xs font-medium text-[#334155]">
            Date
          </label>
          <input
            id="eventDate"
            type="date"
            required
            disabled={disabled}
            value={form.eventDate}
            onChange={(e) => onFieldChange("eventDate", e.target.value)}
            aria-invalid={Boolean(errors.eventDate)}
            aria-describedby={errors.eventDate ? "eventDate-error" : undefined}
            className={`${inputClass} tabular-nums`}
          />
          {errors.eventDate && (
            <p id="eventDate-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
              {errors.eventDate}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div>
          <label htmlFor="budget" className="block text-xs font-medium text-[#334155]">
            Budget (₹)
          </label>
          <input
            id="budget"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            required
            disabled={disabled}
            value={form.budget}
            onChange={(e) => onFieldChange("budget", e.target.value)}
            placeholder="50000"
            aria-invalid={Boolean(errors.budget)}
            aria-describedby={errors.budget ? "budget-error" : undefined}
            className={`${inputClass} tabular-nums`}
          />
          {errors.budget && (
            <p id="budget-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
              {errors.budget}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="guestCount" className="block text-xs font-medium text-[#334155]">
            Guests
          </label>
          <input
            id="guestCount"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            required
            disabled={disabled}
            value={form.guestCount}
            onChange={(e) => onFieldChange("guestCount", e.target.value)}
            placeholder="300"
            aria-invalid={Boolean(errors.guestCount)}
            aria-describedby={errors.guestCount ? "guestCount-error" : undefined}
            className={`${inputClass} tabular-nums`}
          />
          {errors.guestCount && (
            <p id="guestCount-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
              {errors.guestCount}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="coordinatorCount" className="block text-xs font-medium text-[#334155]">
            Coordinators
          </label>
          <input
            id="coordinatorCount"
            type="number"
            inputMode="numeric"
            min={MIN_COORDINATORS}
            max={MAX_COORDINATORS}
            step={1}
            required
            disabled={disabled}
            value={form.coordinatorCount}
            onChange={(e) => onFieldChange("coordinatorCount", e.target.value)}
            placeholder="8"
            aria-invalid={Boolean(errors.coordinatorCount)}
            aria-describedby={errors.coordinatorCount ? "coordinatorCount-error" : undefined}
            className={`${inputClass} tabular-nums`}
          />
          {errors.coordinatorCount && (
            <p id="coordinatorCount-error" role="alert" className="mt-1 text-xs text-[#BE123C]">
              {errors.coordinatorCount}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

