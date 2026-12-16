import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "sage" | "forest" | "gold" | "warning" | "danger" | "muted";
}

const variants: Record<NonNullable<BadgeProps["variant"]>, string> = {
  sage: "bg-[#DCEAE0] text-[#0C3F30] border-[#C6DEC9]",
  forest: "bg-[#0C3F30] text-white border-[#0C3F30]",
  gold: "bg-[#FBF3DC] text-[#7D6117] border-[#E8D59C]",
  warning: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  danger: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  muted: "bg-[#F5F4EF] text-[#5A625E] border-[#E4E2DA]",
};

export function Badge({
  className,
  variant = "sage",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
