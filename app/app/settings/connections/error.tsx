"use client";

import { SectionErrorBoundary } from "@/components/errors/section-error-boundary";

export default function ConnectionsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionErrorBoundary
      error={error}
      reset={reset}
      title="We couldn't load your connections"
      description="Your connected accounts haven't changed. Please try again."
    />
  );
}
