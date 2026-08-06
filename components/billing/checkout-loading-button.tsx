"use client";

import { useState } from "react";
import { CreditCard, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Stripe checkout form submit with immediate pending UI.
 * Local pending because navigation goes to Stripe.
 */
export function CheckoutLoadingButton({
  idleLabel,
  loadingLabel = "Opening secure checkout…",
  variant,
  className,
}: {
  idleLabel: string;
  loadingLabel?: string;
  variant?: "outline";
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="submit"
      variant={variant}
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={() => setPending(true)}
      className={cn("w-full", pending && "cursor-wait", className)}
    >
      {pending ? (
        <LoaderCircle
          size={16}
          className="animate-spin motion-reduce:animate-none"
          aria-hidden
        />
      ) : (
        <CreditCard size={16} aria-hidden />
      )}
      {pending ? loadingLabel : idleLabel}
    </Button>
  );
}
