import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, CheckCircle2, Download, ShieldAlert, XCircle } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getSubmissionAssessmentData } from "@/server/teacher/queries";
import { formatBand, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AssessmentForm } from "@/components/teacher/AssessmentForm";

export const dynamic = "force-dynamic";

export default async function TeacherSubmissionDetailPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const { attemptId } = await params;

  const data = await getSubmissionAssessmentData(user, attemptId);
  if (!data) notFound();

  const {
    attempt,
    test,
    student,
    studentContext,
    sections,
    writingRows,
    recordingRows,
    existingAssessment,
    existingScores,
    criteria,
    events,
    objectiveItems,
    childAttempts,
    scoringConfig,
  } = data;

  const initialScores: Record<string, number> = {};
  for (const s of existingScores) {
    initialScores[s.criterionId] = s.score;
  }

  const writingPdfId = writingRows.find((w) => w.pdfFileId)?.pdfFileId ?? null;
  const secMap = new Map(sections.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/teacher/submissions"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7570] hover:text-[#0C3F30] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.submissions")}
          </Link>
          <h1 className="text-2xl font-bold text-[#1F2A26]">
            {test.title}
          </h1>
          <p className="text-sm text-[#6B7570] mt-0.5">
            <Link
              href={`/teacher/students/${student.id}`}
              className="font-semibold text-[#0C3F30] hover:underline"
            >
              {student.fullName}
            </Link>{" "}
            (<span className="font-mono">{student.loginId}</span>) •{" "}
            {studentContext.groups.map((g) => g.name).join(", ") || "—"} •{" "}
            {formatDateTime(attempt.submittedAt ?? attempt.updatedAt, locale)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {writingPdfId && (
            <a
              href={`/api/files/${writingPdfId}?download=1`}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E4E2DA] bg-white px-3.5 py-2 text-sm font-medium text-[#0C3F30] hover:bg-[#F5F4EF]"
            >
              <Download className="h-4 w-4" />
              {t("teacher.downloadWritingPdf")}
            </a>
          )}
          <a
            href={`/api/results/${attempt.id}/pdf`}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0C3F30] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#093226]"
          >
            <Download className="h-4 w-4" />
            {t("student.downloadResultPdf")}
          </a>
        </div>
      </div>

      {/* Writing Submissions View */}
      {test.module === "writing" && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-[#1F2A26]">
            {t("teacher.writingTasks")}
          </h2>
          {sections.map((sec, idx) => {
            const sub = writingRows.find((w) => w.sectionId === sec.id);
            let parsedContent: { prompt?: string; imageFileId?: string | null } = {};
            try {
              parsedContent = JSON.parse(sec.contentJson || "{}");
            } catch {}
            return (
              <Card key={sec.id}>
                <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-[#E4E2DA] pb-3">
                  <div>
                    <CardTitle>{sec.title}</CardTitle>
                    <p className="text-xs text-[#6B7570] mt-0.5">
                      Min words: {sec.minWords ?? (idx === 0 ? 150 : 250)}
                    </p>
                  </div>
                  <Badge variant="sage">{sub?.wordCount ?? 0} words</Badge>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  <div className="rounded-xl bg-[#F5F4EF] p-3.5 text-sm text-[#1F2A26] whitespace-pre-wrap">
                    {parsedContent.prompt ?? ""}
                  </div>
                  {parsedContent.imageFileId && (
                    <div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/files/${parsedContent.imageFileId}`}
                        alt={sec.title}
                        className="max-h-72 rounded-xl border border-[#E4E2DA]"
                      />
                    </div>
                  )}
                  <div className="rounded-xl border border-[#E4E2DA] bg-white p-4 text-sm leading-relaxed text-[#1F2A26] whitespace-pre-wrap">
                    {sub?.responseText?.trim() || "(No response submitted)"}
                  </div>
                </CardContent>
              </Card>
            );
          })}

          <AssessmentForm
            attemptId={attempt.id}
            module="writing"
            locale={locale}
            criteria={criteria}
            initialScores={initialScores}
            initialStatus={existingAssessment?.status ?? "none"}
            initialComments={existingAssessment?.comments ?? ""}
            initialStrengths={existingAssessment?.strengths ?? ""}
            initialImprovements={existingAssessment?.improvements ?? ""}
            initialOverrideReason={existingAssessment?.overrideReason ?? ""}
            initialBand={existingAssessment?.band ?? null}
            initialCheckedPdfFileId={existingAssessment?.checkedPdfFileId ?? null}
            scoringConfig={scoringConfig}
          />
        </div>
      )}

      {/* Speaking Submissions View */}
      {test.module === "speaking" && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-[#1F2A26]">
            {t("teacher.speakingRecordings")}
          </h2>
          {recordingRows.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-[#6B7570]">
                No Speaking recordings uploaded for this attempt.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {recordingRows.map((rec, idx) => {
                const sec = secMap.get(rec.sectionId);
                return (
                  <Card key={rec.id}>
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-[#1F2A26]">
                          {sec?.title ?? "Speaking Part"} — Question {rec.questionIndex + 1}
                        </div>
                        <div className="text-xs text-[#6B7570] mt-0.5">
                          Recording #{idx + 1} • {(rec.size / 1024).toFixed(1)} KB
                          {rec.durationMs ? ` • ${Math.round(rec.durationMs / 1000)}s` : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <audio controls preload="metadata" src={`/api/files/${rec.fileId}`} />
                        <a
                          href={`/api/files/${rec.fileId}?download=1`}
                          className="inline-flex items-center gap-1 rounded-[10px] border border-[#E4E2DA] px-3 py-1.5 text-xs font-medium text-[#0C3F30] hover:bg-[#F5F4EF]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {t("teacher.downloadAudio")}
                        </a>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          <AssessmentForm
            attemptId={attempt.id}
            module="speaking"
            locale={locale}
            criteria={criteria}
            initialScores={initialScores}
            initialStatus={existingAssessment?.status ?? "none"}
            initialComments={existingAssessment?.comments ?? ""}
            initialStrengths={existingAssessment?.strengths ?? ""}
            initialImprovements={existingAssessment?.improvements ?? ""}
            initialOverrideReason={existingAssessment?.overrideReason ?? ""}
            initialBand={existingAssessment?.band ?? null}
            initialCheckedPdfFileId={existingAssessment?.checkedPdfFileId ?? null}
            scoringConfig={scoringConfig}
          />
        </div>
      )}

      {/* Objective Listening / Reading Review */}
      {(test.module === "listening" || test.module === "reading") && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              Raw Score: {attempt.rawScore ?? 0} / {objectiveItems.length} • Band{" "}
              {formatBand(attempt.bandScore)}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {objectiveItems.map((item) => (
              <div
                key={item.number}
                className="flex items-start justify-between gap-2 rounded-xl border border-[#E4E2DA] p-3 text-sm"
              >
                <div>
                  <span className="font-bold text-[#0C3F30] mr-2">Q{item.number}</span>
                  <span className="text-[#1F2A26]">
                    {item.studentAnswer || "—"}
                  </span>
                  <div className="text-xs text-[#6B7570] mt-0.5">
                    Key: {item.correctAnswer}
                  </div>
                </div>
                {item.isCorrect ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Full Mock Child Components */}
      {test.module === "full_mock" && (
        <Card>
          <CardHeader>
            <CardTitle>
              Full Mock Components • Overall {formatBand(attempt.overallBand)}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {childAttempts.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between rounded-xl border border-[#E4E2DA] p-3.5"
              >
                <div>
                  <div className="font-semibold text-sm text-[#1F2A26]">
                    {ch.testTitle}
                  </div>
                  <div className="text-xs text-[#6B7570]">
                    {t(`modules.${ch.module}`)} • {t(`status.${ch.status}`)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-[#0C3F30]">
                    {formatBand(ch.bandScore)}
                  </span>
                  <Link
                    href={`/teacher/submissions/${ch.id}`}
                    className="text-xs font-semibold text-[#0C3F30] hover:underline"
                  >
                    {ch.module === "writing" || ch.module === "speaking"
                      ? t("teacher.assessSubmission")
                      : t("common.view")}
                  </Link>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Integrity Events */}
      {events.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-[#C8A64B]" />
              {t("teacher.integrityLog")} ({events.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-[#6B7570]">
            {events.map((ev) => (
              <div key={ev.id} className="flex justify-between border-b border-[#E4E2DA]/60 py-1">
                <span className="font-mono text-[#1F2A26]">{ev.type}</span>
                <span>{formatDateTime(ev.createdAt, locale)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
