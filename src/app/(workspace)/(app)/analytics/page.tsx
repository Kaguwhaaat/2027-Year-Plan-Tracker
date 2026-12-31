import type { Metadata } from "next";
import { Suspense } from "react";
import { Analytics } from "@/components/analytics";

export const metadata: Metadata = { title: "The Numbers" };
export default function Page() {
  return <Suspense><Analytics /></Suspense>;
}
