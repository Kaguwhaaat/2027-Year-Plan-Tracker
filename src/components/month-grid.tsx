"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { addDays, fmt, range, weekStart } from "@/lib/dates";
import type { ISODate } from "@/lib/types";
import { Button, IconButton } from "./ui";

export const shiftMonth = (m: ISODate, n: number): ISODate => {
  const total = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
};
export function MonthNav({ month, onChange, today }: { month: ISODate; onChange: (m: ISODate) => void; today: ISODate }) {
  return (
    <div className="flex items-center gap-1">
      <IconButton label="Previous month" onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft /></IconButton>
      <span className="min-w-32 text-center font-semibold" aria-live="polite">{fmt(month, "MMMM yyyy")}</span>
      <IconButton label="Next month" onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight /></IconButton>
      {month.slice(0, 7) !== today.slice(0, 7) && <Button size="sm" variant="outline" onClick={() => onChange(`${today.slice(0, 7)}-01`)}>This month</Button>}
    </div>
  );
}
export function MonthGrid({ month, weekStartsOn, children }: { month: ISODate; weekStartsOn: number; children: (d: ISODate, inMonth: boolean) => ReactNode }) {
  const first = weekStart(month, weekStartsOn);
  const end = addDays(weekStart(addDays(shiftMonth(month, 1), -1), weekStartsOn), 6);
  return (
    <div>
      <div className="grid grid-cols-7" aria-hidden>{range(first, addDays(first, 6)).map((d) => <span key={d} className="data pb-1.5 text-center">{fmt(d, "EEE")}</span>)}</div>
      <div className="grid grid-cols-7 border-t-2 border-l-2 border-ink">{range(first, end).map((d) => children(d, d.slice(0, 7) === month.slice(0, 7)))}</div>
    </div>
  );
}
