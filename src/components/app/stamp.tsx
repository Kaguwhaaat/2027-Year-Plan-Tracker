/** Award stamps: certification marks drawn from the site's own geometry. */
const ART: Record<string, { shape: string; mark: string; tone: string }> = {
  first_blueprint: { shape: "M10 10H110V110H10Z", mark: "M30 84V36H60V60H90V84ZM60 36H90M30 60H60V84", tone: "var(--main)" },
  first_step: { shape: "M60 4L116 60L60 116L4 60Z", mark: "M36 78H52V64H68V50H84V36", tone: "var(--accent)" },
  consistency_builder: { shape: "M34 6H86L114 34V86L86 114H34L6 86V34Z", mark: "M32 40H88M32 54H88M32 68H88M32 82H88M46 40V54M74 40V54M60 54V68M46 68V82M74 68V82", tone: "var(--coal)" },
  momentum: { shape: "M4 22H84L116 60L84 98H4L30 60Z", mark: "M42 78L58 60L42 42M60 78L76 60L60 42", tone: "var(--main)" },
  project_finisher: { shape: "M60 4L76 20H100V44L116 60L100 76V100H76L60 116L44 100H20V76L4 60L20 44V20H44Z", mark: "M38 60L54 76L84 44", tone: "var(--accent)" },
  year_in_motion: { shape: "M60 5A55 55 0 1 1 59.9 5Z", mark: "M60 28V60L82 72M60 14V20M60 100V106M14 60H20M100 60H106", tone: "var(--coal)" },
};
export function Stamp({ id, unlocked, className }: { id: string; unlocked: boolean; className?: string }) {
  const a = ART[id] ?? ART.first_step;
  const on = a.tone === "var(--accent)" ? "var(--coal)" : "var(--chalk)";
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden focusable="false">
      <path d={a.shape} fill={unlocked ? a.tone : "none"} stroke={unlocked ? on : "var(--ink)"} strokeWidth="3" strokeDasharray={unlocked ? undefined : "6 5"} />
      {unlocked && <path d={a.shape} fill="none" stroke={on} strokeWidth="1.5" transform="translate(7.2 7.2) scale(.88)" />}
      <path d={a.mark} fill="none" stroke={unlocked ? on : "var(--muted)"} strokeWidth={unlocked ? 6 : 3} strokeLinecap="square" />
    </svg>
  );
}
