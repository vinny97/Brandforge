"use client";

import { Toaster } from "sonner";

export function AppToaster() {
  return (
    <Toaster
      position="top-right"
      richColors
      closeButton
      duration={5_000}
      toastOptions={{
        classNames: {
          toast:
            "border-[#e4e1d9] bg-white text-[#171716] shadow-[0_16px_45px_rgba(31,28,23,.16)]",
          title: "font-semibold",
          description: "text-[#6c6962]",
          actionButton: "bg-[#171716] text-white",
          cancelButton: "bg-[#f3f1eb] text-[#35332e]",
        },
      }}
    />
  );
}
