"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, CalendarCheck, ChartNoAxesColumn, Ellipsis, LayoutDashboard, LogOut, Network, NotebookPen, Settings, Stamp, Target } from "lucide-react";
import { Logo } from "../logo";
import { cx } from "../ui";
import { LoadingScreen, useWorkspace } from "./workspace-provider";
import { Reminders } from "./reminders";

const NAV = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/map", label: "The Year Map", short: "Map", icon: Network },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/tracker", label: "Daily Tracker", short: "Tracker", icon: CalendarCheck },
  { href: "/analytics", label: "Analytics", icon: ChartNoAxesColumn },
  { href: "/reflections", label: "Reflections", icon: NotebookPen },
  { href: "/reports", label: "Reports", icon: BookOpen },
  { href: "/achievements", label: "Achievements", icon: Stamp },
  { href: "/settings", label: "Settings", icon: Settings },
];
const SYNC = { saved: "All changes saved", saving: "Saving", error: "Changes not saved" };

export function Shell({ children }: { children: ReactNode }) {
  const { ws, sync, signOut } = useWorkspace();
  const path = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  const isOn = (href: string) => path === href || path.startsWith(`${href}/`);
  const ready = ws.profile.onboarded_at;

  useEffect(() => { if (!ready) router.replace("/onboarding"); }, [ready, router]);
  if (!ready) return <LoadingScreen />;

  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] print:block!">
      <a href="#main" className="sr-only z-50 bg-yellow p-3 font-semibold focus:not-sr-only focus:fixed">Skip to content</a>
      <aside className="on-ink sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-ink text-paper lg:flex print:hidden!">
        <Logo href="/overview" className="p-5 pb-8" />
        <nav aria-label="Main">
          <ul>
            {NAV.map((n, i) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={isOn(n.href) ? "page" : undefined}
                  className={cx("flex min-h-12 items-center gap-3 px-5 text-lg font-medium -outline-offset-4 transition-colors",
                    isOn(n.href) ? "bg-yellow text-ink [clip-path:polygon(0_0,calc(100%-1.25rem)_0,100%_50%,calc(100%-1.25rem)_100%,0_100%)]" : "hover:bg-[#2c2b29]")}>
                  <span className="data w-4 opacity-80" aria-hidden>{i + 1}</span>{n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto p-5">
          <p className="truncate font-semibold">{ws.profile.display_name}</p>
          <p className="data mt-0.5 text-[#c9bda5]" role="status">{SYNC[sync]}</p>
          <button onClick={signOut} className="mt-3 flex min-h-10 items-center gap-2 font-medium hover:text-yellow"><LogOut className="size-4" />Log out</button>
        </div>
      </aside>
      <header className="border-b-2 border-ink bg-ink px-4 py-2.5 text-paper lg:hidden print:hidden"><Logo href="/overview" /></header>
      <main id="main" tabIndex={-1} className={cx("min-w-0 outline-none", path === "/map" ? "" : "px-4 pt-7 pb-24 sm:px-8 lg:px-10 lg:pb-16 print:p-0!")}>{children}</main>

      <nav aria-label="Main" className="on-ink fixed inset-x-0 bottom-0 z-40 bg-ink pb-[env(safe-area-inset-bottom)] text-paper lg:hidden print:hidden">
        {more && (
          <ul className="border-b border-muted">
            {NAV.slice(4).map((n) => (
              <li key={n.href}>
                <Link href={n.href} onClick={() => setMore(false)} aria-current={isOn(n.href) ? "page" : undefined} className={cx("flex min-h-13 items-center gap-3 px-5 font-medium", isOn(n.href) && "bg-yellow text-ink")}>
                  <n.icon className="size-5" />{n.label}
                </Link>
              </li>
            ))}
            <li><button onClick={signOut} className="flex min-h-13 w-full items-center gap-3 px-5 font-medium"><LogOut className="size-5" />Log out</button></li>
          </ul>
        )}
        <ul className="grid grid-cols-5">
          {NAV.slice(0, 4).map((n) => (
            <li key={n.href}>
              <Link href={n.href} onClick={() => setMore(false)} aria-current={isOn(n.href) ? "page" : undefined} className={cx("grid min-h-15 place-content-center justify-items-center gap-0.5 text-xs font-medium -outline-offset-4", isOn(n.href) && "bg-yellow text-ink")}>
                <n.icon className="size-5" />{n.short ?? n.label}
              </Link>
            </li>
          ))}
          <li>
            <button aria-expanded={more} onClick={() => setMore(!more)} className={cx("grid min-h-15 w-full place-content-center justify-items-center gap-0.5 text-xs font-medium -outline-offset-4", !more && NAV.slice(4).some((n) => isOn(n.href)) && "bg-yellow text-ink")}>
              <Ellipsis className="size-5" />More
            </button>
          </li>
        </ul>
      </nav>
      <Reminders />
    </div>
  );
}
