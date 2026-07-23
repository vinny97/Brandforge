import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#ece9f1] bg-white shadow-[0_10px_35px_rgba(30,25,47,.045)]",
        className,
      )}
      {...props}
    />
  );
}
