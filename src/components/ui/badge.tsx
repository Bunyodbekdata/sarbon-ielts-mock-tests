import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "sage" | "forest" | "gold" | "warning" | "danger" | "muted";
}

const variants: Record<NonNullable<BadgeProps["variant"]>, string> = {
  sage: "bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)] border-[var(--soft-accent-border)]",
  forest:
    "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary)]",
  gold: "bg-[var(--gold-soft-bg)] text-[var(--gold-soft-ink)] border-[var(--gold-soft-border)]",
  warning:
    "bg-[var(--gold-soft-bg)] text-[var(--gold-soft-ink)] border-[var(--gold-soft-border)]",
  danger:
    "bg-[var(--danger-soft-bg)] text-[var(--danger-soft-ink)] border-[var(--danger-soft-border)]",
  muted:
    "bg-[var(--bg-canvas)] text-[var(--text-muted)] border-[var(--border-subtle)]",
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
