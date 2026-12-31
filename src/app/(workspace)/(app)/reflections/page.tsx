import type { Metadata } from "next";
import { Suspense } from "react";
import { Reflections } from "@/components/reflections";

export const metadata: Metadata = { title: "Reflections" };
export default function Page() {
  return <Suspense><Reflections /></Suspense>;
}
