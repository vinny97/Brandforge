import * as React from "react";
import { cn } from "@/lib/utils";

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "min-h-28 w-full resize-y rounded-xl border border-[#d9d7d0] bg-white px-4 py-3 text-base text-[#171716] outline-none placeholder:text-[#9a978f] focus:border-[#171716] focus:ring-2 focus:ring-[#171716]/10 sm:text-[15px]",
        className,
      )}
      {...props}
    />
  );
}
