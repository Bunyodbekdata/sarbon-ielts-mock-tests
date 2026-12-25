import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Clock, Flame, AlertTriangle, ArrowRight } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherGroupAnalytics } from "@/server/teacher/queries";
import { cn, formatDateTime } from "@/lib/utils";
import { formatStudyDuration } from "@/lib/study-time-format";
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
import { GroupAnalyticsCharts } from "@/components/teacher/GroupAnalyticsCharts";

export const dynamic = "force-dynamic";

export default async function TeacherAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ groupId?: string }>;
}) {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const { groupId } = await searchParams;
  const data = await getTeacherGroupAnalytics(user.id, groupId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
          {t("nav.analytics")}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/teacher/analytics"
            className={cn(
              "inline-flex h-9 items-center rounded-xl px-3.5 text-xs font-bold border-2 border-b-[3px] active:translate-y-[1px] transition-all",
              !groupId
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary-lip)]"
                : "bg-[var(--bg-card)] text-[var(--text-ink)] border-[var(--border-subtle)] border-b-[var(--border-lip)] hover:bg-[var(--bg-paper)]"
            )}
          >
            {t("common.all")}
          </Link>
          {data.groups.map((g) => (
            <Link
              key={g.id}
              href={`/teacher/analytics?groupId=${g.id}`}
              className={cn(
                "inline-flex h-9 items-center rounded-xl px-3.5 text-xs font-bold border-2 border-b-[3px] active:translate-y-[1px] transition-all",
                groupId === g.id
                  ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary-lip)]"
                  : "bg-[var(--bg-card)] text-[var(--text-ink)] border-[var(--border-subtle)] border-b-[var(--border-lip)] hover:bg-[var(--bg-paper)]"
              )}
            >
              {g.name}
            </Link>
          ))}
        </div>
      </div>

      {/* Top KPI Row: Exam Performance + Study Time */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
              {t("teacher.completionRate")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
              {data.completionRate}%
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1 flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
              {t("teacher.studyWeekTotal")}
            </CardTitle>
            <Clock className="h-4 w-4 text-[var(--soft-accent-ink)] shrink-0" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
              {formatStudyDuration(data.studyTimeSummary.totalWeekSeconds, locale)}
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {t("teacher.studyAvgPerStudent", {
                duration: formatStudyDuration(
                  data.studyTimeSummary.avgWeekSecondsPerStudent,
                  locale
                ),
              })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1 flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
              {t("teacher.inactiveStudentsTitle")}
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-[var(--gold-soft-ink)] shrink-0" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-[var(--gold-soft-ink)] tabular-nums">
              {data.studyTimeSummary.inactiveStudentsCount}
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {t("teacher.inactiveStudentsHint")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1 flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
              {t("teacher.prodLowOutputAlertsTitle")}
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-red-600 dark:text-red-400 tabular-nums">
              {data.studyTimeSummary.lowOutputStudentsCount}
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {t("teacher.prodLowOutputAlertsHint")}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Student Study Time & Activity Tracker Table */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-extrabold flex items-center gap-2">
              <Flame className="h-4 w-4 text-[var(--brand-cta)]" />
              {t("teacher.studyTimeLeaderboardTitle")}
            </CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {t("teacher.studyTimeLeaderboardSubtitle")}
            </p>
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.studentStudyRows.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
              {t("common.noData")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nav.students")}</TableHead>
                  <TableHead>{t("student.groupLabel")}</TableHead>
                  <TableHead>{t("teacher.studyToday")}</TableHead>
                  <TableHead>{t("teacher.studyLast7d")}</TableHead>
                  <TableHead className="min-w-[165px]">
                    {t("teacher.prodColActiveVsIdle")}
                  </TableHead>
                  <TableHead>{t("teacher.prodColRealWork")}</TableHead>
                  <TableHead>{t("teacher.prodColProductivity")}</TableHead>
                  <TableHead>{t("teacher.studyLastActive")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.studentStudyRows.map((row) => {
                  const isInactive =
                    row.inactiveDays === null || row.inactiveDays >= 3;
                  const total7 = row.activeSeconds7d + row.idleSeconds7d;
                  const actPct =
                    total7 > 0
                      ? Math.round((row.activeSeconds7d / total7) * 100)
                      : 0;
                  const idlPct = total7 > 0 ? Math.max(0, 100 - actPct) : 0;
                  const prodVariant =
                    row.productivityStatus7d === "high"
                      ? "sage"
                      : row.productivityStatus7d === "moderate"
                        ? "gold"
                        : row.productivityStatus7d === "low"
                          ? "danger"
                          : "muted";
                  const prodLabel =
                    row.productivityStatus7d === "high"
                      ? t("teacher.prodStatusHigh")
                      : row.productivityStatus7d === "moderate"
                        ? t("teacher.prodStatusModerate")
                        : row.productivityStatus7d === "low"
                          ? t("teacher.prodStatusLow")
                          : t("teacher.prodStatusNone");
                  return (
                    <TableRow
                      key={row.studentId}
                      className={cn(
                        row.lowOutputWarning7d && "bg-red-500/5"
                      )}
                    >
                      <TableCell>
                        <Link
                          href={`/teacher/students/${row.studentId}`}
                          className="font-bold text-[var(--soft-accent-ink)] hover:underline"
                        >
                          {row.fullName}
                        </Link>
                        <div className="text-xs text-[var(--text-muted)] font-mono">
                          {row.loginId}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-[var(--text-muted)]">
                        {row.groupName}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs font-semibold">
                        {formatStudyDuration(row.todaySeconds, locale)}
                      </TableCell>
                      <TableCell className="tabular-nums font-extrabold text-[var(--soft-accent-ink)]">
                        {formatStudyDuration(row.weekSeconds, locale)}
                      </TableCell>
                      <TableCell>
                        {total7 > 0 ? (
                          <div className="space-y-1">
                            <div className="h-2 w-full rounded-full overflow-hidden flex bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                              <div
                                className="h-full bg-[#10B981]"
                                style={{ width: `${actPct}%` }}
                              />
                              <div
                                className={cn(
                                  "h-full",
                                  row.lowOutputWarning7d
                                    ? "bg-[#EF4444]"
                                    : "bg-[#E0A134]"
                                )}
                                style={{ width: `${idlPct}%` }}
                              />
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                              {formatStudyDuration(row.activeSeconds7d, locale)}{" "}
                              / {formatStudyDuration(row.idleSeconds7d, locale)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {row.questionsAnswered7d > 0 ||
                        row.writingWords7d > 0 ||
                        row.reviewActions7d > 0 ? (
                          <div className="space-y-0.5">
                            <div className="font-bold text-[var(--text-ink)]">
                              {row.questionsAnswered7d} {t("teacher.prodQsShort")}
                              {row.questionsAnswered7d > 0 && (
                                <span className="font-normal text-[var(--text-muted)]">
                                  {" "}
                                  ({Math.round((row.questionsCorrect7d / row.questionsAnswered7d) * 100)}%)
                                </span>
                              )}
                            </div>
                            {(row.writingWords7d > 0 || row.reviewActions7d > 0) && (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {row.writingWords7d > 0
                                  ? `${row.writingWords7d} ${t("teacher.prodWordsShort")}`
                                  : ""}
                                {row.writingWords7d > 0 && row.reviewActions7d > 0
                                  ? " • "
                                  : ""}
                                {row.reviewActions7d > 0
                                  ? `${row.reviewActions7d} ${t("teacher.prodReviewsShort")}`
                                  : ""}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {row.productivityScore7d !== null ? (
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                "text-xs font-extrabold tabular-nums",
                                row.productivityStatus7d === "high"
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : row.productivityStatus7d === "low"
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-[var(--gold-soft-ink)]"
                              )}
                            >
                              {row.productivityScore7d}%
                            </span>
                            <Badge variant={prodVariant} className="text-[10px]">
                              {prodLabel}
                            </Badge>
                          </div>
                        ) : (
                          <Badge variant="muted" className="text-[10px]">
                            {t("teacher.prodStatusNone")}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {row.lastActiveAt ? (
                          <div className="space-y-0.5">
                            <div className="text-xs text-[var(--text-muted)] tabular-nums">
                              {formatDateTime(row.lastActiveAt, locale)}
                            </div>
                            {isInactive && (
                              <Badge variant="warning" className="text-[10px]">
                                {t("teacher.inactiveDaysBadge", {
                                  days: row.inactiveDays ?? 0,
                                })}
                              </Badge>
                            )}
                          </div>
                        ) : (
                          <Badge variant="muted" className="text-[10px]">
                            {t("teacher.neverActive")}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          href={`/teacher/students/${row.studentId}`}
                          className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-2.5 text-xs font-bold text-[var(--soft-accent-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all whitespace-nowrap"
                        >
                          {t("common.view")} <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <GroupAnalyticsCharts
        groupMetrics={data.groupMetrics}
        trend={data.trend}
      />

      <Card>
        <CardHeader>
          <CardTitle className="font-extrabold">
            {t("teacher.needsSupport")}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.needsSupport.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
              {t("common.noData")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nav.students")}</TableHead>
                  <TableHead>{t("student.groupLabel")}</TableHead>
                  <TableHead>{t("teacher.targetBand")}</TableHead>
                  <TableHead>{t("teacher.overallAverage")}</TableHead>
                  <TableHead>{t("teacher.bandGap")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.needsSupport.map((s) => (
                  <TableRow key={s.studentId}>
                    <TableCell>
                      <Link
                        href={`/teacher/students/${s.studentId}`}
                        className="font-bold text-[var(--soft-accent-ink)] hover:underline"
                      >
                        {s.fullName}
                      </Link>
                      <div className="text-xs text-[var(--text-muted)] font-mono">
                        {s.loginId}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs font-medium text-[var(--text-muted)]">
                      {s.groupName}
                    </TableCell>
                    <TableCell className="tabular-nums font-semibold">
                      {s.targetBand.toFixed(1)}
                    </TableCell>
                    <TableCell className="font-extrabold tabular-nums">
                      {s.averageBand.toFixed(1)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="warning" className="tabular-nums font-bold">
                        -{s.gap.toFixed(1)}
                      </Badge>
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
