import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, ClipboardCheck } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherStudentDetail } from "@/server/teacher/queries";
import { formatBand, formatDate } from "@/lib/utils";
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

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/teacher/groups"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7570] hover:text-[#0C3F30] mb-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.groups")}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#1F2A26]">
              {data.student.fullName}
            </h1>
            <p className="text-sm text-[#6B7570] tabular-nums">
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
              <CardTitle className="text-xs text-[#6B7570] uppercase">
                {label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#0C3F30] tabular-nums">
                {formatBand(val as number | null)}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {chartData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("student.bandProgress")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BandProgressChart data={chartData} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("student.resultsHistory")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.results.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[#6B7570]">{t("common.noData")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead>{t("student.testName")}</TableHead>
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
                    <TableCell className="text-xs text-[#6B7570] whitespace-nowrap tabular-nums">
                      {formatDate(r.dateMs, locale)}
                    </TableCell>
                    <TableCell className="font-medium">{r.testTitle}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(r.listeningBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(r.readingBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(r.writingBand)}</TableCell>
                    <TableCell className="tabular-nums">{formatBand(r.speakingBand)}</TableCell>
                    <TableCell className="font-bold text-[#0C3F30] tabular-nums">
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
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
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
