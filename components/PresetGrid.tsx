"use client";

import type { ReactElement } from "react";
import { formatINR } from "@/lib/format";
import type { EventInput, EventPreset } from "@/lib/schema";

interface PresetGridProps {
  presets: ReadonlyArray<EventPreset>;
  today: string;
  activePresetId: string | null;
  disabled: boolean;
  onSelect: (input: EventInput, presetId: string) => void;
  onQuickRun: (input: EventInput, presetId: string) => void;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

/** Accessible 4-card scenario preset selector with one-click Fill and Run actions. */
export function PresetGrid({
  presets,
  today,
  activePresetId,
  disabled,
  onSelect,
  onQuickRun,
}: PresetGridProps): ReactElement {
  return (
    <div
      role="group"
      aria-label="Demo scenario presets"
      className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {presets.map((preset) => {
        const sample = preset.buildInput(today);
        const selected = activePresetId === preset.id;
        return (
          <div
            key={preset.id}
            className={`rounded-md border p-2.5 transition-colors ${
              selected
                ? "border-[#2563EB] bg-[#EFF6FF]"
                : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1]"
            }`}
          >
            <button
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => onSelect(sample, preset.id)}
              className={`w-full rounded text-left disabled:opacity-50 ${FOCUS_RING}`}
            >
              <div className="text-xs font-semibold text-[#0F172A]">{preset.label}</div>
              <div className="mt-0.5 text-[11px] text-[#475569] tabular-nums">
                {sample.guestCount} · {formatINR(sample.budget)}
              </div>
            </button>
            <button
              type="button"
              disabled={disabled}
              aria-label={`Run ${preset.label} preset`}
              onClick={() => onQuickRun(sample, preset.id)}
              className={`mt-1.5 rounded text-[11px] font-medium text-[#1D4ED8] hover:underline disabled:opacity-50 ${FOCUS_RING}`}
            >
              Run →
            </button>
          </div>
        );
      })}
    </div>
  );
}

