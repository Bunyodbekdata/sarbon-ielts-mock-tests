import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherGroupDetail } from "@/server/teacher/queries";
import { formatBand, formatDateTime } from "@/lib/utils";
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
            className="inline-flex items-center gap-1 text-xs font-medium text-[#5A625E] hover:text-[#0C3F30] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.groups")}
          </Link>
          <h1 className="text-2xl font-bold text-[#1F2A26]">{data.group.name}</h1>
          <p className="text-sm text-[#5A625E]">
            {data.group.level} •{" "}
            {t("teacher.studentsInline", { count: data.students.length })}
          </p>
        </div>
        <Link
          href="/teacher/assignments"
          className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-[#0C3F30] px-4 text-sm font-medium text-white hover:bg-[#093226] whitespace-nowrap"
        >
          {t("teacher.assignTest")}
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("nav.students")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.students.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[#5A625E]">{t("common.noData")}</p>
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
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.students.map((s) => (
                  <TableRow key={s.studentId}>
                    <TableCell className="font-medium text-[#1F2A26]">
                      {s.fullName}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-[#5A625E]">
                      {s.loginId}
                    </TableCell>
                    <TableCell className="tabular-nums">{s.targetBand.toFixed(1)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(s.listeningBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(s.readingBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(s.writingBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(s.speakingBand)}</TableCell>
                    <TableCell className="font-bold text-[#0C3F30] tabular-nums">
                      {formatBand(s.overallBand)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/teacher/students/${s.studentId}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline whitespace-nowrap"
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
          <CardTitle>{t("nav.assignments")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.assignments.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[#5A625E]">{t("common.noData")}</p>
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
                    <TableCell className="font-medium">{a.testTitle}</TableCell>
                    <TableCell>
                      <Badge variant="sage">{t(`modules.${a.module}`)}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
                      {formatDateTime(a.opensAt, locale)}
                    </TableCell>
                    <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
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
