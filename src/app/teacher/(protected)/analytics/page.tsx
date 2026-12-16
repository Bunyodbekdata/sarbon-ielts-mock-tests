import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getTeacherGroupAnalytics } from "@/server/teacher/queries";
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
        <h1 className="text-2xl font-bold text-[#1F2A26]">
          {t("nav.analytics")}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/teacher/analytics"
            className={`rounded-[10px] px-3 py-1.5 text-xs font-medium border ${
              !groupId
                ? "bg-[#0C3F30] text-white border-[#0C3F30]"
                : "bg-white text-[#1F2A26] border-[#E4E2DA]"
            }`}
          >
            {t("common.all")}
          </Link>
          {data.groups.map((g) => (
            <Link
              key={g.id}
              href={`/teacher/analytics?groupId=${g.id}`}
              className={`rounded-[10px] px-3 py-1.5 text-xs font-medium border ${
                groupId === g.id
                  ? "bg-[#0C3F30] text-white border-[#0C3F30]"
                  : "bg-white text-[#1F2A26] border-[#E4E2DA]"
              }`}
            >
              {g.name}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-[#5A625E] uppercase">
              {t("teacher.completionRate")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#0C3F30]">
              {data.completionRate}%
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-[#5A625E] uppercase">
              {t("teacher.studentsByGroup")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#0C3F30]">
              {data.groups.length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-[#5A625E] uppercase">
              {t("teacher.needsSupport")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#8A6D1F]">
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
          <CardTitle>{t("teacher.needsSupport")}</CardTitle>
        </CardHeader>
        <CardContent>
          {data.needsSupport.length === 0 ? (
            <p className="text-sm text-[#5A625E]">{t("common.noData")}</p>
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
                        className="font-medium text-[#0C3F30] hover:underline"
                      >
                        {s.fullName}
                      </Link>
                      <div className="text-xs text-[#5A625E] font-mono">
                        {s.loginId}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[#5A625E]">
                      {s.groupName}
                    </TableCell>
                    <TableCell>{s.targetBand.toFixed(1)}</TableCell>
                    <TableCell className="font-bold">{s.averageBand.toFixed(1)}</TableCell>
                    <TableCell>
                      <Badge variant="warning">-{s.gap.toFixed(1)}</Badge>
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
