import { badge } from "@/lib/personal-awards";

/** Award stamps: certification marks drawn from the site's own geometry. */
const ART: Record<string, { shape: string; mark: string; tone: string }> = {
  first_blueprint: { shape: "M10 10H110V110H10Z", mark: "M30 84V36H60V60H90V84ZM60 36H90M30 60H60V84", tone: "var(--main)" },
  first_step: { shape: "M60 4L116 60L60 116L4 60Z", mark: "M36 78H52V64H68V50H84V36", tone: "var(--accent)" },
  consistency_builder: { shape: "M34 6H86L114 34V86L86 114H34L6 86V34Z", mark: "M32 40H88M32 54H88M32 68H88M32 82H88M46 40V54M74 40V54M60 54V68M46 68V82M74 68V82", tone: "var(--coal)" },
  momentum: { shape: "M4 22H84L116 60L84 98H4L30 60Z", mark: "M42 78L58 60L42 42M60 78L76 60L60 42", tone: "var(--main)" },
  project_finisher: { shape: "M60 4L76 20H100V44L116 60L100 76V100H76L60 116L44 100H20V76L4 60L20 44V20H44Z", mark: "M38 60L54 76L84 44", tone: "var(--accent)" },
  year_in_motion: { shape: "M60 5A55 55 0 1 1 59.9 5Z", mark: "M60 28V60L82 72M60 14V20M60 100V106M14 60H20M100 60H106", tone: "var(--coal)" },
};
const BOX = "M10 10H110V110H10Z", DIAMOND = "M60 4L116 60L60 116L4 60Z", OCTAGON = "M34 6H86L114 34V86L86 114H34L6 86V34Z", ARROW = "M4 22H84L116 60L84 98H4L30 60Z",
  BURST = "M60 4L76 20H100V44L116 60L100 76V100H76L60 116L44 100H20V76L4 60L20 44V20H44Z", ROUND = "M60 5A55 55 0 1 1 59.9 5Z";
/** Awards from a person's own plan. The number, when there is one, replaces the mark. */
const FAMILY: Record<string, { shape: string; mark: string; tone: string }> = {
  goal: { shape: BOX, mark: "M34 62L53 81L87 43", tone: "var(--main)" },
  habit_row: { shape: ARROW, mark: "", tone: "var(--accent)" },
  habit_weeks: { shape: ARROW, mark: "", tone: "var(--accent)" },
  habit_total: { shape: OCTAGON, mark: "", tone: "var(--coal)" },
  habit_best: { shape: BURST, mark: "M38 64L60 42L82 64M38 84L60 62L82 84", tone: "var(--accent)" },
  habit_back: { shape: ROUND, mark: "M84 78V48H40M54 34L40 48L54 62", tone: "var(--main)" },
  plan_goals: { shape: BOX, mark: "", tone: "var(--accent)" },
  plan_projects: { shape: BURST, mark: "", tone: "var(--accent)" },
  plan_milestones: { shape: DIAMOND, mark: "", tone: "var(--main)" },
  plan_tasks: { shape: BOX, mark: "", tone: "var(--coal)" },
  plan_ontime: { shape: ROUND, mark: "", tone: "var(--main)" },
  numbers_hours: { shape: ROUND, mark: "", tone: "var(--coal)" },
  numbers_days: { shape: OCTAGON, mark: "", tone: "var(--main)" },
  numbers_week: { shape: BURST, mark: "M38 82V62M60 82V50M82 82V36", tone: "var(--main)" },
  numbers_balance: { shape: DIAMOND, mark: "M60 34V82M38 48H82M44 82H76", tone: "var(--accent)" },
};
export function Stamp({ id, unlocked, className }: { id: string; unlocked: boolean; className?: string }) {
  const { family, label } = badge(id);
  const a = ART[id] ?? FAMILY[family] ?? ART.first_step;
  const on = a.tone === "var(--accent)" ? "var(--coal)" : "var(--chalk)";
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden focusable="false">
      <path d={a.shape} fill={unlocked ? a.tone : "none"} stroke={unlocked ? on : "var(--ink)"} strokeWidth="3" strokeDasharray={unlocked ? undefined : "6 5"} />
      {unlocked && <path d={a.shape} fill="none" stroke={on} strokeWidth="1.5" transform="translate(7.2 7.2) scale(.88)" />}
      {label && !ART[id] ? <text x={a.shape === ARROW ? 62 : 60} y="62" textAnchor="middle" dominantBaseline="central" className="display" fontSize={label.length > 2 ? 38 : 50} fill={unlocked ? on : "var(--muted)"}>{label}</text>
      : <path d={a.mark} fill="none" stroke={unlocked ? on : "var(--muted)"} strokeWidth={unlocked ? 6 : 3} strokeLinecap="square" />}
    </svg>
  );
}
