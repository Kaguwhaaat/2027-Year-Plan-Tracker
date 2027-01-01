import type { CSSProperties, ReactNode } from "react";
import type { Source } from "@/lib/reports";
import { cx } from "../ui";
import { SourceTag } from "./parts";

export const BEAT = 227; // half a beat, in milliseconds: the gap between things landing
export const land = (i: number): CSSProperties => ({ animationDelay: `${i * BEAT}ms` });
export const Title = ({ children, source }: { children: ReactNode; source?: Source }) => <div className="mb-6"><h2 className="display slam origin-left text-[clamp(3.25rem,13vw,min(9rem,15dvh))] leading-[0.88] break-words">{children}</h2>{source && <SourceTag source={source} className="mt-3" />}</div>;
export const Say = ({ children, i = 2 }: { children: ReactNode; i?: number }) => <p className="cut mt-4 max-w-2xl text-xl font-bold break-words sm:text-3xl" style={land(i)}>{children}</p>;
/** Small print that sits on top of a picture keeps a solid ground of its own. */
export const Tag = ({ children }: { children: ReactNode }) => <p className="w-fit bg-ink px-2 py-1 font-semibold text-paper">{children}</p>;
export const Body = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx("relative my-auto px-5 py-6 sm:px-10", className)}>{children}</div>;
