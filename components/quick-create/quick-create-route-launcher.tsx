"use client";

import { useEffect, useRef } from "react";

import { useQuickCreate } from "./quick-create-provider";
import type { QuickCreateLaunchContext } from "./quick-create-types";

export function QuickCreateRouteLauncher({
  context,
}: {
  context: QuickCreateLaunchContext;
}) {
  const quickCreate = useQuickCreate();
  const launchedRef = useRef(false);

  useEffect(() => {
    if (!quickCreate.enabled || launchedRef.current) return;
    launchedRef.current = true;
    quickCreate.openQuickCreate(context);
  }, [context, quickCreate]);

  return null;
}
