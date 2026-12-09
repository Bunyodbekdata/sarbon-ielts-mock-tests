"use client";

import React, { useCallback, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { ExamShell } from "./ExamShell";
import { useExamAutosave } from "@/lib/exam/useExamAutosave";
import type { ExamStateSingle } from "@/lib/exam/types";

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function WritingExam({
  initialState,
  onSubmitted,
}: {
  initialState: ExamStateSingle;
  onSubmitted: () => void;
}) {
  const t = useTranslations("exam");
  const tCommon = useTranslations("common");
  const { toast } = useToast();
  const { writingTexts, saveStatus, setWritingResponse, flushNow } =
    useExamAutosave(initialState);

  const [activeTaskIdx, setActiveTaskIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);

  const sections = initialState.sections;
  const activeSection = sections[activeTaskIdx];
  const taskNum = activeTaskIdx + 1;
  const responseText = writingTexts[taskNum] ?? "";
  const wordCount = countWords(responseText);
  const tasksAnswered = sections.filter((_, idx) =>
    Boolean((writingTexts[idx + 1] ?? "").trim())
  ).length;

  let content: { prompt?: string; imageFileId?: string | null } = {};
  if (activeSection) {
    try {
      content = JSON.parse(activeSection.contentJson || "{}");
    } catch {}
  }

  const handleSubmit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        await flushNow(false);
        const res = await fetch(`/api/exam/${initialState.attempt.id}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: auto ? "timeout" : "student_submit" }),
        });
        if (!res.ok) {
          throw new Error("submit_failed");
        }
        onSubmitted();
      } catch {
        submittedRef.current = false;
        setSubmitting(false);
        toast(t("submitFailed"), "error");
      }
    },
    [flushNow, initialState.attempt.id, onSubmitted, t, toast]
  );

  const logPaste = () => {
    fetch(`/api/exam/${initialState.attempt.id}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "paste", meta: { taskNumber: taskNum } }),
    }).catch(() => {});
  };

  const minWords = activeSection?.minWords ?? (taskNum === 1 ? 150 : 250);
  const progressPct = Math.min(
    100,
    Math.round((wordCount / Math.max(1, minWords)) * 100)
  );
  const metMinimum = wordCount >= minWords;

  return (
    <ExamShell
      attemptId={initialState.attempt.id}
      studentName={initialState.student?.fullName ?? "Student"}
      studentLoginId={initialState.student?.loginId ?? ""}
      examTitle={initialState.test.title}
      serverNow={initialState.serverNow}
      expiresAt={initialState.attempt.expiresAt}
      saveStatus={saveStatus}
      submitting={submitting}
      lockViewport
      answeredCount={tasksAnswered}
      totalQuestions={sections.length}
      onSubmit={() => void handleSubmit(false)}
      onAutoExpire={() => void handleSubmit(true)}
      bottomBar={
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sections.map((sec, idx) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveTaskIdx(idx)}
                className={cn(
                  "rounded-lg px-3 sm:px-4 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors",
                  activeTaskIdx === idx
                    ? "bg-[#0C3F30] text-white"
                    : "bg-[#F5F4EF] text-[#1F2A26] hover:bg-[#DCEAE0]"
                )}
              >
                <span className="sm:hidden">
                  {t("taskShortLabel", { number: idx + 1 })}
                </span>
                <span className="hidden sm:inline">
                  {t("writingTaskLabel", { number: idx + 1 })}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-[#5A625E] shrink-0 whitespace-nowrap tabular-nums">
            {sections.map((sec, idx) => {
              const tNum = idx + 1;
              const wc = countWords(writingTexts[tNum] ?? "");
              const target = sec.minWords ?? (tNum === 1 ? 150 : 250);
              return (
                <span
                  key={sec.id}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-0.5 border",
                    activeTaskIdx === idx
                      ? "border-[#0C3F30]/30 bg-[#F5F4EF] text-[#1F2A26]"
                      : "border-transparent text-[#5A625E]"
                  )}
                >
                  <span>T{tNum}:</span>
                  <strong
                    className={
                      wc >= target ? "text-[#0C3F30]" : "text-[#92400E]"
                    }
                  >
                    {wc}
                  </strong>
                </span>
              );
            })}
          </div>
        </div>
      }
    >
      {activeSection && (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 lg:overflow-hidden">
          {/* Left: Prompt & Chart/Map */}
          <section className="flex-1 min-h-0 border-b lg:border-b-0 lg:border-r border-[#E4E2DA] bg-white p-4 sm:p-6 lg:overflow-y-auto space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0C3F30]">
                {activeSection.title}
              </h2>
              <span className="rounded-full bg-[#DCEAE0] px-3 py-1 text-xs font-semibold text-[#0C3F30] whitespace-nowrap shrink-0">
                {activeSection.recommendedMinutes ?? (taskNum === 1 ? 20 : 40)}{" "}
                {tCommon("minutes")}
              </span>
            </div>

            {activeSection.instructions && (
              <p className="text-xs text-[#5A625E]">{activeSection.instructions}</p>
            )}

            <div className="rounded-xl border border-[#E4E2DA] bg-[#F5F4EF] p-4 text-sm text-[#1F2A26] leading-relaxed whitespace-pre-line font-medium">
              {content.prompt}
            </div>

            {content.imageFileId && (
              <div className="rounded-xl border border-[#E4E2DA] bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/files/${content.imageFileId}`}
                  alt={t("writingTaskLabel", { number: taskNum })}
                  className="max-h-[420px] w-auto mx-auto object-contain"
                />
              </div>
            )}

            <p className="text-xs font-semibold text-[#5A625E]">
              {t("minimumWords", { count: minWords })}
            </p>
          </section>

          {/* Right: Essay Editor */}
          <section className="flex-1 min-h-0 p-4 sm:p-6 flex flex-col gap-3 lg:overflow-y-auto">
            <div className="space-y-1.5 shrink-0">
              <div className="flex items-center justify-between gap-2 text-xs text-[#5A625E]">
                <span className="font-semibold text-[#1F2A26]">
                  {t("taskEditorLabel", { number: taskNum })}
                </span>
                <span
                  data-testid={`writing-word-count-${taskNum}`}
                  className="tabular-nums whitespace-nowrap"
                >
                  {t("wordCount")}:{" "}
                  <strong
                    className={
                      metMinimum ? "text-[#0C3F30]" : "text-[#92400E]"
                    }
                  >
                    {wordCount}
                  </strong>{" "}
                  / {minWords} {tCommon("words")}
                </span>
              </div>
              <div
                className="h-1.5 w-full rounded-full bg-[#E4E2DA] overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.min(wordCount, minWords)}
                aria-valuemin={0}
                aria-valuemax={minWords}
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-200",
                    metMinimum ? "bg-[#0C3F30]" : "bg-[#C8A64B]"
                  )}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <textarea
              aria-label={t("writingTaskLabel", { number: taskNum })}
              data-testid={`writing-editor-${taskNum}`}
              value={responseText}
              onChange={(e) =>
                setWritingResponse(activeSection.id, taskNum, e.target.value)
              }
              onPaste={logPaste}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              placeholder={t("writingPlaceholder", { number: taskNum })}
              className="flex-1 min-h-[340px] lg:min-h-0 w-full resize-none rounded-xl border border-[#E4E2DA] bg-white p-5 text-[15px] leading-relaxed text-[#1F2A26] focus:outline-none focus:ring-2 focus:ring-[#0C3F30]/30"
            />
          </section>
        </div>
      )}
    </ExamShell>
  );
}
