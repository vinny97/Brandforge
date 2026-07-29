"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { useQuickCreate } from "./quick-create-provider";
import type { QuickCreateLaunchContext } from "./quick-create-types";

export function QuickCreateTrigger({
  context,
  children,
  className,
  ariaLabel,
}: {
  context: QuickCreateLaunchContext;
  children?: ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  const quickCreate = useQuickCreate();
  return (
    <button
      type="button"
      onClick={() => quickCreate.openQuickCreate(context)}
      className={className}
      aria-label={ariaLabel}
    >
      {!children && <Plus size={16} />}
      {children ?? "Create post"}
    </button>
  );
}
