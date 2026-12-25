"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  emitAudioStudyBeat,
  emitStudyAction,
  setStudyContext,
} from "@/lib/study-activity-bus";
import {
  CheckCircle2,
  Crosshair,
  Headphones,
  Lightbulb,
  Volume2,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  ListeningReviewData,
  ListeningReviewQuestion,
} from "@/server/student/listening-review";

function renderTranscriptWithEvidence(
  text: string,
  evidenceQuote: string | null | undefined,
  activeQuestionNum: number | null
) {
  if (!evidenceQuote || !activeQuestionNum) return text;
  const lowerText = text.toLowerCase();
  const lowerQuote = evidenceQuote.toLowerCase();
  const idx = lowerText.indexOf(lowerQuote);
  if (idx === -1) return text;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + evidenceQuote.length);
  const after = text.slice(idx + evidenceQuote.length);

  return (
    <>
      {before}
      <mark
        id="listening-review-active-mark"
        style={{ backgroundColor: "#FDE68A", color: "#111827" }}
        className="rounded-md px-1 py-0.5 font-semibold ring-2 ring-[#E0A134] shadow-xs scroll-mt-24 transition-all"
      >
        <span
          style={{ backgroundColor: "#14532D", color: "#FFFFFF" }}
          className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-extrabold mr-1.5 align-middle"
        >
          Q{activeQuestionNum}
        </span>
        {match}
      </mark>
      {after}
    </>
  );
}

