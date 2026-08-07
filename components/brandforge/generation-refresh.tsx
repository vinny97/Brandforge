"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Soft client revalidation so free preview cards reveal as each post finishes. */
export function GenerationRefresh({ active }: { active: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!active) return;
    let refreshes = 0;
    // Faster while posts are finishing so each card appears promptly.
    const interval = window.setInterval(() => {
      refreshes += 1;
      router.refresh();
      if (refreshes >= 45) window.clearInterval(interval);
    }, 2_500);
    return () => window.clearInterval(interval);
  }, [active, router]);

  return null;
}
