import Link from "next/link";

const TWO = "h56v52h-36v12h36v20h-56v-52h36v-12h-36z";
/**
 * 2027, where the 7 is a tower crane lowering the last brick into the 0. Drawn in the surrounding text colour, with holes
 * through the mast, so it sits on any ground. Point at it and the brick drops into place.
 */
export function Crane({ className, brick = "var(--accent)" }: { className?: string; brick?: string }) {
  return (
    <svg viewBox="0 0 258 144" className={className} fill="currentColor" aria-hidden focusable="false">
      <path d={`M0 60${TWO}M128 60${TWO}M64 80h20v44h16v-44h20v64h-56z`} />
      <path d="M8 25.5 246 0v22h12v122h-24V44h-38V30.5H8ZM66 25.5h175V6.6ZM238 50v24l12-12zM254 64v24l-12-12zM238 78v24l12-12zM254 92v24l-12-12zM238 106v24l12-12z" fillRule="evenodd" />
      <path d="M90.5 29h3v22h-3z" className="crane-cable" />
      <path d="M64 50h56v20H64z" fill={brick} className="crane-brick" />
    </svg>
  );
}

/** The crane beside the name. `large` is for pages with room to spare. */
export function Logo({ href = "/", className, large, small }: { href?: string; className?: string; large?: boolean; small?: boolean }) {
  return (
    <Link href={href} className={`crane inline-flex items-end ${large ? "gap-3.5" : "gap-2.5"} ${className ?? ""}`}>
      <Crane className={large ? "w-28 sm:w-36" : small ? "w-16" : "w-24"} />
      <span className={`display ${large ? "text-lg sm:text-[1.375rem]" : small ? "text-[0.625rem]" : "text-[0.9375rem]"} leading-[1.06]!`}>
        <span className="sr-only">2027: </span><span className="block">The year </span><span className="block">under </span><span className="block">construction</span>
      </span>
    </Link>
  );
}
