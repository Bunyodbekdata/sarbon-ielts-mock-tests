import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3.5 py-2 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-muted)]/70 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/40 focus:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:bg-[var(--bg-canvas)] disabled:opacity-60",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn("block text-sm font-bold text-[var(--text-ink)] mb-1.5", className)}
    {...props}
  />
));
Label.displayName = "Label";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[100px] w-full rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3.5 py-2.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-muted)]/70 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/40 focus:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:bg-[var(--bg-canvas)]",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-ink)] transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/40 focus:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:bg-[var(--bg-canvas)]",
      className
    )}
    {...props}
  />
));
Select.displayName = "Select";
