import { z } from "./zod";

const date = z.union([z.iso.date(), z.literal("").transform(() => null)], "Enter a valid date");
const positive = z.union(
  [z.literal("").transform(() => null), z.coerce.number("Enter a number").positive("Enter a number above zero").max(1e9, "That number is too large")],
  "Enter a number above zero",
);
const text = (max = 5000) => z.string().trim().max(max, `Keep this under ${max} characters`).default("");
const title = (what: string, max = 160) => z.string().trim().min(1, `Give the ${what} a name`).max(max, `Keep this under ${max} characters`);
const color = z.union([z.literal("").transform(() => null), z.string().regex(/^#[0-9a-f]{6}$/i)]);
const priority = z.enum(["low", "medium", "high"]);
const parent = z.string().default("year");

export const categorySchema = z.object({ name: title("category", 80), description: text(), color: z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour") });

export const goalSchema = z
  .object({
    title: title("goal"), description: text(), motivation: text(), parent, start_date: date, target_date: date, priority,
    status: z.enum(["not_started", "in_progress", "on_hold", "completed", "archived"]).default("not_started"),
    progress_type: z.enum(["numeric", "percentage", "milestones", "checklist", "time", "habits"]),
    target_value: positive.optional().transform((v) => v ?? null), unit: text(40), color,
  })
  .refine((v) => !v.start_date || !v.target_date || v.target_date >= v.start_date, { path: ["target_date"], message: "The target date must be on or after the start date" })
  .refine((v) => !["numeric", "time"].includes(v.progress_type) || v.target_value, { path: ["target_value"], message: "Set a target so progress can be measured" });

export const milestoneSchema = z.object({
  title: title("milestone"), description: text(), parent, kind: z.enum(["milestone", "project"]), target_date: date, priority, color,
});
export const taskSchema = z.object({ title: title("task"), description: text(), parent, due_date: date, priority, color });

export const habitSchema = z
  .object({
    name: title("habit"), description: text(), parent, frequency: z.enum(["daily", "weekdays", "weekly_target", "interval"]),
    "weekdays[]": z.array(z.coerce.number().int().min(0).max(6)).default([]),
    times_per_week: z.coerce.number("Enter a number from 1 to 7").int().min(1, "Enter a number from 1 to 7").max(7, "Enter a number from 1 to 7").nullish().transform((v) => v ?? null),
    interval_days: z.coerce.number("Enter a number from 2 to 90").int().min(2, "Enter a number from 2 to 90").max(90, "Enter a number from 2 to 90").nullish().transform((v) => v ?? null),
    start_date: z.iso.date("Choose a start date"), end_date: date, tracking_method: z.enum(["check", "number", "duration"]),
    target_value: positive.optional().transform((v) => v ?? null), unit: text(40),
    reminder_time: z.union([z.literal("").transform(() => null), z.string().regex(/^\d\d:\d\d$/)]), color,
  })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, { path: ["end_date"], message: "The end date must be on or after the start date" })
  .refine((v) => v.frequency !== "weekdays" || v["weekdays[]"].length > 0, { path: ["weekdays[]"], message: "Choose at least one day" });

const email = z.string().trim().pipe(z.email("Enter an email address like name@example.com"));
const password = z.string().min(8, "Use at least 8 characters");
export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password") });
export const signupSchema = z.object({ display_name: z.string().trim().min(1, "Enter your name").max(80, "Keep this under 80 characters"), email, password });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The two passwords don't match" });
export const nameSchema = z.object({ display_name: z.string().trim().min(1, "Enter your name").max(80, "Keep this under 80 characters") });
/** `latest` is the user's own today. It isn't a database rule, because the database doesn't know their day. */
export const reflectionSchema = (latest: string) => z.object({
  prompt: z.string().max(200).default(""),
  goal_id: z.string().transform((v) => v || null),
  note_date: z.iso.date("Choose a date").refine((d) => d <= latest, "Choose today or an earlier date"),
  body: z.string().trim().min(1, "Write something first").max(5000, "Keep this under 5,000 characters"),
});
