"use client";

import { useActionState, useEffect, type ReactNode } from "react";

import { getUserErrorMessage } from "@/lib/errors/get-user-error-message";
import { toast } from "@/lib/notifications/toast";

type ActionState = {
  success?: string;
  error?: string;
  nonce?: number;
};

type ActionResult = void | { success?: string; error?: string };

/** Form wrapper that shows Sonner toasts for inspiration server actions. */
export function InspirationActionForm({
  action,
  successMessage,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  successMessage: string;
  className?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(
    async (_prev: ActionState, formData: FormData): Promise<ActionState> => {
      try {
        const result = await action(formData);
        if (result && typeof result === "object") {
          if (result.error) return { error: result.error, nonce: Date.now() };
          if (result.success)
            return { success: result.success, nonce: Date.now() };
        }
        return { success: successMessage, nonce: Date.now() };
      } catch (error) {
        return {
          error: inspirationErrorMessage(error),
          nonce: Date.now(),
        };
      }
    },
    {},
  );

  useEffect(() => {
    if (!state.nonce) return;
    if (state.success)
      toast.success(state.success, { id: `inspiration-ok:${state.nonce}` });
    if (state.error)
      toast.error(state.error, { id: `inspiration-err:${state.nonce}` });
  }, [state]);

  return (
    <form
      action={formAction}
      className={className}
      aria-busy={pending || undefined}
    >
      {children}
    </form>
  );
}

function inspirationErrorMessage(error: unknown): string {
  if (error instanceof Error && isProductMessage(error.message)) {
    return error.message;
  }
  return getUserErrorMessage(error);
}

function isProductMessage(message: string) {
  if (!message || message.length > 180) return false;
  const lower = message.toLowerCase();
  return !(
    lower.includes("violates") ||
    lower.includes("42703") ||
    lower.includes("duplicate key") ||
    lower.includes("null value") ||
    lower.includes("permission denied") ||
    lower.includes("json object")
  );
}
