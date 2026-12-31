"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <main className="grid min-h-dvh place-items-center p-6"><div className="panel max-w-lg p-8"><h1 className="display text-5xl">Something broke on this page</h1><p className="my-5">Your saved plan isn&apos;t affected. Try again, and reload the page if it keeps happening.</p><Button onClick={reset}>Try again</Button></div></main>;
}
