import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { YearWall } from "@/components/year-wall";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col p-6 sm:p-10">
        <Logo />
        <div className="my-auto w-full max-w-md py-12"><Suspense>{children}</Suspense></div>
      </main>
      <aside className="relative hidden overflow-hidden border-l-4 border-ink bg-coal lg:block" aria-hidden>
        <div className="absolute inset-0 bg-main [clip-path:polygon(0_0,100%_0,100%_38%,0_88%)]" />
        <YearWall tone="red" className="absolute top-1/2 left-1/2 w-[82%] -translate-x-1/2 -translate-y-1/2 -rotate-6" />
      </aside>
    </div>
  );
}
