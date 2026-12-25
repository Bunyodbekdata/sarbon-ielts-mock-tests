"use client";

import React, { useCallback, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Clock, Lightbulb, PenTool, FileText } from "lucide-react";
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
  const [mobilePane, setMobilePane] = useState<"prompt" | "editor">("prompt");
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
      studyCategory={initialState.practiceMode ? "practice" : "mock"}
      studyModule="writing"
      sectionId={activeSection?.id}
      sectionTitle={activeSection?.title ?? `Task ${taskNum}`}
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
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sections.map((sec, idx) => {
              const tNum = idx + 1;
              const wc = countWords(writingTexts[tNum] ?? "");
              const target = sec.minWords ?? (tNum === 1 ? 150 : 250);
              const isSelected = activeTaskIdx === idx;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveTaskIdx(idx)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 border-2 border-b-[3px] active:translate-y-[1px] transition-all tabular-nums",
                    isSelected
                      ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary-lip)]"
                      : "bg-[var(--bg-card)] text-[var(--text-ink)] border-[var(--border-subtle)] border-b-[var(--border-lip)] hover:bg-[var(--soft-accent-bg)]"
                  )}
                >
                  <span className="sm:hidden">
                    {t("taskShortLabel", { number: tNum })}
                  </span>
                  <span className="hidden sm:inline">
                    {t("writingTaskLabel", { number: tNum })}
                  </span>
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[10px] font-extrabold",
                      isSelected
                        ? "bg-white/15 text-[var(--brand-topbar-text)]"
                        : wc >= target
                          ? "bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]"
                          : "bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                    )}
                  >
                    {wc} {tCommon("words")}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5 text-[var(--brand-cta)]" />
            <span>
              {taskNum === 1
                ? t("writingTask1Recommended")
                : t("writingTask2Recommended")}
            </span>
          </div>
        </div>
      }
    >
      {/* Mobile Sticky [ Prompt | Your Response ] Switcher */}
      <div className="lg:hidden sticky top-16 z-20 shrink-0 bg-[var(--bg-chrome)] border-b-2 border-[var(--border-subtle)] px-4 py-2">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-canvas)] p-1 border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setMobilePane("prompt")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer",
              mobilePane === "prompt"
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            {t("promptTab")}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("editor")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer tabular-nums",
              mobilePane === "editor"
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
            )}
          >
            <PenTool className="h-3.5 w-3.5" />
            {t("responseTab")} ({wordCount}/{minWords})
          </button>
        </div>
      </div>

      {activeSection && (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 lg:overflow-hidden">
          {/* Left: Prompt, Chart/Map & Quick Structure Guide */}
          <section
            className={cn(
              "flex-1 min-h-0 border-b lg:border-b-0 lg:border-r-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 sm:p-6 lg:overflow-y-auto space-y-4",
              mobilePane !== "prompt" && "hidden lg:block"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-ink)]">
                {activeSection.title}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-3 py-1 text-xs font-bold text-[var(--soft-accent-ink)] whitespace-nowrap shrink-0">
                <Clock className="h-3 w-3" />
                {activeSection.recommendedMinutes ?? (taskNum === 1 ? 20 : 40)}{" "}
                {tCommon("minutes")}
              </span>
            </div>

            {activeSection.instructions && (
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {activeSection.instructions}
              </p>
            )}

            <div className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-4 sm:p-5 text-sm sm:text-[15px] text-[var(--text-ink)] leading-relaxed whitespace-pre-line font-medium">
              {content.prompt}
            </div>

            {content.imageFileId && (
              <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/files/${content.imageFileId}`}
                  alt={t("writingTaskLabel", { number: taskNum })}
                  className="max-h-[420px] w-auto mx-auto object-contain rounded-lg"
                />
              </div>
            )}

            {/* Quick Structure Guide Helper Card */}
            <div className="rounded-2xl border-2 border-[var(--gold-soft-border)] bg-[var(--gold-soft-bg)]/55 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--gold-soft-ink)]">
                <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                {t("writingStructureTitle")}
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-body)] font-medium">
                {taskNum === 1
                  ? t("writingTask1Guide")
                  : t("writingTask2Guide")}
              </p>
            </div>
          </section>

          {/* Right: Tactile Essay Editor */}
          <section
            className={cn(
              "flex-1 min-h-0 p-4 sm:p-6 flex flex-col gap-3 bg-[var(--bg-canvas)] lg:overflow-y-auto",
              mobilePane !== "editor" && "hidden lg:flex"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span className="text-sm font-extrabold text-[var(--text-ink)]">
                {t("taskEditorLabel", { number: taskNum })}
              </span>
              <span
                data-testid={`writing-word-count-${taskNum}`}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-extrabold tabular-nums whitespace-nowrap",
                  metMinimum
                    ? "bg-[var(--soft-accent-bg)] border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)]"
                    : "bg-[var(--gold-soft-bg)] border-[var(--gold-soft-border)] text-[var(--gold-soft-ink)]"
                )}
              >
                {metMinimum && <CheckCircle2 className="h-3.5 w-3.5" />}
                {wordCount} / {minWords} {tCommon("words")}
              </span>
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
              className="flex-1 min-h-[340px] lg:min-h-0 w-full resize-none rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-5 text-[15px] leading-relaxed text-[var(--text-ink)] placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:border-[var(--brand-primary)] transition-colors"
            />

            {/* Bottom Target Progress Bar */}
            <div className="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span
                  className={
                    metMinimum
                      ? "text-[var(--soft-accent-ink)]"
                      : "text-[var(--text-muted)]"
                  }
                >
                  {metMinimum
                    ? t("wordTargetReached")
                    : t("wordTargetProgress", { min: minWords })}
                </span>
                <span className="tabular-nums text-[var(--text-ink)]">
                  {progressPct}%
                </span>
              </div>
              <div
                className="h-2 w-full rounded-full bg-[var(--bg-canvas)] overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.min(wordCount, minWords)}
                aria-valuemin={0}
                aria-valuemax={minWords}
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-200",
                    metMinimum
                      ? "bg-[var(--brand-primary)]"
                      : "bg-[var(--brand-cta)]"
                  )}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </section>
        </div>
      )}
    </ExamShell>
  );
}
