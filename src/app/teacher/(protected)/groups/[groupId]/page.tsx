import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, ArrowRight, CalendarClock } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherGroupDetail } from "@/server/teacher/queries";
import { formatBand, formatDateTime } from "@/lib/utils";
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

export const dynamic = "force-dynamic";

export default async function TeacherGroupDetailPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const { groupId } = await params;

  const data = await getTeacherGroupDetail(user, groupId);
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/teacher/groups"
            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--soft-accent-ink)] mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.groups")}
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
            {data.group.name}
          </h1>
          <p className="text-sm font-medium text-[var(--text-muted)] mt-0.5">
            {data.group.level} •{" "}
            {t("teacher.studentsInline", { count: data.students.length })}
          </p>
        </div>
        <Link
          href="/teacher/assignments"
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[4px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
        >
          <CalendarClock className="h-4 w-4" />
          {t("teacher.assignTest")}
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-extrabold">
            {t("nav.students")} ({data.students.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.students.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
              {t("common.noData")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nav.students")}</TableHead>
                  <TableHead>ID</TableHead>
                  <TableHead>{t("teacher.targetBand")}</TableHead>
                  <TableHead>L</TableHead>
                  <TableHead>R</TableHead>
                  <TableHead>W</TableHead>
                  <TableHead>S</TableHead>
                  <TableHead>{t("student.overall")}</TableHead>
                  <TableHead>{t("teacher.studyLast7d")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.students.map((s) => (
                  <TableRow key={s.studentId}>
                    <TableCell className="font-bold text-[var(--text-ink)]">
                      {s.fullName}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-[var(--text-muted)]">
                      {s.loginId}
                    </TableCell>
                    <TableCell className="tabular-nums font-semibold">
                      {s.targetBand.toFixed(1)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatBand(s.listeningBand)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatBand(s.readingBand)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatBand(s.writingBand)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatBand(s.speakingBand)}
                    </TableCell>
                    <TableCell className="font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
                      {formatBand(s.overallBand)}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs font-bold text-[var(--text-ink)] whitespace-nowrap">
                      {formatStudyDuration(s.weekStudySeconds, locale)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/teacher/students/${s.studentId}`}
                        className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-3 text-xs font-bold text-[var(--soft-accent-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all whitespace-nowrap"
                      >
                        {t("common.view")} <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-extrabold">
            {t("nav.assignments")} ({data.assignments.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.assignments.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
              {t("common.noData")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("student.testName")}</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>{t("student.opensAt")}</TableHead>
                  <TableHead>{t("student.closesAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.assignments.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-bold text-[var(--text-ink)]">
                      {a.testTitle}
                    </TableCell>
                    <TableCell>
                      <Badge variant="sage">{t(`modules.${a.module}`)}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatDateTime(a.opensAt, locale)}
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatDateTime(a.closesAt, locale)}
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
