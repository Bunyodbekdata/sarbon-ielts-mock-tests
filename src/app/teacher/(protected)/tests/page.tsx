import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Eye, Plus } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherTestsList } from "@/server/teacher/queries";
import { formatDate } from "@/lib/utils";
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
import { TestStatusActions } from "@/components/teacher/TestStatusActions";

export const dynamic = "force-dynamic";

function formatSourceLabel(source: string): string {
  const s = source.trim().toLowerCase();
  if (s === "cambridge_19" || s === "cambridge-19") return "Cambridge 19";
  if (s === "sarbon") return "Sarbon";
  if (s === "custom") return "Custom";
  return source
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default async function TeacherTestsPage() {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const testsList = await getTeacherTestsList(user);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#1F2A26]">{t("nav.tests")}</h1>
        <Link
          href="/teacher/tests/new"
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0C3F30] px-4 py-2 text-sm font-medium text-white hover:bg-[#093226]"
        >
          <Plus className="h-4 w-4" />
          {t("teacher.uploadNewTest")}
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {t("nav.testBank")} ({testsList.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {testsList.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[#6B7570]">{t("common.noData")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("student.testName")}</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>{t("student.duration")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {testsList.map((item) => {
                  const isOwner = item.createdBy === user.id;
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="font-medium text-[#1F2A26]">
                          {item.title}
                        </div>
                        <div className="mt-1">
                          <Badge variant="muted">
                            {formatSourceLabel(item.source)}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="sage">{t(`modules.${item.module}`)}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-[#6B7570] whitespace-nowrap tabular-nums">
                        {Math.round(item.durationSeconds / 60)} {t("common.minutes")}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            item.status === "published"
                              ? "sage"
                              : item.status === "draft"
                                ? "gold"
                                : "muted"
                          }
                        >
                          {t(`status.${item.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-[#6B7570] whitespace-nowrap tabular-nums">
                        {formatDate(item.updatedAt, locale)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-3 whitespace-nowrap">
                          <Link
                            href={`/teacher/tests/${item.id}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
                          >
                            <Eye className="h-3.5 w-3.5 shrink-0" />
                            {t("common.view")}
                          </Link>
                          {isOwner && (
                            <TestStatusActions
                              testId={item.id}
                              status={item.status}
                              canEdit={isOwner}
                              attemptCount={1}
                            />
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
