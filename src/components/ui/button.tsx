import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "gold" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-[#0C3F30] text-white hover:bg-[#093226] focus-visible:ring-[#0C3F30]",
  gold: "bg-[#C8A64B] text-[#1F2A26] font-semibold hover:bg-[#B6943C] focus-visible:ring-[#C8A64B]",
  secondary:
    "bg-[#DCEAE0] text-[#0C3F30] hover:bg-[#CCE0D2] focus-visible:ring-[#0C3F30]",
  outline:
    "border border-[#E4E2DA] bg-white text-[#1F2A26] hover:bg-[#F5F4EF] focus-visible:ring-[#0C3F30]",
  ghost:
    "bg-transparent text-[#1F2A26] hover:bg-[#DCEAE0]/60 focus-visible:ring-[#0C3F30]",
  danger:
    "bg-[#B91C1C] text-white hover:bg-[#991B1B] focus-visible:ring-[#B91C1C]",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-8 px-3 text-xs rounded-lg",
  md: "h-10 px-4 text-sm rounded-[10px]",
  lg: "h-11 px-5 text-sm rounded-[10px]",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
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
