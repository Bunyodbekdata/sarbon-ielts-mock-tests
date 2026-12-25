import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, ClipboardCheck, Clock } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherStudentDetail } from "@/server/teacher/queries";
import { formatBand, formatDate, formatDateTime } from "@/lib/utils";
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
import {
  BandProgressChart,
  type BandProgressPoint,
} from "@/components/student/BandProgressChart";
import { StudyTimeChart } from "@/components/teacher/StudyTimeChart";
import { StudentProductivityPanel } from "@/components/teacher/StudentProductivityPanel";

export const dynamic = "force-dynamic";

export default async function TeacherStudentDetailPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const { studentId } = await params;

  const data = await getTeacherStudentDetail(user, studentId);
  if (!data) notFound();

  const chartData: BandProgressPoint[] = [...data.results]
    .sort((a, b) => a.dateMs - b.dateMs)
    .slice(-10)
    .map((r) => ({
      label: formatDate(r.dateMs, locale),
      overall: r.overallBand,
      listening: r.listeningBand,
      reading: r.readingBand,
      writing: r.writingBand,
      speaking: r.speakingBand,
    }));

  const st = data.studyTime;
  const catTotal = st
    ? Math.max(
        1,
        st.byCategory.mock +
          st.byCategory.practice +
          st.byCategory.review +
          st.byCategory.general
      )
    : 1;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/teacher/groups"
          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--soft-accent-ink)] mb-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.groups")}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
              {data.student.fullName}
            </h1>
            <p className="text-sm text-[var(--text-muted)] tabular-nums mt-0.5">
              <span className="font-mono">{data.student.loginId}</span> •{" "}
              {data.context.groups.map((g) => g.name).join(", ") || "—"} •{" "}
              {t("teacher.targetShort", {
                band: data.context.targetBand.toFixed(1),
              })}
            </p>
          </div>
          <Badge variant={data.student.status === "active" ? "sage" : "warning"}>
            {t(`status.${data.student.status}`)}
          </Badge>
        </div>
      </div>

      {/* Band Score KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          [t("student.overall"), data.summary.overall],
          [t("modules.listening"), data.summary.listening],
          [t("modules.reading"), data.summary.reading],
          [t("modules.writing"), data.summary.writing],
          [t("modules.speaking"), data.summary.speaking],
        ].map(([label, val]) => (
          <Card key={String(label)}>
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                {label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
                {formatBand(val as number | null)}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Real Productivity, IELTS Parts & Chronological Activity Log */}
      <StudentProductivityPanel report={data.productivity} />

      {/* Study Time & Engagement Analysis */}
      {st && (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-extrabold flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--brand-cta)]" />
                {t("teacher.studentStudyAnalysisTitle")}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {st.lastActiveAt
                  ? `${t("teacher.studyLastActive")}: ${formatDateTime(st.lastActiveAt, locale)}`
                  : t("teacher.neverActive")}
              </p>
            </div>
            {st.completedExams > 0 && (
              <Badge variant="sage" className="tabular-nums">
                {t("teacher.studyAvgExam")}:{" "}
                {formatStudyDuration(st.avgExamSeconds, locale)}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: t("teacher.studyToday"), val: st.todaySeconds },
                { label: t("teacher.studyLast7d"), val: st.weekSeconds },
                { label: t("teacher.studyLast30d"), val: st.monthSeconds },
                { label: t("teacher.studyTotal"), val: st.totalSeconds },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3.5"
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {item.label}
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
                    {formatStudyDuration(item.val, locale)}
                  </div>
                </div>
              ))}
            </div>

            {/* Category Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {[
                {
                  key: "mock",
                  label: t("teacher.studyCatMock"),
                  sec: st.byCategory.mock,
                  color: "bg-[#1D5B45]",
                },
                {
                  key: "practice",
                  label: t("teacher.studyCatPractice"),
                  sec: st.byCategory.practice,
                  color: "bg-[#E0A134]",
                },
                {
                  key: "review",
                  label: t("teacher.studyCatReview"),
                  sec: st.byCategory.review,
                  color: "bg-[#2E7D9B]",
                },
                {
                  key: "general",
                  label: t("teacher.studyCatGeneral"),
                  sec: st.byCategory.general,
                  color: "bg-[#8C9A93]",
                },
              ].map((cat) => (
                <div
                  key={cat.key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-muted)] truncate">
                    <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${cat.color}`} />
                    {cat.label}
                  </span>
                  <span className="font-bold text-[var(--text-ink)] tabular-nums shrink-0">
                    {formatStudyDuration(cat.sec, locale)}
                  </span>
                </div>
              ))}
            </div>

            {st.totalSeconds > 0 && (
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[var(--bg-paper)] border border-[var(--border-subtle)]">
                <div
                  className="bg-[#1D5B45] h-full"
                  style={{ width: `${(st.byCategory.mock / catTotal) * 100}%` }}
                />
                <div
                  className="bg-[#E0A134] h-full"
                  style={{ width: `${(st.byCategory.practice / catTotal) * 100}%` }}
                />
                <div
                  className="bg-[#2E7D9B] h-full"
                  style={{ width: `${(st.byCategory.review / catTotal) * 100}%` }}
                />
                <div
                  className="bg-[#8C9A93] h-full"
                  style={{ width: `${(st.byCategory.general / catTotal) * 100}%` }}
                />
              </div>
            )}

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                {t("teacher.studyDaily14dTitle")}
              </div>
              <StudyTimeChart data={st.dailySeries14d} />
            </div>
          </CardContent>
        </Card>
      )}

      {chartData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="font-extrabold">
              {t("student.bandProgress")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <BandProgressChart data={chartData} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="font-extrabold">
            {t("student.resultsHistory")}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.results.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
              {t("common.noData")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead>{t("student.testName")}</TableHead>
                  <TableHead>{t("teacher.studyTimeSpent")}</TableHead>
                  <TableHead>L</TableHead>
                  <TableHead>R</TableHead>
                  <TableHead>W</TableHead>
                  <TableHead>S</TableHead>
                  <TableHead>{t("student.overall")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.results.map((r) => (
                  <TableRow key={r.attemptId}>
                    <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatDate(r.dateMs, locale)}
                    </TableCell>
                    <TableCell className="font-bold text-[var(--text-ink)]">
                      {r.testTitle}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                      {r.durationSeconds !== null
                        ? formatStudyDuration(r.durationSeconds, locale)
                        : "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatBand(r.listeningBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(r.readingBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(r.writingBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(r.speakingBand)}</TableCell>
                    <TableCell className="font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
                      {formatBand(r.overallBand)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          r.status === "completed" || r.status === "submitted"
                            ? "sage"
                            : "gold"
                        }
                      >
                        {t(`status.${r.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-3 whitespace-nowrap">
                        <Link
                          href={`/teacher/submissions/${r.attemptId}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--soft-accent-ink)] hover:underline"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                          {t("common.view")}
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
    </div>
  );
}
