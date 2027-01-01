import { addDays as add, format, parseISO } from "date-fns";
import { expect, it } from "vitest";
import { addDays, weekday } from "@/lib/dates";

it("day arithmetic agrees with date-fns for every day of 2026 to 2028, across clock changes and a leap year", () => {
  let d = "2026-01-01";
  for (let i = 0; i < 1096; i++) {
    for (const n of [1, -1, 6, 31, -400]) expect(addDays(d, n)).toBe(format(add(parseISO(d), n), "yyyy-MM-dd"));
    expect(weekday(d)).toBe(parseISO(d).getDay());
    d = addDays(d, 1);
  }
  expect(d).toBe("2029-01-01");
});
