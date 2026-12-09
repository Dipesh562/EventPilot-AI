"use client";

import type { ReactElement } from "react";

interface CoordinatorFilterBarProps {
  coordinators: ReadonlyArray<string>;
  selected: string;
  onSelect: (value: string) => void;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

/** Accessible pill filter bar scoping schedule or checklist items to one coordinator role. */
export function CoordinatorFilterBar({
  coordinators,
  selected,
  onSelect,
}: CoordinatorFilterBarProps): ReactElement | null {
  if (coordinators.length <= 1) return null;

  return (
    <div
      role="group"
      aria-label="Filter by coordinator"
      className="flex flex-wrap gap-1.5 print:hidden"
    >
      <button
        type="button"
        aria-pressed={selected === "all"}
        onClick={() => onSelect("all")}
        className={`rounded-md px-2.5 py-1 text-xs font-medium ${FOCUS_RING} ${
          selected === "all"
            ? "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
            : "border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]"
        }`}
      >
        All
      </button>
      {coordinators.map((coord) => {
        const isSelected = selected === coord;
        return (
          <button
            key={coord}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(coord)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${FOCUS_RING} ${
              isSelected
                ? "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                : "border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]"
            }`}
          >
            {coord}
          </button>
        );
      })}
    </div>
  );
}

