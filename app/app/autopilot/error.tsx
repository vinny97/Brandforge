"use client";

import Link from "next/link";
import { useEffect } from "react";
import { toastError } from "@/lib/notifications/toast";

function describeAutopilotError(message: string) {
  if (/brand profile|onboarding|not ready/i.test(message)) {
    return {
      title: "Complete your brand profile first",
      detail: message,
      actionHref: "/app/onboarding",
      actionLabel: "Complete brand profile",
    };
  }
  if (/workspace_access|access to this workspace/i.test(message)) {
    return {
      title: "Workspace permission required",
      detail:
        "Your current account role or workspace selection does not allow this Autopilot action.",
      actionHref: "/app/brands",
      actionLabel: "Go to Brand settings",
    };
  }
  if (/credit/i.test(message)) {
    return {
      title: "Not enough credits",
      detail: message,
      actionHref: "/app/settings/billing",
      actionLabel: "View billing & credits",
    };
  }
  if (/connect|platform|social/i.test(message)) {
    return {
      title: "Social connection needed",
      detail: message,
      actionHref: "/app/settings",
      actionLabel: "Open Integrations",
    };
  }
  return {
    title: "Autopilot ran into an error",
    detail:
      message && !/digest|server components render/i.test(message)
        ? message
        : "Something went wrong while loading or updating Autopilot. Please try again.",
    actionHref: "/app/onboarding",
    actionLabel: "Check brand setup",
  };
}

export default function AutopilotError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    toastError(error, "autopilot");
  }, [error]);

  const info = describeAutopilotError(error.message ?? "");

  return (
    <div className="flex min-h-[420px] items-center justify-center p-6">
      <div className="max-w-md rounded-3xl border border-[#e4e1d9] bg-white p-8 text-center shadow-[0_20px_60px_rgba(28,25,20,.08)]">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c24f32]">
          Autopilot
        </p>
        <h2 className="mt-3 text-2xl font-semibold tracking-[-.04em]">
          {info.title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-[#6c6962]">{info.detail}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-full bg-[#171716] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#353531]"
          >
            Try again
          </button>
          <Link
            href={info.actionHref}
            className="rounded-full border border-[#d9d4df] px-5 py-3 text-sm font-semibold text-[#302c36]"
          >
            {info.actionLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
