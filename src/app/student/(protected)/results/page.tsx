import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FileText, Download } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { finalizeExpiredForStudent } from "@/server/exam/engine";
import { getStudentResultsList } from "@/server/student/queries";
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

export const dynamic = "force-dynamic";

export default async function StudentResultsPage() {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();
  await finalizeExpiredForStudent(user.id);
  const results = await getStudentResultsList(user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2A26]">{t("nav.results")}</h1>
        <p className="text-sm text-[#5A625E] mt-1">
          {t("student.resultsHistory")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("student.resultsHistory")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {results.length === 0 ? (
            <p className="px-6 py-6 text-sm text-[#5A625E]">
              {t("student.noExamsYet")}
            </p>
          ) : (
            <>
              {/* Mobile stacked card list */}
              <div className="md:hidden divide-y divide-[#E4E2DA]">
                {results.map((row) => (
                  <div key={row.attemptId} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-[#1F2A26] leading-snug">
                          {row.testTitle}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#5A625E] tabular-nums">
                          {formatDate(row.dateMs, locale)}
                          {row.isPractice && (
                            <Badge variant="sage">
                              {t("student.practiceLabel")}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant={
                          row.status === "completed" || row.status === "submitted"
                            ? "sage"
                            : "gold"
                        }
                      >
                        {t(`status.${row.status}`)}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#E4E2DA] bg-[#F5F4EF] px-2 py-1 text-[#1F2A26]">
                        <span className="font-semibold text-[#5A625E]">L</span>
                        {formatBand(row.listeningBand)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#E4E2DA] bg-[#F5F4EF] px-2 py-1 text-[#1F2A26]">
                        <span className="font-semibold text-[#5A625E]">R</span>
                        {formatBand(row.readingBand)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#E4E2DA] bg-[#F5F4EF] px-2 py-1 text-[#1F2A26]">
                        <span className="font-semibold text-[#5A625E]">W</span>
                        {row.waitingModules.includes("writing")
                          ? t("common.pending")
                          : formatBand(row.writingBand)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#E4E2DA] bg-[#F5F4EF] px-2 py-1 text-[#1F2A26]">
                        <span className="font-semibold text-[#5A625E]">S</span>
                        {row.waitingModules.includes("speaking")
                          ? t("common.pending")
                          : formatBand(row.speakingBand)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#0C3F30] px-2.5 py-1 font-bold text-white">
                        <span className="text-[#E5C873]">{t("student.overall")}</span>
                        {row.overallBand !== null
                          ? formatBand(row.overallBand)
                          : t("common.pending")}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Link
                        href={`/student/results/${row.attemptId}`}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E4E2DA] bg-white px-3 text-xs font-semibold text-[#0C3F30] hover:bg-[#F5F4EF] whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        {t("student.viewDetails")}
                      </Link>
                      <a
                        href={`/api/results/${row.attemptId}/pdf`}
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#E8D59C] bg-[#FBF3DC] px-3.5 text-xs font-semibold text-[#7D6117] hover:bg-[#F5E7BC] whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        PDF
                      </a>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop rich table */}
              <div className="hidden md:block">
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
                    {results.map((row) => (
                      <TableRow key={row.attemptId}>
                        <TableCell className="whitespace-nowrap text-xs text-[#5A625E] tabular-nums">
                          {formatDate(row.dateMs, locale)}
                        </TableCell>
                        <TableCell className="font-medium">
                          {row.testTitle}
                          {row.isPractice && (
                            <Badge variant="sage" className="ml-2 align-middle">
                              {t("student.practiceLabel")}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="tabular-nums">{formatBand(row.listeningBand)}</TableCell>
                        <TableCell className="tabular-nums">{formatBand(row.readingBand)}</TableCell>
                        <TableCell className="tabular-nums">
                          {row.waitingModules.includes("writing") ? (
                            <Badge variant="gold">{t("common.pending")}</Badge>
                          ) : (
                            formatBand(row.writingBand)
                          )}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {row.waitingModules.includes("speaking") ? (
                            <Badge variant="gold">{t("common.pending")}</Badge>
                          ) : (
                            formatBand(row.speakingBand)
                          )}
                        </TableCell>
                        <TableCell className="font-bold text-[#0C3F30] tabular-nums">
                          {row.overallBand !== null
                            ? formatBand(row.overallBand)
                            : t("common.pending")}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              row.status === "completed" || row.status === "submitted"
                                ? "sage"
                                : "gold"
                            }
                          >
                            {t(`status.${row.status}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-3 whitespace-nowrap">
                            <Link
                              href={`/student/results/${row.attemptId}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0" />
                              {t("student.viewDetails")}
                            </Link>
                            <a
                              href={`/api/results/${row.attemptId}/pdf`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#7D6117] hover:underline"
                            >
                              <Download className="h-3.5 w-3.5 shrink-0" />
                              PDF
                            </a>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
