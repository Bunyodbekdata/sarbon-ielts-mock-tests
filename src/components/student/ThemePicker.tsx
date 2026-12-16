"use client";

import React, { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Check, Moon, Sun } from "lucide-react";
import {
  DEFAULT_THEME,
  THEME_COOKIE_NAME,
  THEME_OPTIONS,
  isValidSarbonTheme,
  type SarbonThemeId,
} from "@/lib/theme";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const THEME_CHANGE_EVENT = "sarbon-theme-change";

export function applySarbonTheme(themeId: SarbonThemeId) {
  document.documentElement.setAttribute("data-theme", themeId);
  try {
    window.localStorage.setItem(THEME_COOKIE_NAME, themeId);
  } catch {
    // ignore storage errors in private browsing
  }
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `${THEME_COOKIE_NAME}=${themeId}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

function subscribeToTheme(callback: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getClientThemeSnapshot(): SarbonThemeId {
  const domTheme = document.documentElement.getAttribute("data-theme");
  if (isValidSarbonTheme(domTheme)) return domTheme;
  return DEFAULT_THEME;
}

export function ThemePicker({
  initialTheme = DEFAULT_THEME,
  compact = false,
}: {
  initialTheme?: SarbonThemeId;
  compact?: boolean;
}) {
  const t = useTranslations("student");
  const { toast } = useToast();

  const activeTheme = useSyncExternalStore(
    subscribeToTheme,
    getClientThemeSnapshot,
    () => initialTheme
  );

  function handleSelect(id: SarbonThemeId, label: string) {
    applySarbonTheme(id);
    toast(t("themeUpdatedToast", { name: label }), "success");
  }

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
        role="radiogroup"
        aria-label={t("themeSectionTitle")}
      >
        {THEME_OPTIONS.map((opt) => {
          const selected = activeTheme === opt.id;
          const label = t(opt.nameKey);
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              title={label}
              onClick={() => handleSelect(opt.id, label)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap",
                selected
                  ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
              )}
            >
              <span
                className="h-3 w-3 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: opt.swatches.paper }}
                aria-hidden="true"
              />
              <span className="hidden xl:inline">
                {opt.isDark
                  ? "Dark"
                  : opt.id.charAt(0).toUpperCase() + opt.id.slice(1)}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3"
      role="radiogroup"
      aria-label={t("themeSectionTitle")}
    >
      {THEME_OPTIONS.map((opt) => {
        const selected = activeTheme === opt.id;
        const label = t(opt.nameKey);
        const desc = t(opt.descKey);

        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={selected}
            data-testid={`theme-option-${opt.id}`}
            onClick={() => handleSelect(opt.id, label)}
            className={cn(
              "group text-left rounded-2xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]",
              selected
                ? "border-2 border-[var(--brand-primary)] bg-[var(--soft-accent-bg)]/55 shadow-sm"
                : "border-[var(--border-subtle)] bg-[var(--bg-paper)] hover:border-[var(--brand-primary)]/45"
            )}
          >
            {/* Mini Live UI Swatch Preview */}
            <div
              className="rounded-xl overflow-hidden border shadow-xs"
              style={{
                backgroundColor: opt.swatches.canvas,
                borderColor: opt.isDark
                  ? "rgba(255,255,255,0.12)"
                  : "rgba(0,0,0,0.08)",
              }}
            >
              <div
                className="h-5 px-2 flex items-center justify-between"
                style={{ backgroundColor: opt.swatches.primary }}
              >
                <span className="h-1.5 w-7 rounded-full bg-white/70" />
                <span
                  className="h-2.5 w-6 rounded-sm"
                  style={{ backgroundColor: opt.swatches.cta }}
                />
              </div>
              <div className="p-2 grid grid-cols-2 gap-1.5">
                <div
                  className="h-9 rounded-md p-1.5 space-y-1"
                  style={{ backgroundColor: opt.swatches.paper }}
                >
                  <div
                    className="h-1.5 w-8 rounded-full opacity-55"
                    style={{
                      backgroundColor: opt.isDark ? "#DCE4DF" : "#1E2E27",
                    }}
                  />
                  <div
                    className="h-1 w-full rounded-full opacity-30"
                    style={{
                      backgroundColor: opt.isDark ? "#DCE4DF" : "#1E2E27",
                    }}
                  />
                  <div
                    className="h-1 w-3/4 rounded-full opacity-30"
                    style={{
                      backgroundColor: opt.isDark ? "#DCE4DF" : "#1E2E27",
                    }}
                  />
                </div>
                <div
                  className="h-9 rounded-md p-1.5 flex flex-col justify-between"
                  style={{ backgroundColor: opt.swatches.card }}
                >
                  <div
                    className="h-1.5 w-6 rounded-full opacity-45"
                    style={{
                      backgroundColor: opt.isDark ? "#DCE4DF" : "#1E2E27",
                    }}
                  />
                  <div className="flex items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: opt.swatches.primary }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: opt.swatches.cta }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Label & Description */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-[var(--text-ink)] leading-snug">
                  {label}
                </span>
                {selected ? (
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-text)]">
                    <Check className="h-3 w-3" />
                  </span>
                ) : opt.isDark ? (
                  <Moon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                ) : (
                  <Sun className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                {desc}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
