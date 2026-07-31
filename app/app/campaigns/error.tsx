"use client";

import { SectionErrorBoundary } from "@/components/errors/section-error-boundary";

export default function CampaignsError({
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
      title="We couldn't load your campaigns"
      description="Your campaign work is still safe. Please try this section again."
    />
  );
}
