"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** Refresh checkout unobtrusively once its background preview is complete. */
export function SubscribePreviewRefresh({ brandId }: { brandId: string }) {
  const router = useRouter();
  const lastRenderedCount = useRef(-1);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const response = await fetch(
          `/api/onboarding/preview-status?brandId=${encodeURIComponent(brandId)}`,
          { cache: "no-store" },
        );
        if (!active || !response.ok) return;
        const status = (await response.json()) as {
          ready?: boolean;
          freeCount?: number;
          readyCount?: number;
        };
        // Refresh when cards first become available and as each finishes. The
        // checkout remains usable throughout; this simply reveals progress.
        const renderedCount = status.ready ? 2 : (status.readyCount ?? 0);
        const hasCards = (status.freeCount ?? 0) > 0;
        if (hasCards && renderedCount !== lastRenderedCount.current) {
          lastRenderedCount.current = renderedCount;
          router.refresh();
        }
      } catch {
        // The plan picker remains useful if a background status check fails.
      }
    };

    void poll();
    const interval = window.setInterval(() => void poll(), 3_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [brandId, router]);

  return null;
}
