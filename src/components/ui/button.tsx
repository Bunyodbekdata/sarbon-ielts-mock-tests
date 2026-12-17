import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "gold" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border border-[var(--brand-primary-lip)] border-b-[3px] hover:bg-[var(--brand-primary-hover)] active:translate-y-[1.5px] active:border-b-[1.5px] focus-visible:ring-[var(--brand-primary)]",
  gold: "bg-[var(--brand-cta)] text-[var(--brand-cta-ink)] font-bold border border-[var(--brand-cta-lip)] border-b-[4px] hover:bg-[var(--brand-cta-hover)] active:translate-y-[2px] active:border-b-[2px] focus-visible:ring-[var(--brand-cta)]",
  secondary:
    "bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)] border border-[var(--soft-accent-border)] border-b-[3px] border-b-[var(--soft-accent-lip)] hover:brightness-[0.97] active:translate-y-[1.5px] active:border-b-[1.5px] focus-visible:ring-[var(--brand-primary)]",
  outline:
    "border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-card)] text-[var(--text-ink)] hover:bg-[var(--bg-paper)] active:translate-y-[1.5px] active:border-b-[1.5px] focus-visible:ring-[var(--brand-primary)]",
  ghost:
    "bg-transparent text-[var(--text-ink)] hover:bg-[var(--soft-accent-bg)]/60 focus-visible:ring-[var(--brand-primary)]",
  danger:
    "bg-[var(--danger-soft-bg)] text-[var(--danger-soft-ink)] border border-[var(--danger-soft-border)] border-b-[3px] border-b-[var(--danger-lip)] hover:brightness-[0.97] active:translate-y-[1.5px] active:border-b-[1.5px] focus-visible:ring-[var(--danger-soft-ink)]",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-9 px-3.5 text-xs rounded-xl",
  md: "h-10 px-4 text-sm rounded-xl",
  lg: "h-11 px-5 text-sm rounded-xl",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
