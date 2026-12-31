import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return <main className="blueprint grid min-h-dvh place-items-center p-6"><div className="panel max-w-lg p-8"><h1 className="display text-5xl">This page isn&apos;t on the plan</h1><p className="my-5">The address may be mistyped, or the page has moved.</p><ButtonLink href="/overview">Go to overview</ButtonLink></div></main>;
}
