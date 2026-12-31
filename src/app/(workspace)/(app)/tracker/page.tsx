import type { Metadata } from "next";
import { Tracker } from "@/components/tracker";

export const metadata: Metadata = { title: "Daily Tracker" };
export default function Page() {
  return <Tracker />;
}
