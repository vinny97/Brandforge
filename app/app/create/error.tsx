"use client";

import { SectionErrorBoundary } from "@/components/errors/section-error-boundary";

export default function CreateError({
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
      title="We couldn't open the post creator"
      description="Your other work is safe. Please try again."
    />
  );
}
