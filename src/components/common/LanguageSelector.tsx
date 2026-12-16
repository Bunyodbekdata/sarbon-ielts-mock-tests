"use client";

import React, { useTransition } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/config";

interface LanguageSelectorProps {
  variant?: "light" | "dark";
  className?: string;
}

export function LanguageSelector({
  variant = "light",
  className,
}: LanguageSelectorProps) {
  const serverLocale = useLocale() as Locale;
  const [optimisticLocale, setOptimisticLocale] = React.useState<Locale | null>(
    null
  );
  const locale = optimisticLocale ?? serverLocale;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  async function switchLocale(next: Locale) {
    if (next === locale) return;
    setOptimisticLocale(next);
    await fetch("/api/locale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: next }),
    });
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-xl border p-0.5 text-xs font-medium",
        variant === "light"
          ? "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-ink)]"
          : "border-white/20 bg-white/10 text-[var(--brand-topbar-text)]",
        isPending && "opacity-60",
        className
      )}
      role="group"
      aria-label="Language selector"
    >
      <Globe className="ml-1.5 h-3.5 w-3.5 opacity-70" />
      <button
        type="button"
        onClick={() => switchLocale("en")}
        disabled={isPending}
        aria-pressed={locale === "en"}
        data-testid="lang-en"
        className={cn(
          "rounded-lg px-2 py-1 transition-colors duration-150 cursor-pointer",
          locale === "en"
            ? variant === "light"
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] font-semibold"
              : "bg-[var(--brand-cta)] text-[var(--brand-cta-ink)] font-semibold"
            : "hover:opacity-80"
        )}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => switchLocale("uz")}
        disabled={isPending}
        aria-pressed={locale === "uz"}
        data-testid="lang-uz"
        className={cn(
          "rounded-lg px-2 py-1 transition-colors duration-150 cursor-pointer",
          locale === "uz"
            ? variant === "light"
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] font-semibold"
              : "bg-[var(--brand-cta)] text-[var(--brand-cta-ink)] font-semibold"
            : "hover:opacity-80"
        )}
      >
        UZ
      </button>
    </div>
  );
}
