"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Magic UI Animated Shiny Text — refined shimmer for live processing labels.
 */
export function AnimatedShinyText({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <span className={cn("inline-flex items-center text-[#52525B]", className)}>
        {children}
      </span>
    );
  }

  return (
    <motion.span
      className={cn(
        "inline-flex items-center bg-clip-text text-transparent",
        className,
      )}
      style={{
        backgroundImage:
          "linear-gradient(110deg, #52525B 35%, #EA5837 50%, #52525B 65%)",
        backgroundSize: "240% 100%",
      }}
      animate={{ backgroundPosition: ["120% 0%", "-120% 0%"] }}
      transition={{ duration: 2.6, repeat: Infinity, ease: "linear" }}
    >
      {children}
    </motion.span>
  );
}
