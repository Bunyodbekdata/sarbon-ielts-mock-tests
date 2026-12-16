"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  LayoutDashboard,
  Users,
  FileCheck2,
  BookOpen,
  CalendarClock,
  BarChart3,
  MessageSquare,
  Bell,
  GraduationCap,
  Layers,
  Award,
  Sliders,
  ShieldAlert,
  Download,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { SarbonLogo } from "@/components/brand/SarbonLogo";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { ThemePicker } from "@/components/student/ThemePicker";
import { cn } from "@/lib/utils";

interface StaffShellProps {
  role: "teacher" | "admin";
  user: {
    fullName: string;
    loginId: string;
  };
  unreadNotifications?: number;
  children: React.ReactNode;
}

export function StaffShell({
  role,
  user,
  unreadNotifications = 0,
  children,
}: StaffShellProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  interface NavItem {
    href: string;
    label: string;
    icon: typeof LayoutDashboard;
    exact?: boolean;
  }

  interface NavSection {
    title: string | null;
    items: NavItem[];
  }

  const teacherSections: NavSection[] = [
    {
      title: null,
      items: [
        { href: "/teacher", label: t("nav.dashboard"), icon: LayoutDashboard, exact: true },
        { href: "/teacher/groups", label: t("nav.groups"), icon: Layers },
        { href: "/teacher/submissions", label: t("nav.submissions"), icon: FileCheck2 },
        { href: "/teacher/tests", label: t("nav.tests"), icon: BookOpen },
        { href: "/teacher/assignments", label: t("nav.assignments"), icon: CalendarClock },
        { href: "/teacher/analytics", label: t("nav.analytics"), icon: BarChart3 },
        { href: "/teacher/feedback", label: t("nav.feedback"), icon: MessageSquare },
      ],
    },
  ];

  const adminSections: NavSection[] = [
    {
      title: t("nav.sectionOverview"),
      items: [
        { href: "/admin", label: t("nav.dashboard"), icon: LayoutDashboard, exact: true },
      ],
    },
    {
      title: t("nav.sectionUsers"),
      items: [
        { href: "/admin/students", label: t("nav.students"), icon: GraduationCap },
        { href: "/admin/teachers", label: t("nav.teachers"), icon: Users },
        { href: "/admin/groups", label: t("nav.allGroups"), icon: Layers },
      ],
    },
    {
      title: t("nav.sectionExaminations"),
      items: [
        { href: "/admin/tests", label: t("nav.testBank"), icon: BookOpen },
        { href: "/admin/assignments", label: t("nav.assignments"), icon: CalendarClock },
        { href: "/admin/results", label: t("nav.results"), icon: Award },
        { href: "/admin/scoring", label: t("nav.scoring"), icon: BarChart3 },
      ],
    },
    {
      title: t("nav.sectionSystem"),
      items: [
        { href: "/admin/settings", label: t("nav.settings"), icon: Sliders },
        { href: "/admin/logs", label: t("nav.logs"), icon: ShieldAlert },
        { href: "/admin/exports", label: t("nav.exports"), icon: Download },
      ],
    },
  ];

  const navSections = role === "teacher" ? teacherSections : adminSections;

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push(role === "teacher" ? "/teacher/login" : "/admin/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)] border-r border-white/10 transition-colors duration-150">
      <div className="px-5 py-5 border-b border-white/10">
        <Link href={`/${role}`} onClick={() => setSidebarOpen(false)}>
          <SarbonLogo variant="dark" />
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {navSections.map((section, secIdx) => (
          <div key={section.title ?? `sec-${secIdx}`} className="space-y-1">
            {section.title && (
              <div className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-topbar-sub)]/75">
                {section.title}
              </div>
            )}
            {section.items.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150",
                    active
                      ? "bg-white/15 text-[var(--brand-topbar-text)] shadow-sm"
                      : "text-[var(--brand-topbar-sub)]/85 hover:bg-white/8 hover:text-[var(--brand-topbar-text)]"
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--brand-cta)]"
                    />
                  )}
                  <Icon className={cn("h-4 w-4 shrink-0", active && "text-[var(--brand-cta)]")} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="sm:hidden">
          <ThemePicker compact />
        </div>
        <div className="rounded-xl bg-white/8 p-3">
          <div className="text-xs font-semibold text-[var(--brand-topbar-text)] truncate">
            {user.fullName}
          </div>
          <div className="text-[11px] text-[var(--brand-topbar-sub)]/80 font-mono mt-0.5">
            {user.loginId}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[var(--brand-topbar-text)] hover:bg-white/15 transition-colors duration-150 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("common.logout")}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      data-staff-surface="true"
      className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-ink)] transition-colors duration-150"
    >
      {/* Desktop 240px Sidebar */}
      <aside className="hidden lg:block w-[240px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative w-[240px] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-[var(--bg-chrome)] border-b border-[var(--border-subtle)] px-4 sm:px-6 flex items-center justify-between gap-3 transition-colors duration-150">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-ink)] cursor-pointer"
              aria-label="Toggle menu"
              aria-expanded={sidebarOpen}
            >
              {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span className="text-sm font-semibold text-[var(--soft-accent-ink)] truncate">
              {role === "teacher"
                ? t("auth.teacherPortalTitle")
                : t("auth.adminPortalTitle")}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <ThemePicker compact />
            </div>
            <LanguageSelector variant="light" />
            {role === "teacher" && (
              <Link
                href="/teacher/notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-ink)] hover:bg-[var(--bg-paper)] transition-colors"
                aria-label={t("nav.notifications")}
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-cta)] ring-2 ring-[var(--bg-chrome)] px-1 text-[10px] font-bold text-[var(--brand-cta-ink)]">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
