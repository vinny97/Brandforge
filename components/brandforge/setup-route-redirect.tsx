"use client";

import { useEffect } from "react";

/**
 * Forces a clean full-document navigation when AuthenticatedLayout redirects
 * during an RSC transition to one of its own child setup routes (/app/subscribe
 * or /app/onboarding). Throwing NEXT_REDIRECT from a shared parent layout onto
 * a sibling child route leaves Next.js 16's client router stuck on the parent's
 * RedirectBoundary in an infinite RSC refetch loop.
 */
export function SetupRouteRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#FAF9F7] px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-[#18181B]/[0.09] bg-white p-6 text-center">
        <div className="mx-auto h-1.5 w-24 overflow-hidden rounded-full bg-[#F3F1EC]">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#EA5837]" />
        </div>
        <p className="mt-4 text-sm font-semibold text-[#18181B]">
          Taking you to the next step…
        </p>
      </div>
    </div>
  );
}
