import type { Metadata, Viewport } from "next";
import { Anton, IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-anton" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk" });
const plex = IBM_Plex_Mono({ weight: ["400", "500", "600"], subsets: ["latin"], variable: "--font-plex" });

export const metadata: Metadata = {
  title: { default: "2027: The Year Under Construction", template: "%s | 2027: The Year Under Construction" },
  description: "Plan. Build. Track. Achieve. Turn your ambitions into a plan, build consistency and track your progress through 2027.",
};
export const viewport: Viewport = { themeColor: "#F2EBDD" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // the security policy needs a new code in every page, so none can be built in advance
  return (
    <html lang="en" className={`${anton.variable} ${grotesk.variable} ${plex.variable}`}>
      <body>{children}</body>
    </html>
  );
}
