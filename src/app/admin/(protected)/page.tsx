import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  Download,
  GraduationCap,
  Layers,
  Plus,
  Users,
} from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getAdminDashboardData } from "@/server/admin/queries";
import { cn, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const user = await requirePortalRole("admin");
  const t = await getTranslations();
  const locale = await getLocale();
  const data = await getAdminDashboardData();

  const kpis = [
    {
      label: t("admin.totalStudents"),
      value: String(data.stats.totalStudents),
      href: "/admin/students",
      icon: GraduationCap,
      accentGold: false,
    },
    {
      label: t("admin.totalTeachers"),
      value: String(data.stats.totalTeachers),
      href: "/admin/teachers",
      icon: Users,
      accentGold: false,
    },
    {
      label: t("admin.totalGroups"),
      value: String(data.stats.totalGroups),
      href: "/admin/groups",
      icon: Layers,
      accentGold: false,
    },
    {
      label: t("admin.totalTests"),
      value: String(data.stats.totalTests),
      href: "/admin/tests",
      icon: BookOpen,
      accentGold: false,
    },
    {
      label: t("admin.testsThisWeek"),
      value: String(data.stats.testsThisWeek),
      href: "/admin/results",
      icon: ClipboardCheck,
      accentGold: false,
    },
    {
      label: t("admin.pendingAssessments"),
      value: String(data.stats.pendingAssessments),
      href: "/admin/results?status=awaiting_review",
      icon: Clock,
      accentGold: data.stats.pendingAssessments > 0,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tactile Admin Hero Banner */}
      <section className="rounded-3xl border-2 border-[var(--brand-cta)]/60 border-b-[5px] border-b-[var(--brand-cta-lip)] bg-[var(--brand-topbar)] p-6 sm:p-7 text-[var(--brand-topbar-text)]">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-cta)]">
              {t("auth.adminPortalTitle")}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--brand-topbar-text)]">
              {t("student.welcomeBack", { name: user.fullName })}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--brand-topbar-sub)] font-mono">
              {user.loginId} • {t("brand.centerName")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/admin/students"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[4px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {t("admin.createStudent")}
            </Link>
            <Link
              href="/admin/exports"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/20 border-b-[3px] border-b-black/30 bg-white/10 px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-topbar-text)] hover:bg-white/15 active:translate-y-[1.5px] transition-all whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              {t("nav.exports")}
            </Link>
          </div>
        </div>
      </section>

      {data.stats.pendingRegistrationRequests > 0 && (
        <Card className="border-[var(--brand-cta)] border-b-[4px] border-b-[var(--brand-cta-lip)] bg-[var(--gold-soft-bg)]/70">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-sm font-bold text-[var(--text-ink)]">
              <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl bg-[var(--brand-cta)] px-2 text-xs font-extrabold text-[var(--brand-cta-ink)] tabular-nums">
                {data.stats.pendingRegistrationRequests}
              </span>
              <span>
                {t("admin.pendingRequestsBanner", {
                  count: data.stats.pendingRegistrationRequests,
                })}
              </span>
            </div>
            <Link
              href="/admin/students#requests"
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[3px] px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide text-white hover:opacity-95 active:translate-y-[1px] transition-all"
            >
              {t("admin.reviewRequests")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      )}

      {data.hasDemoData && (
        <Card className="border-[var(--gold-soft-border)] bg-[var(--gold-soft-bg)]/50">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-ink)]">
              <AlertCircle className="h-4 w-4 text-[var(--gold-soft-ink)] shrink-0" />
              <span>{t("admin.demoBanner")}</span>
            </div>
            <Link
              href="/admin/settings"
              className="shrink-0 whitespace-nowrap text-xs font-extrabold uppercase tracking-wide text-[var(--soft-accent-ink)] hover:underline"
            >
              {t("nav.settings")} →
            </Link>
          </CardContent>
        </Card>
      )}

      {/* 6 Tactile KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} href={kpi.href} className="group block">
              <Card
                className={cn(
                  "h-full transition-all duration-150 hover:border-[var(--brand-primary)]/55 active:translate-y-[2px]",
                  kpi.accentGold &&
                    "border-[var(--brand-cta)] border-b-[var(--brand-cta-lip)]"
                )}
              >
                <CardHeader className="pb-2 flex flex-row items-start justify-between gap-3">
                  <CardTitle className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider leading-snug">
                    {kpi.label}
                  </CardTitle>
                  <div
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                      kpi.accentGold
                        ? "bg-[var(--gold-soft-bg)] border-[var(--gold-soft-border)] text-[var(--gold-soft-ink)]"
                        : "bg-[var(--soft-accent-bg)] border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)]"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent className="flex items-end justify-between gap-2">
                  <div className="text-3xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
                    {kpi.value}
                  </div>
                  <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-1 group-hover:text-[var(--soft-accent-ink)]" />
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Recent Platform Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="font-extrabold">
            {t("admin.recentActivity")}
          </CardTitle>
          <Link
            href="/admin/logs"
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-3 py-1.5 text-xs font-bold text-[var(--soft-accent-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all"
          >
            {t("nav.logs")} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.recentLogs.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
              {t("common.noData")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead>{t("admin.actor")}</TableHead>
                  <TableHead>{t("admin.action")}</TableHead>
                  <TableHead>{t("admin.target")}</TableHead>
                  <TableHead>{t("admin.ipAddress")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatDateTime(log.createdAt, locale)}
                    </TableCell>
                    <TableCell className="text-sm font-bold text-[var(--text-ink)]">
                      {log.actorName}
                    </TableCell>
                    <TableCell>
                      <Badge variant="sage" className="font-mono">
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-muted)]">
                      {log.targetType ? (
                        <span className="inline-flex max-w-[180px] items-center gap-1.5">
                          <Badge variant="muted" className="font-mono shrink-0">
                            {log.targetType}
                          </Badge>
                          <span
                            className="truncate font-mono"
                            title={log.targetId ?? ""}
                          >
                            {log.targetId?.slice(0, 8) ?? ""}
                          </span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                      {log.ip ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
