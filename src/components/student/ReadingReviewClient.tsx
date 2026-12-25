"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { emitStudyAction, setStudyContext } from "@/lib/study-activity-bus";
import {
  BookOpen,
  CheckCircle2,
  Crosshair,
  Lightbulb,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  ReadingReviewData,
  ReadingReviewQuestion,
} from "@/server/student/reading-review";

function renderParagraphWithEvidence(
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
        id="reading-review-active-mark"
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

export function ReadingReviewClient({ data }: { data: ReadingReviewData }) {
  const t = useTranslations();
  const siteLocale = useLocale();
  const [expLang, setExpLang] = useState<"uz" | "en">(
    siteLocale === "uz" ? "uz" : "en"
  );
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [filterMode, setFilterMode] = useState<"all" | "wrong" | "correct">("all");
  const [activeQuestionNum, setActiveQuestionNum] = useState<number | null>(
    () => data.sections[0]?.questions[0]?.number ?? null
  );

  const activeSection = data.sections[activeSectionIdx] ?? data.sections[0];

  useEffect(() => {
    if (!activeSection) return;
    setStudyContext({
      category: "review",
      module: "reading",
      attemptId: data.attemptId,
      testTitle: data.testTitle,
      sectionId: activeSection.id,
      sectionTitle: activeSection.title || `Passage ${activeSectionIdx + 1}`,
    });
    return () => setStudyContext(null);
  }, [activeSection, activeSectionIdx, data.attemptId, data.testTitle]);

  const allQuestions = useMemo(
    () => data.sections.flatMap((s) => s.questions),
    [data.sections]
  );
  const wrongCount = useMemo(
    () => allQuestions.filter((q) => !q.isCorrect).length,
    [allQuestions]
  );
  const correctCount = allQuestions.length - wrongCount;

  const filteredQuestions = useMemo(() => {
    if (!activeSection) return [];
    return activeSection.questions.filter((q) => {
      if (filterMode === "wrong") return !q.isCorrect;
      if (filterMode === "correct") return q.isCorrect;
      return true;
    });
  }, [activeSection, filterMode]);

  const activeQuestion: ReadingReviewQuestion | null = useMemo(() => {
    if (!activeSection || activeQuestionNum === null) return null;
    return (
      activeSection.questions.find((q) => q.number === activeQuestionNum) ?? null
    );
  }, [activeSection, activeQuestionNum]);

  function focusQuestionInPassage(q: ReadingReviewQuestion, secIdx?: number) {
    emitStudyAction(1);
    if (secIdx !== undefined && secIdx !== activeSectionIdx) {
      setActiveSectionIdx(secIdx);
    }
    setActiveQuestionNum(q.number);
    window.setTimeout(() => {
      const target =
        document.getElementById("reading-review-active-mark") ??
        document.getElementById("reading-review-active-para");
      target?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  }

  if (!activeSection) return null;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)] shrink-0">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-extrabold text-[var(--text-ink)]">
                {t("student.readingReviewTitle")}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {data.testTitle} • {data.rawScore}/{data.totalQuestions}{" "}
                {t("student.readingReviewSubtitle")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Explanation Language Switcher */}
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

            {/* Answer Filter Pills */}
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

        {/* Passage Selector Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {data.sections.map((sec, idx) => {
            const firstQ = sec.questions[0]?.number;
            const lastQ = sec.questions[sec.questions.length - 1]?.number;
            const isCurrent = idx === activeSectionIdx;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setActiveSectionIdx(idx);
                  setActiveQuestionNum(sec.questions[0]?.number ?? null);
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold border-2 border-b-[3px] active:translate-y-[1px] transition-all cursor-pointer",
                  isCurrent
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary-lip)]"
                    : "bg-[var(--bg-card)] text-[var(--text-ink)] border-[var(--border-subtle)] border-b-[var(--border-lip)] hover:bg-[var(--bg-canvas)]"
                )}
              >
                <span>
                  Passage {idx + 1}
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
                  {sec.correctCount}/{sec.totalCount}
                </span>
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[var(--border-subtle)]">
          {/* LEFT PANE: Reading Passage with Live Evidence Highlight */}
          <div className="lg:col-span-7 p-5 sm:p-6 lg:max-h-[760px] lg:overflow-y-auto space-y-4 bg-[var(--bg-card)]">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--soft-accent-ink)]">
                {activeSection.title}
              </div>
              <h3 className="text-xl font-extrabold text-[var(--text-ink)] mt-1">
                {activeSection.passageTitle}
              </h3>
              {activeSection.passageSubtitle && (
                <p className="text-sm font-medium text-[var(--text-muted)] mt-1">
                  {activeSection.passageSubtitle}
                </p>
              )}
              {activeSection.passageIntro && (
                <p className="text-sm italic text-[var(--text-muted)] mt-2">
                  {activeSection.passageIntro}
                </p>
              )}
            </div>

            <div className="space-y-3.5 text-[15px] leading-relaxed text-[var(--text-ink)]">
              {activeSection.paragraphs.map((para, pIdx) => {
                const exp = activeQuestion?.explanation;
                const isTargetPara =
                  exp &&
                  ((exp.paragraphIndex !== null && exp.paragraphIndex === pIdx) ||
                    (exp.paragraphIndex === null &&
                      exp.evidenceQuote &&
                      para.text
                        .toLowerCase()
                        .includes(exp.evidenceQuote.toLowerCase())));

                return (
                  <div
                    key={pIdx}
                    id={isTargetPara ? "reading-review-active-para" : undefined}
                    className={cn(
                      "rounded-2xl p-3.5 transition-all duration-200 border-2 scroll-mt-24",
                      isTargetPara
                        ? "border-[var(--brand-cta)] bg-[var(--gold-soft-bg)]/45 shadow-xs"
                        : "border-transparent bg-[var(--bg-paper)]/55"
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={cn(
                          "inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-lg px-1.5 text-[11px] font-extrabold mt-0.5",
                          isTargetPara
                            ? "bg-[var(--brand-cta)] text-[var(--brand-cta-ink)]"
                            : "bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]"
                        )}
                      >
                        {para.label ? para.label : `¶${pIdx + 1}`}
                      </span>
                      <p className="flex-1">
                        {isTargetPara
                          ? renderParagraphWithEvidence(
                              para.text,
                              exp?.evidenceQuote,
                              activeQuestion?.number ?? null
                            )
                          : para.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT PANE: Questions, Answers & Explanations */}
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
                const paraLabel =
                  q.explanation?.paragraphIndex !== null &&
                  q.explanation?.paragraphIndex !== undefined
                    ? activeSection.paragraphs[q.explanation.paragraphIndex]
                        ?.label || `¶${q.explanation.paragraphIndex + 1}`
                    : null;

                return (
                  <div
                    key={q.id}
                    onClick={() => focusQuestionInPassage(q)}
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

                    {(q.explanation?.evidenceQuote || paraLabel) && (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        {paraLabel ? (
                          <Badge variant="muted" className="text-[10px]">
                            {t("student.evidenceParagraph", { label: paraLabel })}
                          </Badge>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            focusQuestionInPassage(q);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--soft-accent-ink)] hover:opacity-90 cursor-pointer"
                        >
                          <Crosshair className="h-3 w-3" />
                          {t("student.locateInPassage")}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
