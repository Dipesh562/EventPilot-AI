"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactElement, type ReactNode } from "react";
import { formatPlanAsMarkdown } from "@/lib/export";
import { usePlan } from "@/lib/plan-context";

const NAV_ITEMS = [
  { href: "/plan", label: "Overview" },
  { href: "/plan/schedule", label: "Schedule" },
  { href: "/plan/budget", label: "Budget" },
  { href: "/plan/checklist", label: "Checklist" },
  { href: "/plan/review", label: "Review" },
];

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

/** Shared layout shell providing desktop/mobile navigation landmarks, export menu, and main landmark. */
export function AppShell({ children }: { children: ReactNode }): ReactElement {
  const pathname = usePathname();
  const router = useRouter();
  const { result, resetPlan, hydrated } = usePlan();
  const [exportOpen, setExportOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const handleNewEvent = (): void => {
    resetPlan();
    router.push("/");
  };

  const copyText = async (text: string, label: string): Promise<void> => {
    setExportOpen(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied("Blocked");
    }
  };

  if (!hydrated) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-[#F8FAFC] p-6 focus:outline-none">
        <div
          role="status"
          aria-live="polite"
          className="mx-auto max-w-5xl rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569]"
        >
          Loading saved workspace…
        </div>
      </main>
    );
  }

  if (!result) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6 focus:outline-none"
      >
        <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
          <div
            aria-hidden="true"
            className="mx-auto flex h-9 w-9 items-center justify-center rounded-md bg-[#2563EB] text-xs font-bold text-white"
          >
            EP
          </div>
          <h1 className="mt-3 text-base font-semibold text-[#0F172A]">No active plan</h1>
          <Link
            href="/"
            className={`mt-4 inline-flex rounded-md bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] ${FOCUS_RING}`}
          >
            New Event
          </Link>
        </div>
      </main>
    );
  }

  const handleCopyMarkdown = (): void => {
    void copyText(formatPlanAsMarkdown(result), "Copied");
  };

  const handleCopyJson = (): void => {
    void copyText(
      JSON.stringify(
        {
          input: result.input,
          status: result.status,
          passedCount: result.passedCount,
          totalCount: result.totalCount,
          plan: result.plan,
          draft: result.draft,
          checks: result.checks,
          issues: result.issues,
          changes: result.changes,
        },
        null,
        2,
      ),
      "JSON copied",
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `${copied} to clipboard.` : ""}
      </span>

      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white lg:hidden print:hidden">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link href="/plan" className={`flex items-center gap-2 rounded ${FOCUS_RING}`}>
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#2563EB] text-[10px] font-bold text-white"
            >
              EP
            </span>
            <span className="text-sm font-semibold text-[#0F172A]">EventPilot AI</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className={`rounded-md border border-[#CBD5E1] px-2.5 py-1 text-xs font-medium text-[#0F172A] ${FOCUS_RING}`}
            >
              {copied ?? "Export Markdown"}
            </button>
            <button
              type="button"
              onClick={handleNewEvent}
              className={`rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-medium text-white ${FOCUS_RING}`}
            >
              New Event
            </button>
          </div>
        </div>
        <nav
          aria-label="Mobile primary navigation"
          className="flex gap-1 overflow-x-auto border-t border-[#F1F5F9] px-3 py-1"
        >
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${FOCUS_RING} ${
                  active ? "bg-[#EFF6FF] text-[#1D4ED8]" : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto flex max-w-6xl">
        <aside className="hidden w-52 shrink-0 border-r border-[#E2E8F0] bg-white lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:p-4 print:hidden">
          <div className="space-y-6">
            <Link href="/plan" className={`flex items-center gap-2 rounded px-2 ${FOCUS_RING}`}>
              <span
                aria-hidden="true"
                className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#2563EB] text-[10px] font-bold text-white"
              >
                EP
              </span>
              <span className="text-sm font-semibold tracking-tight text-[#0F172A]">
                EventPilot AI
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`block rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${FOCUS_RING} ${
                      active
                        ? "bg-[#EFF6FF] text-[#1D4ED8]"
                        : "text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-1.5 border-t border-[#F1F5F9] pt-3">
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((p) => !p)}
                aria-expanded={exportOpen}
                aria-haspopup="menu"
                aria-controls="export-menu"
                className={`w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] ${FOCUS_RING}`}
              >
                {copied ?? "Export ▾"}
              </button>
              {exportOpen && (
                <div
                  id="export-menu"
                  role="menu"
                  className="absolute bottom-9 left-0 right-0 z-20 rounded-md border border-[#E2E8F0] bg-white p-1 shadow-sm"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleCopyMarkdown}
                    className={`block w-full rounded px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F8FAFC] ${FOCUS_RING}`}
                  >
                    Copy Markdown
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleCopyJson}
                    className={`block w-full rounded px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F8FAFC] ${FOCUS_RING}`}
                  >
                    Copy JSON
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      window.print();
                    }}
                    className={`block w-full rounded px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F8FAFC] ${FOCUS_RING}`}
                  >
                    Print
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleNewEvent}
              className={`w-full rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E293B] ${FOCUS_RING}`}
            >
              New Event
            </button>
          </div>
        </aside>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-4 focus:outline-none sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
