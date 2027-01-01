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
  const here = NAV.findIndex((n) => isOn(n.href)), tab = here < 4 ? here : more ? -1 : 4;

  useEffect(() => { if (!ready) router.replace("/onboarding"); }, [ready, router]);
  if (!ready) return <LoadingScreen />;

  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] print:block!">
      <a href="#main" className="sr-only z-50 bg-accent p-3 font-semibold focus:not-sr-only focus:fixed">Skip to content</a>
      <aside className="on-ink sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-coal text-paper lg:flex print:hidden!">
        <Logo href="/overview" className="p-5 pb-8 short:py-4" />
        <nav aria-label="Main">
          <ul className="relative">
            {here >= 0 && <li aria-hidden className="marker absolute inset-x-0 top-0 h-12 bg-accent short:h-11 [clip-path:polygon(0_0,calc(100%-1.25rem)_0,100%_50%,calc(100%-1.25rem)_100%,0_100%)]" style={{ transform: `translateY(${here * 100}%)` }} />}
            {NAV.map((n, i) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={isOn(n.href) ? "page" : undefined}
                  className={cx("group relative flex h-12 items-center gap-3 px-5 short:h-11 text-lg font-medium whitespace-nowrap -outline-offset-4", isOn(n.href) ? "text-coal" : "hover:bg-(--lift)")}>
                  <span className="data w-4 opacity-80" aria-hidden>{i + 1}</span><span className={cx("transition-transform duration-100", !isOn(n.href) && "group-hover:translate-x-1.5")}>{n.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto p-5 short:py-2">
          <p className="truncate font-semibold">{ws.profile.display_name}</p>
          <p className="data mt-0.5 text-(--dim)" role="status">{SYNC[sync]}</p>
          <button onClick={signOut} className="mt-3 flex min-h-10 items-center gap-2 font-medium short:mt-1 hover:text-accent"><LogOut className="size-4" />Log out</button>
        </div>
      </aside>
      <header className="flex h-13 items-center border-b-2 border-ink bg-coal px-4 text-paper lg:hidden print:hidden"><Logo small href="/overview" /></header>
      <main id="main" tabIndex={-1} className={cx("min-w-0 outline-none", path === "/map" ? "" : "px-4 pb-24 sm:px-6 lg:pb-6 one:flex one:h-dvh one:flex-col one:overflow-y-auto print:p-0!")}>{children}</main>

      <nav aria-label="Main" className="on-ink fixed inset-x-0 bottom-0 z-40 bg-coal pb-[env(safe-area-inset-bottom)] text-paper lg:hidden print:hidden">
        {more && (
          <ul className="border-b border-muted">
            {NAV.slice(4).map((n) => (
              <li key={n.href}>
                <Link href={n.href} onClick={() => setMore(false)} aria-current={isOn(n.href) ? "page" : undefined} className={cx("flex min-h-13 items-center gap-3 px-5 font-medium", isOn(n.href) && "bg-accent text-ink")}>
                  <n.icon className="size-5" />{n.label}
                </Link>
              </li>
            ))}
            <li><button onClick={signOut} className="flex min-h-13 w-full items-center gap-3 px-5 font-medium"><LogOut className="size-5" />Log out</button></li>
          </ul>
        )}
        <ul className="relative grid grid-cols-5">
          {tab >= 0 && <li aria-hidden className="marker absolute inset-y-0 left-0 w-1/5 bg-accent" style={{ transform: `translateX(${tab * 100}%)` }} />}
          {NAV.slice(0, 4).map((n) => (
            <li key={n.href}>
              <Link href={n.href} onClick={() => setMore(false)} aria-current={isOn(n.href) ? "page" : undefined} className={cx("relative grid min-h-15 place-content-center justify-items-center gap-0.5 text-xs font-medium -outline-offset-4", isOn(n.href) && "text-coal")}>
                <n.icon className="size-5" />{n.short ?? n.label}
              </Link>
            </li>
          ))}
          <li>
            <button aria-expanded={more} onClick={() => setMore(!more)} className={cx("relative grid min-h-15 w-full place-content-center justify-items-center gap-0.5 text-xs font-medium -outline-offset-4", tab === 4 && "text-coal")}>
              <Ellipsis className="size-5" />More
            </button>
          </li>
        </ul>
      </nav>
      <Reminders />
    </div>
  );
}
