import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getStudentAttemptDetail } from "@/server/student/queries";
import { getReadingAttemptReview } from "@/server/student/reading-review";
import { getListeningAttemptReview } from "@/server/student/listening-review";
import { formatBand, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ResultReviewTabs } from "@/components/student/ResultReviewTabs";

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

  const [detail, readingReview, listeningReview] = await Promise.all([
    getStudentAttemptDetail(user.id, attemptId),
    getReadingAttemptReview(attemptId, user.id),
    getListeningAttemptReview(attemptId, user.id),
  ]);
  if (!detail) {
    notFound();
  }

  const { summary, assessments, criteriaScores } = detail;
  const hasInteractiveReview = Boolean(readingReview || listeningReview);

  return (
    <div
      className={`space-y-6 mx-auto ${hasInteractiveReview ? "max-w-7xl" : "max-w-4xl"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/student/results"
          className="text-sm font-bold text-[var(--soft-accent-ink)] hover:underline"
        >
          ← {t("common.back")}
        </Link>
        <a
          href={`/api/results/${summary.attemptId}/pdf`}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[3px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-primary-text)] hover:opacity-95 active:translate-y-[1px] transition-all"
        >
          <Download className="h-4 w-4" />
          {t("student.downloadResultPdf")}
        </a>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="sage" className="mb-2">
                {t(`modules.${summary.module}`)}
              </Badge>
              <CardTitle className="text-xl font-extrabold text-[var(--text-ink)]">
                {summary.testTitle}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {formatDateTime(summary.dateMs, locale)}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)] border-2 border-[var(--brand-primary-lip)] px-5 py-3 text-center">
              <div className="text-[11px] uppercase tracking-wider text-[var(--brand-cta)] font-extrabold">
                {t("student.overallBand")}
              </div>
              <div className="text-3xl font-extrabold mt-0.5 tabular-nums">
                {summary.overallBand !== null
                  ? formatBand(summary.overallBand)
                  : t("common.pending")}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
              <div className="text-xs font-bold text-[var(--text-muted)]">
                {t("modules.listening")}
              </div>
              <div className="min-h-[34px] flex items-center text-2xl font-extrabold text-[var(--soft-accent-ink)] mt-1 tabular-nums">
                {formatBand(summary.listeningBand)}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
              <div className="text-xs font-bold text-[var(--text-muted)]">
                {t("modules.reading")}
              </div>
              <div className="min-h-[34px] flex items-center text-2xl font-extrabold text-[var(--soft-accent-ink)] mt-1 tabular-nums">
                {formatBand(summary.readingBand)}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
              <div className="text-xs font-bold text-[var(--text-muted)]">
                {t("modules.writing")}
              </div>
              <div className="min-h-[34px] flex items-center text-2xl font-extrabold text-[var(--soft-accent-ink)] mt-1 tabular-nums">
                {summary.waitingModules.includes("writing") ? (
                  <Badge variant="gold">{t("common.waitingForReview")}</Badge>
                ) : (
                  formatBand(summary.writingBand)
                )}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
              <div className="text-xs font-bold text-[var(--text-muted)]">
                {t("modules.speaking")}
              </div>
              <div className="min-h-[34px] flex items-center text-2xl font-extrabold text-[var(--soft-accent-ink)] mt-1 tabular-nums">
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
            <div className="mt-4 text-sm text-[var(--text-muted)] tabular-nums">
              <strong className="text-[var(--text-ink)]">
                {t("student.rawScore", {
                  raw: summary.rawScore,
                  total: summary.rawScoreTotal ?? 40,
                })}
              </strong>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Split-Screen Listening & Reading Detailed Answer Review */}
      {hasInteractiveReview && (
        <ResultReviewTabs
          listeningReview={listeningReview}
          readingReview={readingReview}
        />
      )}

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
                        <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--soft-accent-ink)]">
                          {t("student.taskHeading", { number: group.num })}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {group.items.map((c, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-paper)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-sm"
                            >
                              <span>{locale === "uz" ? c.nameUz : c.nameEn}</span>
                              <span className="font-extrabold text-[var(--soft-accent-ink)] tabular-nums shrink-0">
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
                      className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-paper)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-sm"
                    >
                      <span>{locale === "uz" ? c.nameUz : c.nameEn}</span>
                      <span className="font-extrabold text-[var(--soft-accent-ink)] tabular-nums shrink-0">
                        {c.score.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {ar.comments && (
                <div>
                  <div className="text-xs font-bold uppercase text-[var(--text-muted)] mb-1">
                    {t("teacher.comments")}
                  </div>
                  <p className="text-sm text-[var(--text-ink)] whitespace-pre-wrap">
                    {ar.comments}
                  </p>
                </div>
              )}
              {ar.strengths && (
                <div>
                  <div className="text-xs font-bold uppercase text-[var(--text-muted)] mb-1">
                    {t("teacher.strengths")}
                  </div>
                  <p className="text-sm text-[var(--text-ink)] whitespace-pre-wrap">
                    {ar.strengths}
                  </p>
                </div>
              )}
              {ar.improvements && (
                <div>
                  <div className="text-xs font-bold uppercase text-[var(--text-muted)] mb-1">
                    {t("teacher.improvements")}
                  </div>
                  <p className="text-sm text-[var(--text-ink)] whitespace-pre-wrap">
                    {ar.improvements}
                  </p>
                </div>
              )}
              {ar.checkedPdfFileId && (
                <a
                  href={`/api/files/${ar.checkedPdfFileId}`}
                  className="inline-flex items-center gap-2 text-sm font-bold text-[var(--soft-accent-ink)] hover:underline"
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
