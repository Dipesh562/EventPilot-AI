"use client";

import type { ReactElement } from "react";
import { formatINR } from "@/lib/format";
import type { EventInput, FeasibilityResult } from "@/lib/schema";

interface InfeasibleCardProps {
  input: EventInput;
  feasibility: FeasibilityResult;
  isRunning: boolean;
  onApply: (nextInput: EventInput) => Promise<unknown>;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

/** Displays exact minimum budget and maximum guest recovery controls for unviable inputs. */
export function InfeasibleCard({
  input,
  feasibility,
  isRunning,
  onApply,
}: InfeasibleCardProps): ReactElement {
  const maxGuests = feasibility.maxGuestsAtBudget;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="rounded-xl border border-[#FECDD3] bg-white p-6">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-semibold text-[#0F172A]">{input.eventType}</h1>
          <span className="rounded-full bg-[#FFF1F2] px-2.5 py-0.5 text-xs font-semibold text-[#BE123C]">
            Not Feasible
          </span>
        </div>
        <p className="mt-1 text-xs text-[#475569] tabular-nums">
          {input.eventDate} · {input.guestCount} guests · {formatINR(input.budget)}
        </p>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-md border border-[#E2E8F0] p-3">
            <dt className="text-xs text-[#475569]">Entered Budget</dt>
            <dd className="mt-1 text-base font-semibold text-[#0F172A] tabular-nums">
              {formatINR(input.budget)}
            </dd>
          </div>
          <div className="rounded-md border border-[#E2E8F0] p-3">
            <dt className="text-xs text-[#475569]">Food Floor</dt>
            <dd className="mt-1 text-base font-semibold text-[#0F172A] tabular-nums">
              {formatINR(feasibility.foodTotal)}
            </dd>
          </div>
          <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3">
            <dt className="text-xs font-medium text-[#1D4ED8]">Min Budget</dt>
            <dd className="mt-1 text-base font-semibold text-[#0F172A] tabular-nums">
              {formatINR(feasibility.minRequiredBudget)}
            </dd>
          </div>
          <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3">
            <dt className="text-xs font-medium text-[#1D4ED8]">Max Guests</dt>
            <dd className="mt-1 text-base font-semibold text-[#0F172A] tabular-nums">
              {maxGuests ?? "Unlimited"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void onApply({ ...input, budget: feasibility.minRequiredBudget })}
            className={`rounded-md bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50 ${FOCUS_RING}`}
          >
            Use {formatINR(feasibility.minRequiredBudget)}
          </button>
          {maxGuests !== null && maxGuests >= 1 && (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void onApply({ ...input, guestCount: maxGuests })}
              className={`rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50 ${FOCUS_RING}`}
            >
              Use {maxGuests} guests
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

