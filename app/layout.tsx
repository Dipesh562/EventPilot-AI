import type { Metadata } from "next";
import { Bricolage_Grotesque, Source_Sans_3 } from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-source-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EventPilot AI — Three-Agent Event Run Sheet",
  description:
    "Three agents share one event plan, challenge it with code checks and judgement review, repair it, and state honestly when it cannot work.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${sourceSans.variable}`}>
      <body className="min-h-screen bg-[#F7F8FA] text-[#16202E] antialiased selection:bg-[#2447D8]/15 selection:text-[#16202E]">
        {children}
      </body>
    </html>
  );
}

