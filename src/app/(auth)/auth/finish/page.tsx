import type { Metadata } from "next";
import { FinishLink } from "@/components/auth-form";

export const metadata: Metadata = { title: "Opening your link", robots: { index: false }, referrer: "no-referrer" };
export default function Page() {
  return <FinishLink />;
}
