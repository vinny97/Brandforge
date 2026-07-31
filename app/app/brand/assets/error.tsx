"use client";

import { SectionErrorBoundary } from "@/components/errors/section-error-boundary";

export default function AssetsError({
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
      title="We couldn't load your media assets"
      description="Your existing assets are safe. Please try again."
    />
  );
}
