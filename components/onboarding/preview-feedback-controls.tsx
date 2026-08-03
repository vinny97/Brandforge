"use client";

import { useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { recordPreviewFeedback } from "@/app/actions/onboarding-preview";

export function PreviewFeedbackControls({
  previewItemId,
  swipeEnabled = false,
}: {
  previewItemId: string;
  swipeEnabled?: boolean;
}) {
  const startX = useRef<number | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(action: "approved" | "rejected") {
    if (pending) return;
    setPending(true);
    const formData = new FormData();
    formData.set("previewItemId", previewItemId);
    formData.set("action", action);
    try {
      await recordPreviewFeedback(formData);
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="mt-5"
      onPointerDown={
        swipeEnabled
          ? (event) => {
              startX.current = event.clientX;
            }
          : undefined
      }
      onPointerUp={
        swipeEnabled
          ? (event) => {
              const delta = event.clientX - (startX.current ?? event.clientX);
              startX.current = null;
              if (Math.abs(delta) < 72) return;
              void submit(delta > 0 ? "approved" : "rejected");
            }
          : undefined
      }
      onPointerCancel={
        swipeEnabled
          ? () => {
              startX.current = null;
            }
          : undefined
      }
    >
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void submit("approved")}
          disabled={pending}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#201f29] px-3 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Check size={14} /> Approve
        </button>
        <button
          type="button"
          onClick={() => void submit("rejected")}
          disabled={pending}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d9d4df] px-3 text-xs font-semibold text-[#5c5563] disabled:opacity-50"
        >
          <X size={14} /> Not for me
        </button>
      </div>
      {swipeEnabled && (
        <p className="mt-2 text-[11px] text-[#87808d]">
          Swipe right to approve or left to skip.
        </p>
      )}
    </div>
  );
}
