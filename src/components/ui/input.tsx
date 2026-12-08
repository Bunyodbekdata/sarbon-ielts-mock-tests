import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-[10px] border border-[#E4E2DA] bg-white px-3.5 py-2 text-sm text-[#1F2A26] placeholder:text-[#6B7570]/70 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#0C3F30]/25 focus:border-[#0C3F30] disabled:cursor-not-allowed disabled:bg-[#F5F4EF] disabled:opacity-60",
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
    className={cn("block text-sm font-medium text-[#1F2A26] mb-1.5", className)}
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
      "flex min-h-[100px] w-full rounded-[10px] border border-[#E4E2DA] bg-white px-3.5 py-2.5 text-sm text-[#1F2A26] placeholder:text-[#6B7570]/70 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#0C3F30]/25 focus:border-[#0C3F30] disabled:cursor-not-allowed disabled:bg-[#F5F4EF]",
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
      "flex h-10 w-full rounded-[10px] border border-[#E4E2DA] bg-white px-3 py-2 text-sm text-[#1F2A26] transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#0C3F30]/25 focus:border-[#0C3F30] disabled:cursor-not-allowed disabled:bg-[#F5F4EF]",
      className
    )}
    {...props}
  />
));
Select.displayName = "Select";
