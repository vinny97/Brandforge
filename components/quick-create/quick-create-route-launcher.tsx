"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useQuickCreate } from "./quick-create-provider";
import type { QuickCreateLaunchContext } from "./quick-create-types";

export function QuickCreateRouteLauncher({
  context,
  replacePath,
}: {
  context: QuickCreateLaunchContext;
  replacePath?: string;
}) {
  const quickCreate = useQuickCreate();
  const router = useRouter();
  const launchedRef = useRef(false);

  useEffect(() => {
    if (!quickCreate.enabled || launchedRef.current) return;
    launchedRef.current = true;
    quickCreate.openQuickCreate(context);
    if (replacePath) router.replace(replacePath);
  }, [context, quickCreate, replacePath, router]);

  return null;
}
