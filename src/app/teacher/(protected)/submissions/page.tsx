import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardCheck, Download } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import {
  getTeacherGroupsList,
  getTeacherSubmissionsList,
} from "@/server/teacher/queries";
import { formatBand, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function TeacherSubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    module?: string;
    status?: string;
    groupId?: string;
    search?: string;
  }>;
}) {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;

  const [groups, rows] = await Promise.all([
    getTeacherGroupsList(user.id),
    getTeacherSubmissionsList(user.id, sp),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#1F2A26]">
          {t("nav.submissions")}
        </h1>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <form method="GET" className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <Input
              name="search"
              defaultValue={sp.search ?? ""}
              placeholder={t("common.search")}
              className="sm:col-span-2"
            />
            <Select name="module" defaultValue={sp.module ?? "all"}>
              <option value="all">{t("common.all")} Modules</option>
              <option value="writing">{t("modules.writing")}</option>
              <option value="speaking">{t("modules.speaking")}</option>
              <option value="listening">{t("modules.listening")}</option>
              <option value="reading">{t("modules.reading")}</option>
              <option value="full_mock">{t("modules.full_mock")}</option>
            </Select>
            <Select name="status" defaultValue={sp.status ?? "all"}>
              <option value="all">{t("common.all")} Status</option>
              <option value="awaiting_review">{t("status.awaiting_review")}</option>
              <option value="published">{t("teacher.published")}</option>
            </Select>
            <div className="flex gap-2">
              <Select name="groupId" defaultValue={sp.groupId ?? ""}>
                <option value="">{t("common.all")} Groups</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
              <Button type="submit" size="sm">
                {t("common.filter")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {t("nav.submissions")} ({rows.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {rows.length === 0 ? (
            <p className="px-6 py-6 text-sm text-[#5A625E] text-center">
              {t("common.noData")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nav.students")}</TableHead>
                  <TableHead>{t("student.groupLabel")}</TableHead>
                  <TableHead>{t("student.testName")}</TableHead>
                  <TableHead>Band / Raw</TableHead>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.attemptId}>
                    <TableCell>
                      <Link
                        href={`/teacher/students/${row.studentId}`}
                        className="font-medium text-[#1F2A26] hover:text-[#0C3F30] hover:underline"
                      >
                        {row.studentName}
                      </Link>
                      <div className="text-xs text-[#5A625E] font-mono">
                        {row.studentLoginId}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[#5A625E]">
                      {row.groupNames.join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{row.testTitle}</div>
                      <Badge variant="muted" className="mt-0.5">
                        {t(`modules.${row.module}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-bold text-[#0C3F30] tabular-nums whitespace-nowrap">
                      {row.bandScore !== null ? formatBand(row.bandScore) : "—"}
                      {row.rawScore !== null && (
                        <span className="ml-1 text-xs font-normal text-[#5A625E]">
                          ({row.rawScore}/40)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
                      {formatDateTime(row.submittedAt, locale)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.needsReview ? "gold" : "sage"}>
                        {row.needsReview
                          ? t("status.awaiting_review")
                          : t(`status.${row.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-3 whitespace-nowrap">
                        {row.pdfFileId && (
                          <a
                            href={`/api/files/${row.pdfFileId}?download=1`}
                            className="inline-flex items-center gap-1 text-xs text-[#5A625E] hover:text-[#0C3F30]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </a>
                        )}
                        <Link
                          href={`/teacher/submissions/${row.attemptId}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          {row.module === "writing" || row.module === "speaking"
                            ? t("teacher.assessSubmission")
                            : t("common.view")}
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
