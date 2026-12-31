"use client";

import { useEffect } from "react";
import { timeIn } from "@/lib/dates";
import { habitData, isScheduled } from "@/lib/habits";
import { useWorkspace } from "./workspace-provider";

/** Shows each habit's reminder once, at its time, while the app is open. */
export function Reminders() {
  const { ws, today, notify } = useWorkspace();
  useEffect(() => {
    const check = () => {
      const time = timeIn(ws.profile.timezone);
      for (const h of ws.habits) {
        if (h.status !== "active" || h.reminder_time !== time) continue;
        const d = habitData(ws, h);
        const key = `reminded:${h.id}:${today}`;
        if (!isScheduled(d, today) || d.logs.get(today)?.completed || sessionStorage.getItem(key)) continue;
        sessionStorage.setItem(key, "1");
        notify(`Time for ${h.name}`);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          // Some mobile browsers expose the API but refuse to construct one.
          try { new Notification(h.name, { body: "Planned for today", tag: key }); } catch { /* in-app message already shown */ }
        }
      }
    };
    check();
    const t = setInterval(check, 20_000);
    return () => clearInterval(t);
  }, [ws, today, notify]);
  return null;
}
