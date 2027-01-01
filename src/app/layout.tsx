import type { Metadata, Viewport } from "next";
import { Anton, IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { barColors, ownCss, THEME_COOKIE, themeFromCookie } from "@/lib/theme";
import "./globals.css";

const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-anton" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk" });
const plex = IBM_Plex_Mono({ weight: ["400", "500", "600"], subsets: ["latin"], variable: "--font-plex" });

export const metadata: Metadata = {
  title: { default: "2027: The Year Under Construction", template: "%s | 2027: The Year Under Construction" },
  description: "Plan. Build. Track. Achieve. Turn your ambitions into a plan, build consistency and track your progress through 2027.",
};
const theme = async () => themeFromCookie((await cookies()).get(THEME_COOKIE)?.value);
export const generateViewport = async (): Promise<Viewport> => ({ themeColor: barColors(await theme()) });

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // the security policy needs a new code in every page, so none can be built in advance
  const { mode, scheme, own } = await theme();
  return (
    <html lang="en" data-mode={mode} data-scheme={scheme} className={`${anton.variable} ${grotesk.variable} ${plex.variable}`}>
      {/* Made only from checked colours. The theme picker rewrites it as someone mixes their own. */}
      <head><style id="own-colours" dangerouslySetInnerHTML={{ __html: ownCss(own) }} /></head>
      <body>{children}</body>
    </html>
  );
}
