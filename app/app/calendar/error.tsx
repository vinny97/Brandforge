"use client";

import { SectionErrorBoundary } from "@/components/errors/section-error-boundary";

export default function CalendarError({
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
      title="We couldn't load your calendar"
      description="Your scheduled posts are still safe. Please try again."
    />
  );
}
