"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";

/**
 * OAuth connect form button with immediate pending feedback.
 * Uses local pending because navigation leaves the page after POST.
 */
export function ConnectChannelButton({
  label = "Connect",
  loadingLabel = "Connecting…",
}: {
  label?: string;
  loadingLabel?: string;
}) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={() => setPending(true)}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[#d9d4df] bg-white px-4 text-sm font-semibold transition hover:border-[#a97ac9] disabled:cursor-wait disabled:opacity-70"
    >
      {pending ? (
        <LoaderCircle
          size={15}
          className="animate-spin motion-reduce:animate-none"
          aria-hidden
        />
      ) : null}
      {pending ? loadingLabel : label}
    </button>
  );
}