export function ListeningReviewClient({ data }: { data: ListeningReviewData }) {
  const t = useTranslations();
  const siteLocale = useLocale();
  const [expLang, setExpLang] = useState<"uz" | "en">(
    siteLocale === "uz" ? "uz" : "en"
  );
  const [activePartIdx, setActivePartIdx] = useState(0);
  const [filterMode, setFilterMode] = useState<"all" | "wrong" | "correct">("all");
  const [activeQuestionNum, setActiveQuestionNum] = useState<number | null>(
    () => data.parts[0]?.questions[0]?.number ?? null
  );

  const activePart = data.parts[activePartIdx] ?? data.parts[0];

  useEffect(() => {
    if (!activePart) return;
    setStudyContext({
      category: "review",
      module: "listening",
      attemptId: data.attemptId,
      testTitle: data.testTitle,
      sectionId: activePart.id,
      sectionTitle: activePart.title || `Part ${activePartIdx + 1}`,
    });
    return () => setStudyContext(null);
  }, [activePart, activePartIdx, data.attemptId, data.testTitle]);

  const allQuestions = useMemo(
    () => data.parts.flatMap((p) => p.questions),
    [data.parts]
  );
  const wrongCount = useMemo(
    () => allQuestions.filter((q) => !q.isCorrect).length,
    [allQuestions]
  );
  const correctCount = allQuestions.length - wrongCount;

  const filteredQuestions = useMemo(() => {
    if (!activePart) return [];
    return activePart.questions.filter((q) => {
      if (filterMode === "wrong") return !q.isCorrect;
      if (filterMode === "correct") return q.isCorrect;
      return true;
    });
  }, [activePart, filterMode]);

  const activeQuestion: ListeningReviewQuestion | null = useMemo(() => {
    if (!activePart || activeQuestionNum === null) return null;
    return (
      activePart.questions.find((q) => q.number === activeQuestionNum) ?? null
    );
  }, [activePart, activeQuestionNum]);

  function focusQuestionInTranscript(q: ListeningReviewQuestion) {
    emitStudyAction(1);
    setActiveQuestionNum(q.number);
    window.setTimeout(() => {
      const target =
        document.getElementById("listening-review-active-mark") ??
        document.getElementById("listening-review-active-line");
      target?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  }

  if (!activePart) return null;

  const audioSectionIdForPart = activePart.hasAudio
    ? activePart.id
    : data.combinedAudioSectionId;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)] shrink-0">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-extrabold text-[var(--text-ink)]">
                {t("student.listeningReviewTitle")}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {data.testTitle} • {data.rawScore}/{data.totalQuestions}{" "}
                {data.hasTranscript
                  ? t("student.listeningReviewSubtitleTranscript")
                  : t("student.listeningReviewSubtitleNoTranscript")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data.hasExplanations && (
              <div className="inline-flex rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setExpLang("uz")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 transition-colors cursor-pointer",
                    expLang === "uz"
                      ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                  )}
                >
                  UZ
                </button>
                <button
                  type="button"
                  onClick={() => setExpLang("en")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 transition-colors cursor-pointer",
                    expLang === "en"
                      ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                  )}
                >
                  EN
                </button>
              </div>
            )}

            <div className="inline-flex rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-xs font-bold">
              {(
                [
                  ["all", `${t("common.all")} (${allQuestions.length})`],
                  ["wrong", `${t("student.reviewFilterWrong")} (${wrongCount})`],
                  [
                    "correct",
                    `${t("student.reviewFilterCorrect")} (${correctCount})`,
                  ],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterMode(key)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 transition-colors cursor-pointer whitespace-nowrap",
                    filterMode === key
                      ? "bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Part Selector Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {data.parts.map((part, idx) => {
            const firstQ = part.questions[0]?.number;
            const lastQ = part.questions[part.questions.length - 1]?.number;
            const isCurrent = idx === activePartIdx;
            return (
              <button
                key={part.id}
                type="button"
                onClick={() => {
                  emitStudyAction(1);
                  setActivePartIdx(idx);
                  setActiveQuestionNum(part.questions[0]?.number ?? null);
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold border-2 border-b-[3px] active:translate-y-[1px] transition-all cursor-pointer",
                  isCurrent
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary-lip)]"
                    : "bg-[var(--bg-card)] text-[var(--text-ink)] border-[var(--border-subtle)] border-b-[var(--border-lip)] hover:bg-[var(--bg-canvas)]"
                )}
              >
                <span>
                  Part {idx + 1}
                  {firstQ && lastQ ? ` (Q${firstQ}–${lastQ})` : ""}
                </span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums",
                    isCurrent
                      ? "bg-white/20 text-white"
                      : "bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]"
                  )}
                >
                  {part.correctCount}/{part.totalCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* Replayable Audio Player for Active Part */}
        {audioSectionIdForPart && (
          <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--soft-accent-ink)] shrink-0">
              <Volume2 className="h-4 w-4" />
              <span>
                {data.isCombinedAudio
                  ? t("student.reviewReplayCombined")
                  : t("student.reviewReplayPart", { part: activePartIdx + 1 })}
              </span>
            </div>
            <audio
              key={audioSectionIdForPart}
              controls
              preload="metadata"
              onTimeUpdate={(e) => {
                if (!e.currentTarget.paused) emitAudioStudyBeat();
              }}
              src={`/api/results/${data.attemptId}/audio/${audioSectionIdForPart}`}
              className="flex-1 min-w-[220px] h-9"
            />
          </div>
        )}
      </CardHeader>

      <CardContent className="p-0">
        {activePart.transcript.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[var(--border-subtle)]">
            {/* LEFT PANE: Listening Transcript / Audioscript with Evidence Highlight */}
            <div className="lg:col-span-7 p-5 sm:p-6 lg:max-h-[760px] lg:overflow-y-auto space-y-3.5 bg-[var(--bg-card)]">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--soft-accent-ink)]">
                  {t("student.listeningTranscriptHeading")} • Part {activePartIdx + 1}
                </div>
                <h3 className="text-lg font-extrabold text-[var(--text-ink)] mt-0.5">
                  {activePart.title}
                </h3>
              </div>

              <div className="space-y-2.5 text-[14.5px] leading-relaxed text-[var(--text-ink)]">
                {activePart.transcript.map((line, lIdx) => {
                  const exp = activeQuestion?.explanation;
                  const isTargetLine =
                    exp &&
                    ((exp.paragraphIndex !== null && exp.paragraphIndex === lIdx) ||
                      (exp.paragraphIndex === null &&
                        exp.evidenceQuote &&
                        line.text
                          .toLowerCase()
                          .includes(exp.evidenceQuote.toLowerCase())));

                  return (
                    <div
                      key={lIdx}
                      id={isTargetLine ? "listening-review-active-line" : undefined}
                      className={cn(
                        "rounded-2xl p-3.5 transition-all duration-200 border-2 scroll-mt-24",
                        isTargetLine
                          ? "border-[var(--brand-cta)] bg-[var(--gold-soft-bg)]/45 shadow-xs"
                          : "border-transparent bg-[var(--bg-paper)]/55"
                      )}
                    >
                      {line.speaker && (
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--soft-accent-ink)] mb-1">
                          {line.speaker}
                        </div>
                      )}
                      <p>
                        {isTargetLine
                          ? renderTranscriptWithEvidence(
                              line.text,
                              exp?.evidenceQuote,
                              activeQuestion?.number ?? null
                            )
                          : line.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT PANE: Questions & Answers */}
            <div className="lg:col-span-5 p-4 sm:p-5 lg:max-h-[760px] lg:overflow-y-auto space-y-3 bg-[var(--bg-canvas)]/50">
              {filteredQuestions.length === 0 ? (
                <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-sm text-[var(--text-muted)]">
                  {t("student.reviewNoQuestionsInFilter")}
                </div>
              ) : (
                filteredQuestions.map((q) => {
                  const isSelected = q.number === activeQuestionNum;
                  const expText =
                    expLang === "uz"
                      ? q.explanation?.uz || q.explanation?.en
                      : q.explanation?.en || q.explanation?.uz;
                  const lineIdx = q.explanation?.paragraphIndex;
                  const speakerName =
                    lineIdx !== null && lineIdx !== undefined
                      ? activePart.transcript[lineIdx]?.speaker
                      : undefined;

                  return (
                    <div
                      key={q.id}
                      onClick={() => focusQuestionInTranscript(q)}
                      className={cn(
                        "rounded-2xl border-2 p-4 space-y-3 transition-all cursor-pointer",
                        isSelected
                          ? "border-[var(--brand-primary)] bg-[var(--bg-card)] shadow-sm ring-2 ring-[var(--brand-primary)]/15"
                          : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--brand-primary)]/45"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            className={cn(
                              "inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-extrabold",
                              q.isCorrect
                                ? "bg-emerald-600 text-white"
                                : "bg-red-600 text-white"
                            )}
                          >
                            Q{q.number}
                          </span>
                          <p className="text-sm font-bold text-[var(--text-ink)] leading-snug">
                            {q.prompt}
                          </p>
                        </div>
                        {q.isCorrect ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="h-5 w-5 text-red-600 shrink-0" />
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div
                          className={cn(
                            "rounded-xl border px-3 py-2",
                            q.isCorrect
                              ? "border-emerald-500/35 bg-emerald-500/10"
                              : "border-red-500/35 bg-red-500/10"
                          )}
                        >
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            {t("student.yourAnswer")}
                          </div>
                          <div className="font-extrabold text-[var(--text-ink)] mt-0.5 break-words">
                            {q.studentAnswerDisplay || "—"}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--soft-accent-border)] bg-[var(--soft-accent-bg)]/60 px-3 py-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            {t("student.correctAnswer")}
                          </div>
                          <div className="font-extrabold text-[var(--soft-accent-ink)] mt-0.5 break-words">
                            {q.correctAnswerDisplay || "—"}
                          </div>
                        </div>
                      </div>

                      {expText && (
                        <div className="rounded-xl border border-[var(--gold-soft-border)] bg-[var(--gold-soft-bg)]/55 p-3 text-xs leading-relaxed text-[var(--text-ink)] space-y-1">
                          <div className="flex items-center gap-1.5 font-extrabold text-[var(--gold-soft-ink)] uppercase tracking-wider text-[10px]">
                            <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                            {t("student.whyThisAnswer")}
                          </div>
                          <p>{expText}</p>
                        </div>
                      )}

                      {q.explanation?.evidenceQuote && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <Badge variant="muted" className="text-[10px]">
                            Part {activePartIdx + 1}
                            {speakerName ? ` • ${speakerName}` : ""}
                          </Badge>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              focusQuestionInTranscript(q);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--soft-accent-ink)] hover:opacity-90 cursor-pointer"
                          >
                            <Crosshair className="h-3 w-3" />
                            {t("student.locateInTranscript")}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          /* Clean 2-column Question Answer Grid when transcript is not yet attached */
          <div className="p-5 sm:p-6 space-y-4">
            {filteredQuestions.length === 0 ? (
              <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-sm text-[var(--text-muted)]">
                {t("student.reviewNoQuestionsInFilter")}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          className={cn(
                            "inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-extrabold",
                            q.isCorrect
                              ? "bg-emerald-600 text-white"
                              : "bg-red-600 text-white"
                          )}
                        >
                          Q{q.number}
                        </span>
                        <p className="text-sm font-bold text-[var(--text-ink)] leading-snug">
                          {q.prompt}
                        </p>
                      </div>
                      {q.isCorrect ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="h-5 w-5 text-red-600 shrink-0" />
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div
                        className={cn(
                          "rounded-xl border px-3 py-2",
                          q.isCorrect
                            ? "border-emerald-500/35 bg-emerald-500/10"
                            : "border-red-500/35 bg-red-500/10"
                        )}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                          {t("student.yourAnswer")}
                        </div>
                        <div className="font-extrabold text-[var(--text-ink)] mt-0.5 break-words">
                          {q.studentAnswerDisplay || "—"}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[var(--soft-accent-border)] bg-[var(--soft-accent-bg)]/60 px-3 py-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                          {t("student.correctAnswer")}
                        </div>
                        <div className="font-extrabold text-[var(--soft-accent-ink)] mt-0.5 break-words">
                          {q.correctAnswerDisplay || "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
