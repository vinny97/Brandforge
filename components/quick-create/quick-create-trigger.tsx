"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { useQuickCreate } from "./quick-create-provider";
import type { QuickCreateLaunchContext } from "./quick-create-types";

export function QuickCreateTrigger({
  context,
  children,
  className,
  ariaLabel,
  fallbackHref = "/app/create",
}: {
  context: QuickCreateLaunchContext;
  children?: ReactNode;
  className?: string;
  ariaLabel?: string;
  fallbackHref?: string;
}) {
  const quickCreate = useQuickCreate();
  if (!quickCreate.enabled)
    return (
      <Link href={fallbackHref} className={className} aria-label={ariaLabel}>
        {!children && <Plus size={16} />}
        {children ?? "Create post"}
      </Link>
    );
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
