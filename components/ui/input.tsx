import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4 text-base text-[#171716] shadow-[0_1px_0_rgba(0,0,0,.02)] outline-none placeholder:text-[#9a978f] focus:border-[#171716] focus:ring-2 focus:ring-[#171716]/10 sm:text-[15px]",
        className,
      )}
      {...props}
    />
  );
}
