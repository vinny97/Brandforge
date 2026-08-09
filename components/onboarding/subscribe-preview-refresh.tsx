"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Refresh checkout unobtrusively once its background preview is complete. */
export function SubscribePreviewRefresh({ brandId }: { brandId: string }) {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const response = await fetch(
          `/api/onboarding/preview-status?brandId=${encodeURIComponent(brandId)}`,
          { cache: "no-store" },
        );
        if (!active || !response.ok) return;
        const status = (await response.json()) as { ready?: boolean };
        if (status.ready) router.refresh();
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
