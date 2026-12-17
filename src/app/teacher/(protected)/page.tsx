import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCheck2,
  Layers,
  Plus,
  Users,
} from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import {
  getTeacherDashboardData,
  getTeacherTestsList,
} from "@/server/teacher/queries";
import { cn, formatBand, formatDateTime } from "@/lib/utils";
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

export default async function TeacherDashboardPage() {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const [data, availableTests] = await Promise.all([
    getTeacherDashboardData(user.id),
    getTeacherTestsList(user),
  ]);

  const totalPending = data.stats.writingToMark + data.stats.speakingToMark;
  const groupSummary =
    data.groups.map((g) => g.name).join(", ") || t("common.notAvailable");

  const kpis = [
    {
      label: t("teacher.totalStudents"),
      value: String(data.stats.totalStudents),
      sub: t("teacher.studentsByGroup") + ": " + data.stats.groupCount,
      href: "/teacher/groups",
      icon: Users,
      accentGold: false,
    },
    {
      label: t("teacher.pendingGrading"),
      value: String(totalPending),
      sub: t("teacher.pendingBreakdown", {
        writing: data.stats.writingToMark,
        speaking: data.stats.speakingToMark,
      }),
      href: "/teacher/submissions?status=awaiting_review",
      icon: FileCheck2,
      accentGold: totalPending > 0,
    },
    {
      label: t("teacher.groupAverageBand"),
      value: formatBand(data.stats.groupAverageBand),
      sub: t("nav.analytics"),
      href: "/teacher/analytics",
      icon: Award,
      accentGold: false,
    },
    {
      label: t("nav.testBank"),
      value: String(availableTests.length),
      sub: t("nav.tests"),
      href: "/teacher/tests",
      icon: BookOpen,
      accentGold: false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tactile Teacher Command Banner */}
      <section className="rounded-3xl border-2 border-[var(--brand-cta)]/60 border-b-[5px] border-b-[var(--brand-cta-lip)] bg-[var(--brand-topbar)] p-6 sm:p-7 text-[var(--brand-topbar-text)]">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-cta)]">
                {t("auth.teacherPortalTitle")}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-0.5 text-[11px] font-semibold text-[var(--brand-topbar-sub)]">
                <Layers className="h-3 w-3" />
                {groupSummary}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--brand-topbar-text)]">
              {t("student.welcomeBack", { name: user.fullName })}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--brand-topbar-sub)]">
              {t("teacher.quickActionsSubtitle")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/teacher/assignments"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[4px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
            >
              <CalendarClock className="h-4 w-4" />
              {t("teacher.assignTest")}
            </Link>
            <Link
              href="/teacher/submissions?status=awaiting_review"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/20 border-b-[3px] border-b-black/30 bg-white/10 px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-topbar-text)] hover:bg-white/15 active:translate-y-[1.5px] transition-all whitespace-nowrap"
            >
              <ClipboardCheck className="h-4 w-4 text-[var(--brand-cta)]" />
              {t("teacher.reviewQueueCta")}
              {totalPending > 0 && (
                <span className="rounded-full bg-[var(--brand-cta)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--brand-cta-ink)] tabular-nums">
                  {totalPending}
                </span>
              )}
            </Link>
            <Link
              href="/teacher/tests/new"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/20 border-b-[3px] border-b-black/30 bg-white/10 px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-topbar-text)] hover:bg-white/15 active:translate-y-[1.5px] transition-all whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {t("teacher.uploadNewTest")}
            </Link>
          </div>
        </div>
      </section>

      {/* 4 Focused Clickable Tactile KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                <CardContent className="space-y-1.5">
                  <div className="flex items-end justify-between gap-2">
                    <div className="text-3xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
                      {kpi.value}
                    </div>
                    <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-1 group-hover:text-[var(--soft-accent-ink)]" />
                  </div>
                  <p className="text-xs font-medium text-[var(--text-muted)] truncate">
                    {kpi.sub}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Priority Queue: Waiting for Your Review */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--gold-soft-bg)] border border-[var(--gold-soft-border)] text-[var(--gold-soft-ink)]">
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <CardTitle className="font-extrabold">
              {t("teacher.waitingForYourReview")} ({data.pendingQueue.length})
            </CardTitle>
          </div>
          <Link
            href="/teacher/submissions?status=awaiting_review"
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-3 py-1.5 text-xs font-bold text-[var(--soft-accent-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all"
          >
            {t("common.view")} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.pendingQueue.length === 0 ? (
            <div className="px-6 py-8 text-center">
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="text-sm font-bold text-[var(--text-ink)]">
                {t("teacher.noPendingSubmissions")}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nav.students")}</TableHead>
                  <TableHead>{t("student.groupLabel")}</TableHead>
                  <TableHead>{t("student.testName")}</TableHead>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.pendingQueue.slice(0, 10).map((item) => (
                  <TableRow key={item.attemptId}>
                    <TableCell>
                      <Link
                        href={`/teacher/students/${item.studentId}`}
                        className="font-bold text-[var(--text-ink)] hover:text-[var(--soft-accent-ink)] hover:underline"
                      >
                        {item.studentName}
                      </Link>
                      <div className="text-xs text-[var(--text-muted)] font-mono">
                        {item.studentLoginId}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs font-medium text-[var(--text-muted)]">
                      {item.groupNames.join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-bold text-[var(--text-ink)]">
                        {item.testTitle}
                      </div>
                      <Badge variant="sage" className="mt-0.5">
                        {t(`modules.${item.module}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatDateTime(item.submittedAt, locale)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.assessmentStatus === "draft" ? "warning" : "gold"
                        }
                      >
                        {item.assessmentStatus === "draft"
                          ? t("teacher.draft")
                          : t("status.awaiting_review")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                        {item.pdfFileId && (
                          <a
                            href={`/api/files/${item.pdfFileId}?download=1`}
                            className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-2.5 text-xs font-bold text-[var(--text-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </a>
                        )}
                        <Link
                          href={`/teacher/submissions/${item.attemptId}`}
                          className="inline-flex h-8 items-center gap-1 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[3px] px-3 text-xs font-extrabold text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] active:translate-y-[1px] transition-all"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          {t("teacher.assessSubmission")}
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Organized 2-Column Bottom Workspace: My Groups + Students Needing Support */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="font-extrabold">{t("nav.groups")}</CardTitle>
            <Link
              href="/teacher/groups"
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-3 py-1.5 text-xs font-bold text-[var(--soft-accent-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all"
            >
              {t("common.view")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.groups.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t("common.noData")}</p>
            ) : (
              data.groups.map((grp) => (
                <Link
                  key={grp.id}
                  href={`/teacher/groups/${grp.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] p-4 hover:border-[var(--brand-primary)]/50 active:translate-y-[1px] transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)] flex items-center justify-center">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-sm text-[var(--text-ink)] truncate">
                        {grp.name}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] truncate">
                        {grp.level} •{" "}
                        {t("teacher.studentsInline", { count: grp.studentCount })}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
                      {formatBand(grp.averageBand)}
                    </div>
                    <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {t("teacher.overallAverage")}
                    </div>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="font-extrabold">
              {t("teacher.needsSupport")}
            </CardTitle>
            <Link
              href="/teacher/analytics"
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-3 py-1.5 text-xs font-bold text-[var(--soft-accent-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all"
            >
              {t("nav.analytics")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.needsSupport.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t("common.noData")}</p>
            ) : (
              data.needsSupport.map((s) => (
                <Link
                  key={s.studentId}
                  href={`/teacher/students/${s.studentId}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] p-4 hover:border-[var(--brand-cta)]/60 active:translate-y-[1px] transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-[var(--gold-soft-bg)] border border-[var(--gold-soft-border)] text-[var(--gold-soft-ink)] flex items-center justify-center">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-sm text-[var(--text-ink)] truncate">
                        {s.fullName}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] truncate tabular-nums">
                        {s.groupName} •{" "}
                        {t("teacher.targetShort", {
                          band: s.targetBand.toFixed(1),
                        })}
                      </div>
                    </div>
                  </div>
                  <Badge variant="warning" className="tabular-nums font-bold">
                    {t("teacher.avgShort", { band: s.averageBand.toFixed(1) })}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
