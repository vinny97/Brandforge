"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Magic UI Typing Animation — smoothly types out short business insights
 * without blocking access or replaying when reduced motion is enabled.
 */
export function TypingAnimation({
  text,
  className,
  speedMs = 16,
}: {
  text: string;
  className?: string;
  speedMs?: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [visibleChars, setVisibleChars] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) return;
    let idx = 0;
    const interval = window.setInterval(() => {
      idx += 2;
      if (idx >= text.length) {
        setVisibleChars(text.length);
        window.clearInterval(interval);
      } else {
        setVisibleChars(idx);
      }
    }, speedMs);
    return () => window.clearInterval(interval);
  }, [text, speedMs, prefersReducedMotion]);

  const displayed = prefersReducedMotion ? text : text.slice(0, visibleChars);

  return (
    <p className={cn("text-sm leading-6 text-[#52525B]", className)}>
      {displayed}
      {!prefersReducedMotion && displayed.length < text.length ? (
        <span
          aria-hidden="true"
          className="ml-0.5 inline-block h-3.5 w-[1.5px] translate-y-[2px] animate-pulse bg-[#EA5837]"
        />
      ) : null}
    </p>
  );
}
