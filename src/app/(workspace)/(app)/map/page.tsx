import type { Metadata } from "next";
import { YearMap } from "@/components/map/year-map";

export const metadata: Metadata = { title: "The Year Map" };
export default function Page() {
  return <YearMap />;
}
