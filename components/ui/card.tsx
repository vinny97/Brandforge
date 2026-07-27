import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#e4e1d9] bg-white shadow-[0_10px_35px_rgba(24,24,22,.045)]",
        className,
      )}
      {...props}
    />
  );
}
