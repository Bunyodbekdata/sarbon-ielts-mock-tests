import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getTeacherGroupAnalytics } from "@/server/teacher/queries";
import { cn } from "@/lib/utils";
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
              {t("teacher.studentsByGroup")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
              {data.groups.length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
              {t("teacher.needsSupport")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-[var(--gold-soft-ink)] tabular-nums">
              {data.needsSupport.length}
            </div>
          </CardContent>
        </Card>
      </div>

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
