import * as React from "react";
import { cn } from "@/lib/utils";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "secondary" | "outline" | "ghost";
  size?: "default" | "sm" | "lg";
};

export function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
        variant === "default" && "bg-[#171716] text-white hover:bg-[#353531]",
        variant === "secondary" && "bg-[#ff5c35] text-white hover:bg-[#e94b27]",
        variant === "outline" &&
          "border border-[#d9d7d0] bg-white text-[#22221f] hover:bg-[#f5f4ef]",
        variant === "ghost" &&
          "text-[#55534d] hover:bg-[#f1f0eb] hover:text-[#171716]",
        size === "default" && "h-11 px-5 text-sm",
        size === "sm" && "h-9 px-4 text-sm",
        size === "lg" && "h-13 px-7 text-base",
        className,
      )}
      {...props}
    />
  );
}
