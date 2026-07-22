import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#dedcd5] bg-white shadow-[0_10px_35px_rgba(26,25,22,.04)]",
        className,
      )}
      {...props}
    />
  );
}
