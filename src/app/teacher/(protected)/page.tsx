import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowRight,
  Award,
  BookOpen,
  ClipboardCheck,
  Download,
  Layers,
  Mic,
  PenTool,
  Users,
} from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherDashboardData } from "@/server/teacher/queries";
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
  const data = await getTeacherDashboardData(user.id);

  const kpis = [
    {
      label: t("teacher.totalStudents"),
      value: String(data.stats.totalStudents),
      icon: Users,
      accentGold: false,
    },
    {
      label: t("teacher.studentsByGroup"),
      value: String(data.stats.groupCount),
      icon: Layers,
      accentGold: false,
    },
    {
      label: t("teacher.writingToMark"),
      value: String(data.stats.writingToMark),
      icon: PenTool,
      accentGold: data.stats.writingToMark > 0,
    },
    {
      label: t("teacher.speakingToMark"),
      value: String(data.stats.speakingToMark),
      icon: Mic,
      accentGold: data.stats.speakingToMark > 0,
    },
    {
      label: t("teacher.groupAverageBand"),
      value: formatBand(data.stats.groupAverageBand),
      icon: Award,
      accentGold: false,
    },
    {
      label: t("teacher.testsUploaded"),
      value: String(data.stats.testsUploaded),
      icon: BookOpen,
      accentGold: false,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2A26] tracking-tight">
            {t("nav.dashboard")} — {user.fullName}
          </h1>
          <p className="text-sm text-[#5A625E] mt-0.5 font-mono">{user.loginId}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/teacher/tests/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-[#0C3F30] px-4 text-sm font-medium text-white hover:bg-[#093226] whitespace-nowrap"
          >
            {t("teacher.uploadNewTest")}
          </Link>
          <Link
            href="/teacher/assignments"
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#E4E2DA] bg-white px-4 text-sm font-medium text-[#1F2A26] hover:bg-[#F5F4EF] whitespace-nowrap"
          >
            {t("teacher.assignTest")}
          </Link>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-3">
                <CardTitle className="text-xs font-semibold text-[#5A625E] uppercase tracking-wider leading-snug">
                  {kpi.label}
                </CardTitle>
                <div
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                    kpi.accentGold
                      ? "bg-[#FBF3DC] text-[#7D6117]"
                      : "bg-[#DCEAE0]/60 text-[#0C3F30]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-[#0C3F30] tabular-nums">
                  {kpi.value}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Waiting for Your Review Queue */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>{t("teacher.waitingForYourReview")}</CardTitle>
          <Link
            href="/teacher/submissions?status=awaiting_review"
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
          >
            {t("common.view")} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.pendingQueue.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[#5A625E]">
              {t("teacher.noPendingSubmissions")}
            </p>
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
                        className="font-medium text-[#1F2A26] hover:text-[#0C3F30] hover:underline"
                      >
                        {item.studentName}
                      </Link>
                      <div className="text-xs text-[#5A625E] font-mono">
                        {item.studentLoginId}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[#5A625E]">
                      {item.groupNames.join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{item.testTitle}</div>
                      <Badge variant="sage" className="mt-0.5">
                        {t(`modules.${item.module}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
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
                      <div className="inline-flex items-center justify-end gap-3 whitespace-nowrap">
                        {item.pdfFileId && (
                          <a
                            href={`/api/files/${item.pdfFileId}?download=1`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#5A625E] hover:text-[#0C3F30]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </a>
                        )}
                        <Link
                          href={`/teacher/submissions/${item.attemptId}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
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

      {/* Assigned Groups + Students Needing Support */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>{t("nav.groups")}</CardTitle>
            <Link
              href="/teacher/groups"
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
            >
              {t("common.view")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.groups.length === 0 ? (
              <p className="text-sm text-[#5A625E]">{t("common.noData")}</p>
            ) : (
              data.groups.map((grp) => (
                <Link
                  key={grp.id}
                  href={`/teacher/groups/${grp.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E2DA] p-3.5 hover:bg-[#F5F4EF]/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 shrink-0 rounded-lg bg-[#DCEAE0] text-[#0C3F30] flex items-center justify-center">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#1F2A26] truncate">
                        {grp.name}
                      </div>
                      <div className="text-xs text-[#5A625E] truncate">
                        {grp.level} •{" "}
                        {t("teacher.studentsInline", { count: grp.studentCount })}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-bold text-[#0C3F30] tabular-nums">
                      {formatBand(grp.averageBand)}
                    </div>
                    <div className="text-[11px] text-[#5A625E]">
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
            <CardTitle>{t("teacher.needsSupport")}</CardTitle>
            <Link
              href="/teacher/analytics"
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
            >
              {t("nav.analytics")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.needsSupport.length === 0 ? (
              <p className="text-sm text-[#5A625E]">{t("common.noData")}</p>
            ) : (
              data.needsSupport.map((s) => (
                <Link
                  key={s.studentId}
                  href={`/teacher/students/${s.studentId}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E2DA] p-3.5 hover:bg-[#F5F4EF]/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 shrink-0 rounded-lg bg-[#FEF3C7] text-[#92400E] flex items-center justify-center">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#1F2A26] truncate">
                        {s.fullName}
                      </div>
                      <div className="text-xs text-[#5A625E] truncate tabular-nums">
                        {s.groupName} •{" "}
                        {t("teacher.targetShort", {
                          band: s.targetBand.toFixed(1),
                        })}
                      </div>
                    </div>
                  </div>
                  <Badge variant="warning" className="tabular-nums">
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
