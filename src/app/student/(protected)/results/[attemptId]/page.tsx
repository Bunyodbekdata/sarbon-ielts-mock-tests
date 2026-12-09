import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getStudentAttemptDetail } from "@/server/student/queries";
import { formatBand, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function StudentResultDetailPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();
  const { attemptId } = await params;

  const detail = await getStudentAttemptDetail(user.id, attemptId);
  if (!detail) {
    notFound();
  }

  const { summary, assessments, criteriaScores } = detail;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/student/results"
          className="text-sm font-medium text-[#0C3F30] hover:underline"
        >
          ← {t("common.back")}
        </Link>
        <a
          href={`/api/results/${summary.attemptId}/pdf`}
          className="inline-flex items-center gap-2 rounded-[10px] bg-[#0C3F30] px-4 py-2 text-sm font-medium text-white hover:bg-[#093226]"
        >
          <Download className="h-4 w-4" />
          {t("student.downloadResultPdf")}
        </a>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Badge variant="sage" className="mb-2">
                {t(`modules.${summary.module}`)}
              </Badge>
              <CardTitle className="text-xl">{summary.testTitle}</CardTitle>
              <p className="text-xs text-[#5A625E] mt-1">
                {formatDateTime(summary.dateMs, locale)}
              </p>
            </div>
            <div className="rounded-xl bg-[#0C3F30] text-white px-5 py-3 text-center">
              <div className="text-[11px] uppercase tracking-wider text-[#E5C873] font-semibold">
                {t("student.overallBand")}
              </div>
              <div className="text-3xl font-bold mt-0.5 tabular-nums">
                {summary.overallBand !== null
                  ? formatBand(summary.overallBand)
                  : t("common.pending")}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#E4E2DA] p-4">
              <div className="text-xs text-[#5A625E]">{t("modules.listening")}</div>
              <div className="min-h-[34px] flex items-center text-2xl font-bold text-[#0C3F30] mt-1 tabular-nums">
                {formatBand(summary.listeningBand)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E4E2DA] p-4">
              <div className="text-xs text-[#5A625E]">{t("modules.reading")}</div>
              <div className="min-h-[34px] flex items-center text-2xl font-bold text-[#0C3F30] mt-1 tabular-nums">
                {formatBand(summary.readingBand)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E4E2DA] p-4">
              <div className="text-xs text-[#5A625E]">{t("modules.writing")}</div>
              <div className="min-h-[34px] flex items-center text-2xl font-bold text-[#0C3F30] mt-1 tabular-nums">
                {summary.waitingModules.includes("writing") ? (
                  <Badge variant="gold">{t("common.waitingForReview")}</Badge>
                ) : (
                  formatBand(summary.writingBand)
                )}
              </div>
            </div>
            <div className="rounded-xl border border-[#E4E2DA] p-4">
              <div className="text-xs text-[#5A625E]">{t("modules.speaking")}</div>
              <div className="min-h-[34px] flex items-center text-2xl font-bold text-[#0C3F30] mt-1 tabular-nums">
                {summary.speakingOmitted ? (
                  <Badge variant="muted">{t("common.comingSoon")}</Badge>
                ) : summary.waitingModules.includes("speaking") ? (
                  <Badge variant="gold">{t("common.waitingForReview")}</Badge>
                ) : (
                  formatBand(summary.speakingBand)
                )}
              </div>
            </div>
          </div>

          {summary.rawScore !== null && (
            <div className="mt-4 text-sm text-[#5A625E] tabular-nums">
              <strong className="text-[#1F2A26]">
                {t("student.rawScore", {
                  raw: summary.rawScore,
                  total: summary.rawScoreTotal ?? 40,
                })}
              </strong>
            </div>
          )}
        </CardContent>
      </Card>

      {assessments.map((ar) => {
        const myCriteria = criteriaScores.filter(
          (c) => c.assessmentId === ar.id
        );
        const task1Criteria = myCriteria.filter((c) => c.taskNumber === 1);
        const task2Criteria = myCriteria.filter((c) => c.taskNumber === 2);
        const ungroupedCriteria = myCriteria.filter((c) => c.taskNumber === null);
        const hasTaskGroups = task1Criteria.length > 0 || task2Criteria.length > 0;

        return (
          <Card key={ar.id}>
            <CardHeader>
              <CardTitle>
                {t("student.assessmentTitle", {
                  module: t(`modules.${ar.module}`),
                  band: formatBand(ar.band),
                })}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {hasTaskGroups ? (
                <div className="space-y-4">
                  {[
                    { num: 1, items: task1Criteria },
                    { num: 2, items: task2Criteria },
                  ]
                    .filter((g) => g.items.length > 0)
                    .map((group) => (
                      <div key={group.num} className="space-y-2">
                        <div className="text-xs font-bold uppercase tracking-wider text-[#0C3F30]">
                          {t("student.taskHeading", { number: group.num })}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {group.items.map((c, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 rounded-lg bg-[#F5F4EF] px-3.5 py-2.5 text-sm"
                            >
                              <span>{locale === "uz" ? c.nameUz : c.nameEn}</span>
                              <span className="font-bold text-[#0C3F30] tabular-nums shrink-0">
                                {c.score.toFixed(1)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              ) : null}

              {ungroupedCriteria.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ungroupedCriteria.map((c, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#F5F4EF] px-3.5 py-2.5 text-sm"
                    >
                      <span>{locale === "uz" ? c.nameUz : c.nameEn}</span>
                      <span className="font-bold text-[#0C3F30] tabular-nums shrink-0">
                        {c.score.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {ar.comments && (
                <div>
                  <div className="text-xs font-semibold uppercase text-[#5A625E] mb-1">
                    {t("teacher.comments")}
                  </div>
                  <p className="text-sm text-[#1F2A26] whitespace-pre-wrap">
                    {ar.comments}
                  </p>
                </div>
              )}
              {ar.strengths && (
                <div>
                  <div className="text-xs font-semibold uppercase text-[#5A625E] mb-1">
                    {t("teacher.strengths")}
                  </div>
                  <p className="text-sm text-[#1F2A26] whitespace-pre-wrap">
                    {ar.strengths}
                  </p>
                </div>
              )}
              {ar.improvements && (
                <div>
                  <div className="text-xs font-semibold uppercase text-[#5A625E] mb-1">
                    {t("teacher.improvements")}
                  </div>
                  <p className="text-sm text-[#1F2A26] whitespace-pre-wrap">
                    {ar.improvements}
                  </p>
                </div>
              )}
              {ar.checkedPdfFileId && (
                <a
                  href={`/api/files/${ar.checkedPdfFileId}`}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#0C3F30] hover:underline"
                >
                  <Download className="h-4 w-4" />
                  {t("student.downloadCheckedPdf")}
                </a>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
