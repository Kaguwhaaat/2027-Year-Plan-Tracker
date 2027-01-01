export type ISODate = string; // yyyy-MM-dd, always in the user's configured timezone

export const PLAN_YEAR = 2027;

export type GoalStatus = "not_started" | "in_progress" | "on_hold" | "completed" | "archived";
export type Priority = "low" | "medium" | "high";
export type ProgressType = "numeric" | "percentage" | "milestones" | "checklist" | "time" | "habits";
export type LogKind = "numeric" | "percentage" | "time";
export type HabitStatus = "active" | "paused" | "archived";
export type TrackingMethod = "check" | "number" | "duration";
export type Frequency = "daily" | "weekdays" | "weekly_target" | "interval";

/** Where a record sits on the Year Map. Layout never affects hierarchy. */
export interface MapFields {
  map_x: number | null;
  map_y: number | null;
  map_collapsed: boolean;
  /** Top-level records: is there a line to the central 2027 node? */
  map_linked: boolean;
}

export interface Profile {
  id: string;
  display_name: string;
  timezone: string;
  week_starts_on: number;
  priorities: string[];
  default_progress_type: ProgressType;
  onboarded_at: string | null;
  map_settings: MapSettings;
  /** Missing until the theme update has been run on the database, and in browser-only plans that never chose. */
  theme_mode?: string;
  theme_scheme?: string;
  /** Someone's own colours, null until they make some. Missing until the own-scheme update has been run. */
  theme_custom?: string | null;
}
interface Camera { x: number; z: number; yaw: number; pitch: number; zoom: number }
export interface MapSettings {
  viewport?: { x: number; y: number; zoom: number };
  year?: { x: number; y: number };
  yearCollapsed?: boolean;
  view?: "canvas" | "3d" | "list";
  /** Phones keep their own choice, so it never changes the view on a bigger screen. */
  phoneView?: "canvas" | "3d" | "list";
  showGrid?: boolean;
  /** Where the 3D view was last looking from, kept apart for phones too. */
  camera?: Camera;
  phoneCamera?: Camera;
}

export interface Category extends MapFields {
  id: string;
  name: string;
  description: string;
  color: string;
  created_at: string;
}
export interface Goal extends MapFields {
  id: string;
  category_id: string | null;
  parent_goal_id: string | null;
  title: string;
  description: string;
  motivation: string;
  color: string | null;
  start_date: ISODate | null;
  target_date: ISODate | null;
  priority: Priority;
  status: GoalStatus;
  progress_type: ProgressType;
  target_value: number | null;
  unit: string;
  completed_on: ISODate | null;
  created_at: string;
}
export interface Milestone extends MapFields {
  id: string;
  goal_id: string | null;
  kind: "milestone" | "project";
  title: string;
  description: string;
  color: string | null;
  priority: Priority;
  target_date: ISODate | null;
  completed_on: ISODate | null;
  created_at: string;
}
export interface Task extends MapFields {
  id: string;
  goal_id: string | null;
  milestone_id: string | null;
  title: string;
  description: string;
  color: string | null;
  priority: Priority;
  due_date: ISODate | null;
  completed_on: ISODate | null;
  created_at: string;
}
export interface Habit extends MapFields {
  id: string;
  goal_id: string | null;
  milestone_id: string | null;
  name: string;
  description: string;
  color: string | null;
  status: HabitStatus;
  tracking_method: TrackingMethod;
  target_value: number | null;
  unit: string;
  start_date: ISODate;
  end_date: ISODate | null;
  reminder_time: string | null;
  created_at: string;
}
/** Schedules are versioned: editing one adds a row, so past days keep the rules they were lived under. */
export interface HabitSchedule {
  id: string;
  habit_id: string;
  effective_from: ISODate;
  frequency: Frequency;
  weekdays: number[]; // 0 = Sunday
  times_per_week: number | null;
  interval_days: number | null;
}
export interface HabitPause {
  id: string;
  habit_id: string;
  start_date: ISODate;
  end_date: ISODate | null; // inclusive; null = still paused
}
export interface HabitLog {
  id: string;
  habit_id: string;
  log_date: ISODate;
  completed: boolean;
  value: number | null;
  note: string;
}
export interface ProgressLog {
  id: string;
  goal_id: string;
  kind: LogKind;
  log_date: ISODate;
  /** numeric: amount added. percentage: new reading, 0-100. time: minutes added. */
  amount: number;
  note: string;
  created_at: string;
}
/** A private reflection. It can belong to a goal or stand alone, and may answer a prompt. */
export interface Note {
  id: string;
  goal_id: string | null;
  note_date: ISODate;
  prompt: string;
  body: string;
  created_at: string;
}
export interface Activity {
  id: string;
  type: string;
  goal_id: string | null;
  title: string;
  event_date: ISODate;
  created_at: string;
}
export interface AchievementUnlock {
  id: string;
  key: string;
  unlocked_on: ISODate;
  evidence: string;
}
export type NodeType = "category" | "goal" | "milestone" | "task" | "habit";
export interface MapLink {
  id: string;
  source_type: NodeType;
  source_id: string;
  target_type: NodeType;
  target_id: string;
}
export interface Reflection {
  id: string;
  month: string; // yyyy-MM
  built: string;
  learned: string;
  next: string;
}

export interface Tables {
  categories: Category;
  goals: Goal;
  milestones: Milestone;
  tasks: Task;
  habits: Habit;
  habit_schedules: HabitSchedule;
  habit_pauses: HabitPause;
  habit_logs: HabitLog;
  progress_logs: ProgressLog;
  notes: Note;
  activity: Activity;
  achievement_unlocks: AchievementUnlock;
  map_links: MapLink;
  reflections: Reflection;
}
export type TableName = keyof Tables;
/** Parents first, so inserts in this order always satisfy foreign keys. */
export const TABLES: TableName[] = [
  "categories", "goals", "milestones", "tasks", "habits", "habit_schedules", "habit_pauses", "habit_logs",
  "progress_logs", "notes", "activity", "achievement_unlocks", "map_links", "reflections",
];
export type Workspace = { profile: Profile } & { [K in TableName]: Tables[K][] };
