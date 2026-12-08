"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CheckCircle2, FileUp, Loader2, Save, Send } from "lucide-react";
import {
  calculateSpeakingBand,
  calculateWritingBand,
  type RoundingMode,
} from "@/lib/scoring/bands";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

interface CriterionRow {
  id: string;
  module: "writing_task_1" | "writing_task_2" | "speaking";
  code: string;
  nameEn: string;
  nameUz: string;
  orderIndex: number;
}

interface AssessmentFormProps {
  attemptId: string;
  module: "writing" | "speaking";
  locale: string;
  criteria: CriterionRow[];
  initialScores: Record<string, number>;
  initialStatus: "none" | "draft" | "published";
  initialComments: string;
  initialStrengths: string;
  initialImprovements: string;
  initialOverrideReason: string;
  initialBand: number | null;
  initialCheckedPdfFileId: string | null;
  scoringConfig: {
    writingTask2Weight: number;
    rounding: RoundingMode;
  };
}

const BAND_SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function AssessmentForm({
  attemptId,
  module,
  locale,
  criteria,
  initialScores,
  initialStatus,
  initialComments,
  initialStrengths,
  initialImprovements,
  initialOverrideReason,
  initialBand,
  initialCheckedPdfFileId,
  scoringConfig,
}: AssessmentFormProps) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const relevantCriteria = useMemo(
    () =>
      criteria.filter((c) =>
        module === "writing"
          ? c.module === "writing_task_1" || c.module === "writing_task_2"
          : c.module === "speaking"
      ),
    [criteria, module]
  );

  const [scores, setScores] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const c of relevantCriteria) {
      map[c.id] = initialScores[c.id] ?? 6;
    }
    return map;
  });

  const [comments, setComments] = useState(initialComments);
  const [strengths, setStrengths] = useState(initialStrengths);
  const [improvements, setImprovements] = useState(initialImprovements);
  const [useOverride, setUseOverride] = useState(Boolean(initialOverrideReason));
  const [bandOverride, setBandOverride] = useState<string>(
    initialBand !== null ? String(initialBand) : ""
  );
  const [overrideReason, setOverrideReason] = useState(initialOverrideReason);
  const [checkedPdfFileId, setCheckedPdfFileId] = useState<string | null>(
    initialCheckedPdfFileId
  );
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [submitting, setSubmitting] = useState<"draft" | "publish" | null>(null);

  const preview = useMemo(() => {
    if (module === "writing") {
      const t1 = relevantCriteria
        .filter((c) => c.module === "writing_task_1")
        .map((c) => scores[c.id] ?? 6);
      const t2 = relevantCriteria
        .filter((c) => c.module === "writing_task_2")
        .map((c) => scores[c.id] ?? 6);
      return calculateWritingBand(t1, t2, {
        task2Weight: scoringConfig.writingTask2Weight,
        rounding: scoringConfig.rounding,
      });
    }
    const sp = relevantCriteria.map((c) => scores[c.id] ?? 6);
    return {
      task1Band: null,
      task2Band: null,
      band: calculateSpeakingBand(sp, scoringConfig.rounding),
    };
  }, [module, relevantCriteria, scores, scoringConfig]);

  async function handlePdfUpload(file: File) {
    setUploadingPdf(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/assessments/${attemptId}/checked-pdf`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setCheckedPdfFileId(json.fileId);
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setUploadingPdf(false);
    }
  }

  async function handleSubmit(publish: boolean) {
    setSubmitting(publish ? "publish" : "draft");
    try {
      const parsedOverride =
        useOverride && bandOverride !== "" ? Number.parseFloat(bandOverride) : null;
      const res = await fetch(`/api/assessments/${attemptId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          module,
          scores: relevantCriteria.map((c) => ({
            criterionId: c.id,
            score: scores[c.id] ?? 6,
          })),
          bandOverride: Number.isFinite(parsedOverride) ? parsedOverride : null,
          overrideReason: useOverride ? overrideReason : undefined,
          comments,
          strengths,
          improvements,
          publish,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      toast(
        publish ? t("teacher.publishResult") : t("teacher.saveDraft"),
        "success"
      );
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setSubmitting(null);
    }
  }

  const renderGroup = (
    heading: string,
    items: CriterionRow[]
  ) => (
    <div className="space-y-3">
      <div className="text-xs font-semibold uppercase tracking-wider text-[#0C3F30]">
        {heading}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((c) => (
          <div
            key={c.id}
            className="rounded-xl border border-[#E4E2DA] bg-[#F5F4EF]/50 p-3 flex items-center justify-between gap-3"
          >
            <div className="text-sm font-medium text-[#1F2A26]">
              {locale === "uz" ? c.nameUz : c.nameEn}
            </div>
            <Select
              aria-label={locale === "uz" ? c.nameUz : c.nameEn}
              value={String(scores[c.id] ?? 6)}
              onChange={(e) =>
                setScores((prev) => ({
                  ...prev,
                  [c.id]: Number.parseInt(e.target.value, 10),
                }))
              }
              className="w-20 h-9 text-center font-semibold"
            >
              {BAND_SCORES.map((val) => (
                <option key={val} value={val}>
                  {val}.0
                </option>
              ))}
            </Select>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-[#E4E2DA] pb-4">
        <div>
          <CardTitle>{t("teacher.scoreBreakdown")}</CardTitle>
          <p className="text-xs text-[#6B7570] mt-1">
            {module === "writing"
              ? `Task 2 weight: ${scoringConfig.writingTask2Weight}x`
              : "Equal weight across 4 Speaking criteria"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant={initialStatus === "published" ? "sage" : "gold"}>
            {initialStatus === "published"
              ? t("teacher.published")
              : t("teacher.draft")}
          </Badge>
          <div className="rounded-xl bg-[#0C3F30] text-white px-4 py-2 text-right">
            <div className="text-[10px] uppercase tracking-wider text-[#C8A64B] font-semibold">
              {t("student.overall")}
            </div>
            <div className="text-xl font-bold leading-tight">
              {(useOverride && bandOverride ? Number.parseFloat(bandOverride) || preview.band : preview.band).toFixed(1)}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5 space-y-6">
        {module === "writing" ? (
          <>
            {renderGroup(
              `Task 1 (Band ${preview.task1Band?.toFixed(1) ?? "0.0"})`,
              relevantCriteria.filter((c) => c.module === "writing_task_1")
            )}
            {renderGroup(
              `Task 2 (Band ${preview.task2Band?.toFixed(1) ?? "0.0"})`,
              relevantCriteria.filter((c) => c.module === "writing_task_2")
            )}
          </>
        ) : (
          renderGroup(
            "Speaking Criteria",
            relevantCriteria.filter((c) => c.module === "speaking")
          )
        )}

        {/* Optional manual override */}
        <div className="rounded-xl border border-[#E4E2DA] p-4 space-y-3 bg-[#F5F4EF]/40">
          <label className="flex items-center gap-2 text-sm font-medium text-[#1F2A26] cursor-pointer">
            <input
              type="checkbox"
              checked={useOverride}
              onChange={(e) => setUseOverride(e.target.checked)}
              className="h-4 w-4 accent-[#0C3F30]"
            />
            {t("teacher.manualOverride")}
          </label>
          {useOverride && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label htmlFor="band-override">Band (0–9)</Label>
                <Input
                  id="band-override"
                  type="number"
                  step="0.5"
                  min="0"
                  max="9"
                  value={bandOverride}
                  onChange={(e) => setBandOverride(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="override-reason">{t("teacher.overrideReason")}</Label>
                <Input
                  id="override-reason"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Required when overriding computed band"
                />
              </div>
            </div>
          )}
        </div>

        {/* Checked PDF upload */}
        <div className="rounded-xl border border-[#E4E2DA] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#1F2A26]">
              {t("teacher.checkedPdfUpload")}
            </div>
            {checkedPdfFileId && (
              <a
                href={`/api/files/${checkedPdfFileId}?download=1`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0C3F30] hover:underline mt-1"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t("student.downloadCheckedPdf")}
              </a>
            )}
          </div>
          <label className="inline-flex items-center gap-2 rounded-[10px] border border-[#E4E2DA] bg-white px-3.5 py-2 text-sm font-medium text-[#0C3F30] hover:bg-[#F5F4EF] cursor-pointer">
            {uploadingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileUp className="h-4 w-4" />
            )}
            <span>{t("common.upload")} PDF</span>
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              disabled={uploadingPdf}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handlePdfUpload(f);
              }}
            />
          </label>
        </div>

        {/* Comments, Strengths, Improvements */}
        <div className="space-y-4">
          <div>
            <Label htmlFor="teacher-comments">{t("teacher.comments")}</Label>
            <Textarea
              id="teacher-comments"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={3}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="teacher-strengths">{t("teacher.strengths")}</Label>
              <Textarea
                id="teacher-strengths"
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                rows={2}
              />
            </div>
            <div>
              <Label htmlFor="teacher-improvements">{t("teacher.improvements")}</Label>
              <Textarea
                id="teacher-improvements"
                value={improvements}
                onChange={(e) => setImprovements(e.target.value)}
                rows={2}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#E4E2DA]">
          <Button
            type="button"
            variant="outline"
            disabled={submitting !== null}
            onClick={() => void handleSubmit(false)}
          >
            {submitting === "draft" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {t("teacher.saveDraft")}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={submitting !== null}
            onClick={() => void handleSubmit(true)}
          >
            {submitting === "publish" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {t("teacher.publishResult")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
