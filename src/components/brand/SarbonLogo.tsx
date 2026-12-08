import React from "react";
import { cn } from "@/lib/utils";

interface SarbonLogoProps {
  variant?: "dark" | "light";
  showPlatformTitle?: boolean;
  className?: string;
}

export function SarbonLogo({
  variant = "dark",
  showPlatformTitle = true,
  className,
}: SarbonLogoProps) {
  const isDark = variant === "dark";

  return (
    <div className={cn("inline-flex flex-col select-none", className)}>
      {isDark ? (
        <div className="flex flex-col items-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/sarbon-logo-cropped.png"
            alt="Sarbon Learning Center"
            className="h-9 w-auto object-contain"
          />
          {showPlatformTitle && (
            <span className="mt-1.5 text-[11px] font-semibold tracking-[0.18em] text-[#C8A64B] uppercase">
              IELTS MOCK TESTS
            </span>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-center leading-none">
            <span className="text-[19px] font-extrabold tracking-[0.14em] text-[#0C3F30]">
              SARBON
            </span>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="h-px w-3 bg-[#C8A64B]" />
              <span className="text-[8px] font-semibold tracking-[0.22em] text-[#6B7570] uppercase">
                LEARNING CENTER
              </span>
              <span className="h-px w-3 bg-[#C8A64B]" />
            </div>
          </div>
          {showPlatformTitle && (
            <>
              <span className="h-6 w-px bg-[#E4E2DA]" />
              <span className="text-xs font-bold tracking-[0.12em] text-[#0C3F30] uppercase">
                IELTS MOCK TESTS
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
