import * as act from "./actions";
import { addDays, range } from "./dates";
import { habitData, isScheduled } from "./habits";
import { applyOps, emptyWorkspace, type Op } from "./ops";
import type { ISODate, Profile, Workspace } from "./types";

/** An example plan with ten weeks of history, for trying the app in browser-only mode. */
export function sampleWorkspace(profile: Profile, today: ISODate): Workspace {
  const d = (n: number) => addDays(today, n);
  let ws = emptyWorkspace({ ...profile, onboarded_at: new Date().toISOString(), priorities: ["Finish what I start", "Move every week", "Make more than I consume"] });
  const go = (ops: Op[]) => { ws = applyOps(ws, ops); };
  const id = () => act.uid();
  const [health, career, creative, money] = [id(), id(), id(), id()];
  go(act.createCategory({ id: health, name: "Health and wellbeing", color: "#D52B26" }));
  go(act.createCategory({ id: career, name: "Education and career", color: "#171717" }));
  go(act.createCategory({ id: creative, name: "Creative development", color: "#E9B83F" }));
  go(act.createCategory({ id: money, name: "Financial goals", color: "#8A6A12" }));

  const [half, run10, books, course, zine, fund] = [id(), id(), id(), id(), id(), id()];
  const start = d(-70);
  go(act.createGoal({ id: half, title: "Run a half marathon", category_id: health, motivation: "I want to feel strong again.", description: "Build up steadily and finish without walking.", start_date: start, target_date: "2027-09-19", priority: "high", status: "in_progress", progress_type: "milestones" }, start));
  go(act.createGoal({ id: run10, title: "Run three times a week", parent_goal_id: half, start_date: start, progress_type: "habits", status: "in_progress" }, start));
  go(act.createGoal({ id: books, title: "Read 12 books", category_id: career, start_date: start, target_date: "2027-12-15", status: "in_progress", progress_type: "numeric", target_value: 12, unit: "books" }, start));
  go(act.createGoal({ id: course, title: "Study typography for 60 hours", category_id: career, start_date: start, target_date: "2027-06-30", status: "in_progress", progress_type: "time", target_value: 60 }, start));
  go(act.createGoal({ id: zine, title: "Publish a photo zine", category_id: creative, motivation: "Give the photos a home outside my phone.", start_date: start, target_date: "2027-05-28", priority: "high", status: "in_progress", progress_type: "checklist" }, start));
  go(act.createGoal({ id: fund, title: "Build an emergency fund", category_id: money, target_date: "2027-11-30", status: "in_progress", progress_type: "percentage" }, start));

  const ms = (goal_id: string, title: string, target_date: ISODate, completed_on: ISODate | null = null, kind: "milestone" | "project" = "milestone") => {
    const m = id();
    go(act.createMilestone({ id: m, goal_id, title, target_date, completed_on, kind }));
    return m;
  };
  ms(half, "Run 5 km without stopping", d(-40), d(-38));
  ms(half, "Run 10 km", d(18));
  ms(half, "Enter the race", d(45));
  ms(half, "Run 16 km", d(120));
  const layout = ms(zine, "Design the layout", d(24), null, "project");
  ms(zine, "Send to print", d(80));
  const task = (title: string, p: Parameters<typeof act.createTask>[0]) => go(act.createTask({ ...p, title }));
  task("Choose 40 photos", { title: "", goal_id: zine, due_date: d(-12), completed_on: d(-13) });
  task("Write the introduction", { title: "", goal_id: zine, due_date: d(-2), completed_on: d(-3) });
  task("Sketch the page order", { title: "", milestone_id: layout, due_date: today, priority: "high" });
  task("Pick paper samples", { title: "", milestone_id: layout, due_date: d(3) });
  task("Compare three printers", { title: "", goal_id: zine, due_date: d(9) });
  task("Book a gait check", { title: "", goal_id: half, due_date: today });

  const habit = (name: string, goal_id: string, s: Partial<act.ScheduleInput>, p: object, rate: number, value?: number) => {
    const h = id();
    go(act.createHabit({ id: h, name, goal_id, start_date: start, ...p }, { frequency: "daily", weekdays: [], times_per_week: null, interval_days: null, ...s }, start));
    const data = habitData(ws, ws.habits.find((x) => x.id === h)!);
    range(start, d(-1)).forEach((day, i) => {
      if (!isScheduled(data, day) || (i * 7919 + name.length * 31) % 100 >= (i > 44 ? 100 : rate)) return;
      ws.habit_logs = [...ws.habit_logs, { id: id(), habit_id: h, log_date: day, completed: true, value: value ? value + ((i * 13) % 9) : null, note: "" }];
    });
  };
  habit("Morning run", run10, { frequency: "weekdays", weekdays: [1, 3, 6] }, { reminder_time: "06:45" }, 78);
  habit("Read before bed", books, {}, { tracking_method: "number", target_value: 10, unit: "pages" }, 70, 12);
  habit("Take one photo", zine, { frequency: "weekly_target", times_per_week: 3 }, {}, 45);

  const prog = (goal_id: string, kind: "numeric" | "percentage" | "time", rows: [number, number, string?][]) => rows.forEach(([ago, amount, note]) =>
    (ws.progress_logs = [...ws.progress_logs, { id: id(), goal_id, kind, amount, log_date: d(-ago), note: note ?? "", created_at: `${d(-ago)}T12:00:00.000Z` }]));
  prog(books, "numeric", [[61, 1, "The Creative Act"], [44, 1, "Grid Systems"], [30, 1], [16, 1], [4, 1, "Piranesi"]]);
  prog(course, "time", [[66, 90], [58, 120], [49, 60], [41, 150], [33, 90], [25, 120], [17, 60], [9, 180], [2, 90]]);
  prog(fund, "percentage", [[60, 10], [30, 22], [5, 35]]);
  const event = (ago: number, type: string, title: string, goal_id: string) => (ws.activity = [...ws.activity, { id: id(), type, title, goal_id, event_date: d(-ago), created_at: `${d(-ago)}T12:00:00.000Z` }]);
  event(38, "milestone_completed", "Completed milestone: Run 5 km without stopping", half);
  event(13, "task_completed", "Completed task: Choose 40 photos", zine);
  event(5, "progress", "Logged 35% on Build an emergency fund", fund);
  event(4, "progress", "Logged +1 books on Read 12 books", books);
  event(3, "task_completed", "Completed task: Write the introduction", zine);
  event(2, "progress", "Logged 1.5 h on Study typography for 60 hours", course);
  ws.notes = [{ id: id(), goal_id: zine, note_date: d(-6), prompt: "", body: "Square format feels right. Try uncoated paper.", created_at: `${d(-6)}T12:00:00.000Z` }];
  return ws;
}
