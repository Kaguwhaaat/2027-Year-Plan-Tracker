import Link from "next/link";

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`inline-flex items-stretch gap-2.5 ${className ?? ""}`}>
      <span className="display grid place-items-center bg-main px-2 py-1 text-3xl text-white">2027</span>
      <span className="grid content-center text-[0.8125rem] leading-tight font-semibold">The year under<br />construction</span>
    </Link>
  );
}
