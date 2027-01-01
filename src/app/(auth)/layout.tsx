import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Checker } from "@/components/report/poster";
import { Skyline } from "@/components/skyline";
import { YearWall } from "@/components/year-wall";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="relative flex flex-col p-6 pb-28 sm:p-10">
        <Logo large className="self-start" />
        <div className="my-auto w-full max-w-md py-12"><Suspense>{children}</Suspense></div>
        <Checker className="absolute inset-x-0 bottom-0 h-8 border-t-4 border-ink lg:hidden [--cell:16px]" />
      </main>
      <aside className="relative hidden overflow-hidden border-l-8 border-ink bg-main lg:block" aria-hidden>
        <YearWall tone="red" animate stacked className="absolute top-[8%] left-1/2 h-[46%] w-[82%] -translate-x-1/2" />
        <Skyline className="absolute inset-x-0 bottom-0 h-[42%] w-full" />
      </aside>
    </div>
  );
}
