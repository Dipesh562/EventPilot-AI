"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { formatPlanAsMarkdown } from "@/lib/export";
import { usePlan } from "@/lib/plan-context";

const NAV_ITEMS = [
  { href: "/plan", label: "Overview" },
  { href: "/plan/schedule", label: "Schedule" },
  { href: "/plan/budget", label: "Budget" },
  { href: "/plan/checklist", label: "Checklist" },
  { href: "/plan/review", label: "Review" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { result, resetPlan, hydrated } = usePlan();
  const [exportOpen, setExportOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const handleNewEvent = () => {
    resetPlan();
    router.push("/");
  };

  const copyText = async (text: string, label: string) => {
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
      <div className="min-h-screen bg-[#F8FAFC] p-6">
        <div className="mx-auto max-w-5xl rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading…
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-md bg-[#2563EB] text-xs font-bold text-white">
            EP
          </div>
          <h1 className="mt-3 text-base font-semibold text-[#0F172A]">No active plan</h1>
          <Link
            href="/"
            className="mt-4 inline-flex rounded-md bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
          >
            New Event
          </Link>
        </div>
      </div>
    );
  }

  const handleCopyMarkdown = () => void copyText(formatPlanAsMarkdown(result), "Copied");
  const handleCopyJson = () =>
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Nav */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white lg:hidden print:hidden">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link href="/plan" className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#2563EB] text-[10px] font-bold text-white">
              EP
            </span>
            <span className="text-sm font-semibold text-[#0F172A]">EventPilot</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F172A]"
            >
              {copied ?? "Export"}
            </button>
            <button
              type="button"
              onClick={handleNewEvent}
              className="rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-medium text-white"
            >
              New Event
            </button>
          </div>
        </div>
        <nav aria-label="Plan navigation" className="flex overflow-x-auto border-t border-[#F1F5F9] px-3 py-1 gap-1">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
                  active ? "bg-[#EFF6FF] text-[#2563EB]" : "text-[#64748B]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto flex max-w-6xl">
        {/* Slim Desktop Sidebar */}
        <aside
          aria-label="Plan navigation"
          className="hidden w-52 shrink-0 border-r border-[#E2E8F0] bg-white lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:p-4 print:hidden"
        >
          <div className="space-y-6">
            <Link href="/plan" className="flex items-center gap-2 px-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#2563EB] text-[10px] font-bold text-white">
                EP
              </span>
              <span className="text-sm font-semibold tracking-tight text-[#0F172A]">
                EventPilot AI
              </span>
            </Link>

            <nav className="space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`block rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#EFF6FF] text-[#2563EB]"
                        : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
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
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                {copied ?? "Export ▾"}
              </button>
              {exportOpen && (
                <div className="absolute bottom-9 left-0 right-0 z-20 rounded-md border border-[#E2E8F0] bg-white p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="block w-full rounded px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    Copy Markdown
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="block w-full rounded px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    Copy JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      window.print();
                    }}
                    className="block w-full rounded px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    Print
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleNewEvent}
              className="w-full rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E293B]"
            >
              New Event
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
