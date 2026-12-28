"use client";

import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Magic UI Animated List — reveals completed analysis items smoothly
 * with spring-damped Motion layout transitions.
 */
export function AnimatedList({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const items = React.Children.toArray(children);

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <AnimatePresence initial={false}>
        {items.map((child, idx) => (
          <motion.div
            key={(child as React.ReactElement)?.key ?? idx}
            layout={!prefersReducedMotion}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, y: 10, scale: 0.985 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{
              type: "spring",
              stiffness: 380,
              damping: 32,
              mass: 0.8,
            }}
          >
            {child}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
