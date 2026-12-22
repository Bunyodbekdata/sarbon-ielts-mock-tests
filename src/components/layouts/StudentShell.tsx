"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  LayoutDashboard,
  PlaySquare,
  Award,
  User,
  Bell,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { SarbonLogo } from "@/components/brand/SarbonLogo";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { DarkModeToggle } from "@/components/student/ThemePicker";
import { StudyTimeTracker } from "@/components/student/StudyTimeTracker";
import { cn } from "@/lib/utils";

interface StudentShellProps {
  user: {
    fullName: string;
    loginId: string;
  };
  unreadNotifications?: number;
  children: React.ReactNode;
}

export function StudentShell({
  user,
  unreadNotifications = 0,
  children,
}: StudentShellProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isDashboardSection =
    pathname === "/student" ||
    pathname.startsWith("/student/practice") ||
    pathname.startsWith("/student/tests") ||
    pathname.startsWith("/student/daily-activities");

  const navItems = [
    {
      href: "/student",
      label: t("nav.dashboard"),
      icon: LayoutDashboard,
      isActive: () => isDashboardSection,
    },
    {
      href: "/student/lessons",
      label: t("nav.lessons"),
      icon: PlaySquare,
      isActive: () => pathname.startsWith("/student/lessons"),
    },
    {
      href: "/student/results",
      label: t("nav.results"),
      icon: Award,
      isActive: () => pathname.startsWith("/student/results"),
    },
    {
      href: "/student/profile",
      label: t("nav.profile"),
      icon: User,
      isActive: () => pathname.startsWith("/student/profile"),
    },
  ];

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/student/login");
    router.refresh();
  }

  return (
    <div
      data-student-surface="true"
      className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-ink)] transition-colors duration-150"
    >
      <StudyTimeTracker />
      <header className="sticky top-0 z-30 bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)] border-b border-white/10 shadow-sm transition-colors duration-150">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="flex h-16 items-center justify-between gap-4">
            <Link href="/student" className="shrink-0 flex items-center">
              <SarbonLogo variant="dark" showPlatformTitle={false} />
            </Link>

            <nav
              className="hidden md:flex h-full items-center gap-6 lg:gap-8"
              aria-label="Student navigation"
            >
              {navItems.map((item) => {
                const active = item.isActive();
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-full items-center text-sm font-medium transition-colors duration-150 whitespace-nowrap",
                      active
                        ? "text-[var(--brand-topbar-text)] font-semibold"
                        : "text-[var(--brand-topbar-text)]/75 hover:text-[var(--brand-topbar-text)]"
                    )}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-0 inset-x-0 h-[3px] rounded-t-full bg-[var(--brand-cta)]"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <DarkModeToggle variant="dark" />
              <LanguageSelector variant="dark" className="hidden sm:inline-flex" />
              <Link
                href="/student/notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 border-b-[2px] border-b-black/30 bg-white/10 text-[var(--brand-topbar-text)] hover:bg-white/15 transition-all duration-150 active:translate-y-[1px]"
                aria-label={t("nav.notifications")}
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-cta)] ring-2 ring-[var(--brand-topbar)] px-1 text-[10px] font-bold text-[var(--brand-cta-ink)]">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
              <div className="hidden sm:flex items-center gap-2.5 pl-2.5 border-l border-white/15">
                <Link
                  href="/student/profile"
                  className="inline-flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.08] px-3 py-1.5 text-right leading-tight hover:bg-white/[0.14] transition-colors"
                >
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--brand-cta)]" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-[var(--brand-topbar-text)]">
                      {user.fullName}
                    </div>
                    <div className="text-[10px] text-[var(--brand-topbar-sub)] font-mono">
                      {user.loginId}
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title={t("common.logout")}
                  aria-label={t("common.logout")}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 border-b-[2px] border-b-black/30 bg-white/10 text-[var(--brand-topbar-text)]/80 hover:text-red-200 hover:bg-red-500/20 hover:border-red-400/30 transition-all duration-150 active:translate-y-[1px] cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 border-b-[2px] border-b-black/30 bg-white/10 text-[var(--brand-topbar-text)] cursor-pointer"
                aria-label="Toggle navigation"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {mobileOpen && (
          <>
            <div
              className="fixed inset-0 top-16 z-20 bg-black/45 backdrop-blur-[1px] md:hidden"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-30 md:hidden border-t border-white/10 bg-[var(--brand-topbar)] px-4 py-3.5 space-y-1.5 shadow-xl">
              <Link
                href="/student/profile"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.07] px-3.5 py-2.5 mb-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--brand-topbar-text)] truncate">
                    {user.fullName}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--brand-topbar-sub)] truncate">
                    {user.loginId}
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-cta)]">
                  {t("nav.profile")}
                </span>
              </Link>
              {navItems.map((item) => {
                const active = item.isActive();
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium",
                      active
                        ? "bg-white/15 text-[var(--brand-cta)]"
                        : "text-[var(--brand-topbar-text)]/85 hover:bg-white/10"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
              <div className="pt-3 mt-2 border-t border-white/15 flex items-center justify-between">
                <LanguageSelector variant="dark" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-200 hover:text-red-100 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {t("common.logout")}
                </button>
              </div>
            </div>
          </>
        )}
      </header>

      <main className="flex-1 w-full mx-auto max-w-[1200px] px-4 sm:px-6 pt-6 sm:pt-8 pb-24 md:pb-10">
        {children}
      </main>

      {/* Mobile Fixed 4-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t-2 border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
          {navItems.map((item) => {
            const active = item.isActive();
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 px-1 text-[10px] font-bold transition-all",
                  active
                    ? "bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)] border border-[var(--soft-accent-border)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
