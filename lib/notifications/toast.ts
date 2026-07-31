"use client";

import { toast } from "sonner";

import { getUserErrorMessage } from "@/lib/errors/get-user-error-message";

/** Show a safe error once per action while preserving the technical error in logs. */
export function toastError(error: unknown, action = "action") {
  console.error(`BrandForge ${action} failed`, error);
  return toast.error(getUserErrorMessage(error), {
    id: `error:${action}`,
  });
}

export { toast };
