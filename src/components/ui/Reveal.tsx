"use client";

import { useEffect, useRef } from "react";

/**
 * Scroll-reveal container.
 *
 * Marks itself with `data-reveal-root` on mount — the CSS in globals.css
 * only hides `.reveal` children *inside* a marked root, so a no-JS render
 * (or a crawler) sees fully visible content instead of a blank page.
 *
 * Children opt in by carrying the `reveal` class; this observer adds
 * `reveal-in` when they enter the viewport. Motion is disabled entirely
 * under prefers-reduced-motion (handled in CSS).
 */
export function Reveal({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    const items = Array.from(el.querySelectorAll<HTMLElement>(".reveal"));

    // No IntersectionObserver (or reduced motion): show everything at once.
    const reduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced || typeof IntersectionObserver === "undefined") {
      items.forEach((i) => i.classList.add("reveal-in"));
      return;
    }

    el.setAttribute("data-reveal-root", "");

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("reveal-in");
          io.unobserve(entry.target); // reveal once, never re-hide
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );

    items.forEach((i) => io.observe(i));
    return () => io.disconnect();
  }, []);

  return <div ref={root}>{children}</div>;
}
