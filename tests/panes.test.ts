import { describe, expect, it } from "vitest";
import { tabForKey, tabForSwipe } from "@/lib/panes";

const ids = ["today", "year", "goals"];
describe("tabs", () => {
  it("follow the arrow keys and go round at the ends", () => {
    expect(tabForKey(ids, "today", "ArrowRight")).toBe("year");
    expect(tabForKey(ids, "goals", "ArrowRight")).toBe("today");
    expect(tabForKey(ids, "today", "ArrowLeft")).toBe("goals");
    expect(tabForKey(ids, "year", "Home")).toBe("today");
    expect(tabForKey(ids, "year", "End")).toBe("goals");
    expect(tabForKey(ids, "year", "Enter")).toBeNull();
  });
  const swipe = (at: string, dx: number, dy = 0, startX = 180) => tabForSwipe(ids, at, { dx, dy, startX, width: 375 });
  it("follow a finger, and stop at the ends", () => {
    expect(swipe("today", -90)).toBe("year");
    expect(swipe("year", 90)).toBe("today");
    expect(swipe("goals", -90)).toBeNull();
    expect(swipe("today", 90)).toBeNull();
  });
  it("leave scrolling, small slips and the phone's back gesture alone", () => {
    expect(swipe("year", -90, 60)).toBeNull();
    expect(swipe("year", -40)).toBeNull();
    expect(swipe("year", 120, 0, 10)).toBeNull();
    expect(swipe("year", -120, 0, 370)).toBeNull();
  });
});
