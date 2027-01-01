import { useLayoutEffect, type RefObject } from "react";

/**
 * Parts marked `on-scroll-*` wait, then build once as they come into view.
 * Only this effect makes a part wait, so without scripts, with reduced motion or on paper everything is simply there.
 */
export function useBuild(ref: RefObject<HTMLElement | null>, changed: unknown) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const parts = [...root.querySelectorAll<HTMLElement>('[class*="on-scroll-"]:not([data-built])')];
    const eye = new IntersectionObserver((seen) => seen.forEach((e) => {
      if (!e.isIntersecting) return;
      for (const part of e.target.children as HTMLCollectionOf<HTMLElement>) {
        if (part.dataset.wait === undefined) continue;
        delete part.dataset.wait;
        part.dataset.built = "";
      }
      eye.unobserve(e.target);
    }), { rootMargin: "0px 0px -8% 0px" });
    // The parent is watched, because a part that has been slid or cut away has no visible area of its own.
    parts.forEach((part) => { part.dataset.wait = ""; });
    parts.forEach((part) => eye.observe(part.parentElement!));
    return () => { eye.disconnect(); parts.forEach((part) => { delete part.dataset.wait; }); };
  }, [ref, changed]);
}
