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
import { DarkModeToggle, ThemePicker } from "@/components/student/ThemePicker";
import { cn } from "@/lib/utils";

interface StaffShellProps {
  role: "teacher" | "admin";
  user: {
    fullName: string;
    loginId: string;
  };
  unreadNotifications?: number;
  pendingRequestsCount?: number;
  children: React.ReactNode;
}

export function StaffShell({
  role,
  user,
  unreadNotifications = 0,
  pendingRequestsCount = 0,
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
    badgeCount?: number;
  }

  interface NavSection {
    title: string | null;
    items: NavItem[];
  }

  const teacherSections: NavSection[] = [
    {
      title: t("nav.sectionOverview"),
      items: [
        { href: "/teacher", label: t("nav.dashboard"), icon: LayoutDashboard, exact: true },
      ],
    },
    {
      title: t("nav.sectionTeaching"),
      items: [
        { href: "/teacher/groups", label: t("nav.groups"), icon: Layers },
        { href: "/teacher/submissions", label: t("nav.submissions"), icon: FileCheck2 },
        { href: "/teacher/feedback", label: t("nav.feedback"), icon: MessageSquare },
      ],
    },
    {
      title: t("nav.sectionExaminations"),
      items: [
        { href: "/teacher/tests", label: t("nav.tests"), icon: BookOpen },
        { href: "/teacher/assignments", label: t("nav.assignments"), icon: CalendarClock },
        { href: "/teacher/analytics", label: t("nav.analytics"), icon: BarChart3 },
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
        {
          href: "/admin/students",
          label: t("nav.students"),
          icon: GraduationCap,
          badgeCount: pendingRequestsCount,
        },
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

  const mobileQuickTabs: NavItem[] =
    role === "teacher"
      ? [
          { href: "/teacher", label: t("nav.dashboard"), icon: LayoutDashboard, exact: true },
          { href: "/teacher/groups", label: t("nav.groups"), icon: Layers },
          { href: "/teacher/submissions", label: t("nav.submissions"), icon: FileCheck2 },
          { href: "/teacher/tests", label: t("nav.tests"), icon: BookOpen },
        ]
      : [
          { href: "/admin", label: t("nav.dashboard"), icon: LayoutDashboard, exact: true },
          {
          href: "/admin/students",
          label: t("nav.students"),
          icon: GraduationCap,
          badgeCount: pendingRequestsCount,
        },
          { href: "/admin/tests", label: t("nav.testBank"), icon: BookOpen },
          { href: "/admin/results", label: t("nav.results"), icon: Award },
        ];

  const navSections = role === "teacher" ? teacherSections : adminSections;

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push(role === "teacher" ? "/teacher/login" : "/admin/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)] border-r-2 border-black/15 transition-colors duration-150">
      <div className="px-5 py-5 border-b border-white/10">
        <Link href={`/${role}`} onClick={() => setSidebarOpen(false)}>
          <SarbonLogo variant="dark" />
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navSections.map((section, secIdx) => (
          <div key={section.title ?? `sec-${secIdx}`} className="space-y-1.5">
            {section.title && (
              <div className="px-3.5 pb-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--brand-topbar-sub)]/70">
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
                    "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-all duration-150",
                    active
                      ? "bg-white/15 border border-white/20 border-b-[3px] border-b-black/25 text-[var(--brand-topbar-text)]"
                      : "text-[var(--brand-topbar-sub)]/85 hover:bg-white/10 hover:text-[var(--brand-topbar-text)]"
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[var(--brand-cta)]"
                    />
                  )}
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active && "text-[var(--brand-cta)]"
                    )}
                  />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.badgeCount !== undefined && item.badgeCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--brand-cta)] px-1.5 text-[10px] font-extrabold text-[var(--brand-cta-ink)] tabular-nums shrink-0">
                      {item.badgeCount > 99 ? "99+" : item.badgeCount}
                    </span>
                  )}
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
        <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-3.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--brand-cta)] shrink-0" />
            <div className="text-xs font-extrabold text-[var(--brand-topbar-text)] truncate">
              {user.fullName}
            </div>
          </div>
          <div className="text-[11px] text-[var(--brand-topbar-sub)]/85 font-mono mt-0.5 pl-4">
            {user.loginId}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 border-b-[3px] border-b-black/30 bg-white/10 px-3 py-2 text-xs font-bold text-[var(--brand-topbar-text)] hover:bg-white/15 active:translate-y-[1px] transition-all duration-150 cursor-pointer"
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
      {/* Desktop 252px Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative w-[252px] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-[var(--bg-chrome)] border-b-2 border-[var(--border-subtle)] px-4 sm:px-6 flex items-center justify-between gap-3 transition-colors duration-150">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-card)] text-[var(--text-ink)] active:translate-y-[1px] cursor-pointer"
              aria-label="Toggle menu"
              aria-expanded={sidebarOpen}
            >
              {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span className="inline-flex items-center gap-2 text-sm font-extrabold text-[var(--soft-accent-ink)] truncate">
              <span className="hidden sm:inline-block h-2 w-2 rounded-full bg-[var(--brand-primary)] shrink-0" />
              {role === "teacher"
                ? t("auth.teacherPortalTitle")
                : t("auth.adminPortalTitle")}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <DarkModeToggle variant="light" />
            <div className="hidden xl:block">
              <ThemePicker compact />
            </div>
            <LanguageSelector variant="light" />
            {role === "teacher" && (
              <Link
                href="/teacher/notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-card)] text-[var(--text-ink)] hover:bg-[var(--bg-paper)] active:translate-y-[1px] transition-all"
                aria-label={t("nav.notifications")}
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-cta)] ring-2 ring-[var(--bg-chrome)] px-1 text-[10px] font-extrabold text-[var(--brand-cta-ink)]">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 pb-24 lg:pb-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Fixed 4-Tab Bottom Navigation Bar */}
        <nav
          aria-label="Mobile staff navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t-2 border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
            {mobileQuickTabs.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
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
    </div>
  );
}
