import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { PlanProvider } from "@/lib/plan-context";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EventPilot AI",
  description: "Three agents. One verified event plan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased selection:bg-[#2563EB]/15">
        <PlanProvider>{children}</PlanProvider>
      </body>
    </html>
  );
}
