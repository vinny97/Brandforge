"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";

/**
 * OAuth connect form button with immediate pending feedback.
 * Defers disabling until after the native form POST starts so browsers do not cancel submission.
 */
export function ConnectChannelButton({
  label = "Connect",
  loadingLabel = "Connecting…",
}: {
  label?: string;
  loadingLabel?: string;
}) {
  const [pending, setPending] = useState(false);
  const submittingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const onPageShow = () => {
      submittingRef.current = false;
      setPending(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={(event) => {
        if (submittingRef.current) {
          event.preventDefault();
          return;
        }
        submittingRef.current = true;
        timerRef.current = window.setTimeout(() => setPending(true), 0);
      }}
      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#d9d4df] bg-white px-4 text-sm font-semibold transition hover:border-[#a97ac9] disabled:cursor-wait disabled:opacity-70 sm:h-10 sm:min-h-0 sm:w-auto"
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
