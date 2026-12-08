import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, CheckCircle2, Download, XCircle } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getSubmissionAssessmentData } from "@/server/teacher/queries";
import { formatBand, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AssessmentForm } from "@/components/teacher/AssessmentForm";

export const dynamic = "force-dynamic";

export default async function AdminResultDetailPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const user = await requirePortalRole("admin");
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
    objectiveItems,
    childAttempts,
    scoringConfig,
  } = data;

  const initialScores: Record<string, number> = {};
  for (const s of existingScores) initialScores[s.criterionId] = s.score;
  const writingPdfId = writingRows.find((w) => w.pdfFileId)?.pdfFileId ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/admin/results"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7570] hover:text-[#0C3F30] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.results")}
          </Link>
          <h1 className="text-2xl font-bold text-[#1F2A26]">{test.title}</h1>
          <p className="text-sm text-[#6B7570]">
            {student.fullName} (<span className="font-mono">{student.loginId}</span>) •{" "}
            {studentContext.groups.map((g) => g.name).join(", ") || "—"} •{" "}
            {formatDateTime(attempt.submittedAt ?? attempt.updatedAt, locale)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {writingPdfId && (
            <a
              href={`/api/files/${writingPdfId}?download=1`}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E4E2DA] bg-white px-3.5 py-2 text-sm font-medium text-[#0C3F30]"
            >
              <Download className="h-4 w-4" />
              {t("teacher.downloadWritingPdf")}
            </a>
          )}
          <a
            href={`/api/results/${attempt.id}/pdf`}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0C3F30] px-3.5 py-2 text-sm font-medium text-white"
          >
            <Download className="h-4 w-4" />
            {t("student.downloadResultPdf")}
          </a>
        </div>
      </div>

      {test.module === "writing" && (
        <div className="space-y-4">
          {sections.map((sec) => {
            const sub = writingRows.find((w) => w.sectionId === sec.id);
            return (
              <Card key={sec.id}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>{sec.title}</CardTitle>
                  <Badge variant="sage">{sub?.wordCount ?? 0} words</Badge>
                </CardHeader>
                <CardContent className="text-sm whitespace-pre-wrap">
                  {sub?.responseText?.trim() || "(No response submitted)"}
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

      {test.module === "speaking" && (
        <div className="space-y-4">
          {recordingRows.map((rec, idx) => (
            <Card key={rec.id}>
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="text-sm font-medium">Recording #{idx + 1}</div>
                <audio controls preload="metadata" src={`/api/files/${rec.fileId}`} />
              </CardContent>
            </Card>
          ))}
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

      {(test.module === "listening" || test.module === "reading") && (
        <Card>
          <CardHeader>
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
                  <strong className="text-[#0C3F30] mr-2">Q{item.number}</strong>
                  {item.studentAnswer || "—"}
                  <div className="text-xs text-[#6B7570]">Key: {item.correctAnswer}</div>
                </div>
                {item.isCorrect ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {test.module === "full_mock" && (
        <Card>
          <CardHeader>
            <CardTitle>Full Mock Overall: {formatBand(attempt.overallBand)}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {childAttempts.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between rounded-xl border border-[#E4E2DA] p-3"
              >
                <span className="text-sm font-medium">{ch.testTitle}</span>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-[#0C3F30]">{formatBand(ch.bandScore)}</span>
                  <Link
                    href={`/admin/results/${ch.id}`}
                    className="text-xs font-semibold text-[#0C3F30] hover:underline"
                  >
                    {t("common.view")}
                  </Link>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
