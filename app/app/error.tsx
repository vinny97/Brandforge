"use client";

import { SectionErrorBoundary } from "@/components/errors/section-error-boundary";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <SectionErrorBoundary error={error} reset={reset} />;
}
