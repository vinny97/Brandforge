"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

export function OnboardingSubmitButton({
  label,
  pendingLabel,
}: {
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      className="w-fit"
      size="lg"
      type="submit"
      disabled={pending}
      aria-live="polite"
    >
      {pending && <LoaderCircle className="animate-spin" size={18} />}
      {pending ? pendingLabel : label}
    </Button>
  );
}
