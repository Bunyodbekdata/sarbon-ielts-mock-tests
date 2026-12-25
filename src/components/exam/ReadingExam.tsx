"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Highlighter,
  StickyNote,
  Trash2,
  BookOpen,
  ListChecks,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ExamShell } from "./ExamShell";
import { QuestionGroupRenderer } from "./QuestionGroupRenderer";
import { ThemePicker } from "@/components/student/ThemePicker";
import { useExamAutosave } from "@/lib/exam/useExamAutosave";
import type { ExamStateSingle, HighlightSnippet, NoteItem } from "@/lib/exam/types";

interface ParagraphItem {
  label?: string;
  text: string;
}

interface CapturedFragment {
  paragraphIndex: number;
  text: string;
}

interface SelectionPopupState {
  top: number;
  left: number;
  fragments: CapturedFragment[];
}

function extractPassageFragments(
  sel: Selection | null,
  container: HTMLElement | null
): { fragments: CapturedFragment[]; rect: DOMRect } | null {
  if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !container) return null;

  const range = sel.getRangeAt(0);
  if (
    !container.contains(range.startContainer) ||
    !container.contains(range.endContainer)
  ) {
    return null;
  }

  const paragraphNodes = Array.from(
    container.querySelectorAll<HTMLElement>("[data-paragraph-idx]")
  );

  const fragments: CapturedFragment[] = [];
  for (const pNode of paragraphNodes) {
    if (!range.intersectsNode(pNode)) continue;
    const rawIdx = pNode.dataset.paragraphIdx;
    const pIndex = rawIdx !== undefined ? Number.parseInt(rawIdx, 10) : NaN;
    if (Number.isNaN(pIndex)) continue;

    const textEl = pNode.querySelector<HTMLElement>("[data-paragraph-text]") ?? pNode;
    if (!range.intersectsNode(textEl)) continue;

    const subRange = document.createRange();
    subRange.selectNodeContents(textEl);
    if (range.compareBoundaryPoints(Range.START_TO_START, subRange) > 0) {
      subRange.setStart(range.startContainer, range.startOffset);
    }
    if (range.compareBoundaryPoints(Range.END_TO_END, subRange) < 0) {
      subRange.setEnd(range.endContainer, range.endOffset);
    }

    const text = subRange.toString().trim();
    if (text.length >= 2) {
      fragments.push({ paragraphIndex: pIndex, text });
    }
  }

  if (fragments.length === 0) return null;
  const rect = range.getBoundingClientRect();
  return { fragments, rect };
}

export function ReadingExam({
  initialState,
  onSubmitted,
}: {
  initialState: ExamStateSingle;
  onSubmitted: () => void;
}) {
  const t = useTranslations("exam");
  const { toast } = useToast();
  const {
    answers,
    flagged,
    annotations,
    saveStatus,
    setQuestionAnswer,
    toggleQuestionFlag,
    updateAnnotations,
    flushNow,
  } = useExamAutosave(initialState);

  const [activePassageIdx, setActivePassageIdx] = useState(0);
  const [mobilePane, setMobilePane] = useState<"passage" | "questions">("passage");
  const [activeQuestionNum, setActiveQuestionNum] = useState<number | null>(
    () => initialState.sections[0]?.questionGroups[0]?.questions[0]?.number ?? null
  );
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [selectionPopup, setSelectionPopup] = useState<SelectionPopupState | null>(
    null
  );
  const submittedRef = useRef(false);
  const passageContainerRef = useRef<HTMLDivElement | null>(null);
  const lastFragmentsRef = useRef<CapturedFragment[] | null>(null);

  const sections = initialState.sections;
  const activeSection = sections[activePassageIdx];
  const allQuestions = useMemo(
    () => sections.flatMap((s) => s.questionGroups.flatMap((g) => g.questions)),
    [sections]
  );

  // Compute answered map supporting mcq_multi (stored on group.questions[0].id)
  const answeredMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const sec of sections) {
      for (const grp of sec.questionGroups) {
        if (grp.type === "mcq_multi" && grp.questions.length > 0) {
          const primaryAns = answers[grp.questions[0].id];
          const selectedCount = Array.isArray(primaryAns)
            ? primaryAns.filter((v) => Boolean(String(v).trim())).length
            : 0;
          grp.questions.forEach((q, idx) => {
            map[q.id] = idx < selectedCount;
          });
        } else {
          for (const q of grp.questions) {
            const ans = answers[q.id];
            map[q.id] = Array.isArray(ans)
              ? ans.length > 0
              : Boolean(ans && String(ans).trim());
          }
        }
      }
    }
    return map;
  }, [sections, answers]);

  const answeredCount = useMemo(
    () => allQuestions.filter((q) => answeredMap[q.id]).length,
    [allQuestions, answeredMap]
  );

  let paragraphs: ParagraphItem[] = [];
  if (activeSection?.passage) {
    try {
      paragraphs = JSON.parse(activeSection.passage.paragraphsJson || "[]");
    } catch {}
  }

  const currentAn = activeSection
    ? annotations[activeSection.id] ?? { highlights: [], notes: [] }
    : { highlights: [], notes: [] };

  const captureSelectionFromDom = useCallback(() => {
    const extracted = extractPassageFragments(
      window.getSelection(),
      passageContainerRef.current
    );
    if (!extracted) {
      setSelectionPopup(null);
      return;
    }
    lastFragmentsRef.current = extracted.fragments;
    const { rect } = extracted;
    const clampedLeft = Math.max(
      90,
      Math.min(rect.left + rect.width / 2, window.innerWidth - 90)
    );
    const top = Math.max(76, rect.top - 48);
    setSelectionPopup({
      top,
      left: clampedLeft,
      fragments: extracted.fragments,
    });
  }, []);

  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelectionPopup(null);
        return;
      }
      const extracted = extractPassageFragments(
        sel,
        passageContainerRef.current
      );
      if (extracted) {
        lastFragmentsRef.current = extracted.fragments;
      }
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
    };
  }, []);

  const applyHighlightFragments = (fragments: CapturedFragment[]) => {
    if (!activeSection || fragments.length === 0) return;

    const existing = currentAn.highlights;
    const additions: HighlightSnippet[] = [];
    for (const frag of fragments) {
      const duplicate = existing.some(
        (h) =>
          h.paragraphIndex === frag.paragraphIndex &&
          h.text === frag.text
      );
      if (!duplicate) {
        additions.push({
          id: crypto.randomUUID(),
          paragraphIndex: frag.paragraphIndex,
          text: frag.text,
        });
      }
    }

    if (additions.length > 0) {
      updateAnnotations(
        activeSection.id,
        [...existing, ...additions],
        currentAn.notes
      );
    }

    lastFragmentsRef.current = null;
    setSelectionPopup(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleHighlightSelection = useCallback(() => {
    if (!activeSection) return;
    const live = extractPassageFragments(
      window.getSelection(),
      passageContainerRef.current
    );
    const fragments =
      live?.fragments ??
      selectionPopup?.fragments ??
      lastFragmentsRef.current ??
      [];
    if (fragments.length === 0) return;

    const existing = currentAn.highlights;
    const additions: HighlightSnippet[] = [];
    for (const frag of fragments) {
      const duplicate = existing.some(
        (h) =>
          h.paragraphIndex === frag.paragraphIndex &&
          h.text === frag.text
      );
      if (!duplicate) {
        additions.push({
          id: crypto.randomUUID(),
          paragraphIndex: frag.paragraphIndex,
          text: frag.text,
        });
      }
    }

    if (additions.length > 0) {
      updateAnnotations(
        activeSection.id,
        [...existing, ...additions],
        currentAn.notes
      );
    }

    lastFragmentsRef.current = null;
    setSelectionPopup(null);
    window.getSelection()?.removeAllRanges();
  }, [activeSection, currentAn.highlights, currentAn.notes, selectionPopup, updateAnnotations]);

  // Keyboard shortcuts: H to highlight selected passage text, N to toggle Passage Notes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "h") {
        const live = extractPassageFragments(
          window.getSelection(),
          passageContainerRef.current
        );
        if (live || selectionPopup || lastFragmentsRef.current) {
          e.preventDefault();
          handleHighlightSelection();
        }
      } else if (key === "n") {
        e.preventDefault();
        setNotesOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleHighlightSelection, selectionPopup]);

  const activeSectionQuestions = useMemo(
    () =>
      activeSection
        ? activeSection.questionGroups.flatMap((g) => g.questions)
        : allQuestions,
    [activeSection, allQuestions]
  );

  const jumpToQuestion = useCallback((qNumber: number) => {
    setActiveQuestionNum(qNumber);
    setMobilePane("questions");
    window.setTimeout(() => {
      document
        .getElementById(`exam-q-${qNumber}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 40);
  }, []);

  const stepQuestion = useCallback(
    (delta: -1 | 1) => {
      if (activeSectionQuestions.length === 0) return;
      const currentIdx = activeSectionQuestions.findIndex(
        (q) => q.number === activeQuestionNum
      );
      const nextIdx =
        currentIdx === -1
          ? delta > 0
            ? 0
            : activeSectionQuestions.length - 1
          : Math.max(
              0,
              Math.min(activeSectionQuestions.length - 1, currentIdx + delta)
            );
      jumpToQuestion(activeSectionQuestions[nextIdx].number);
    },
    [activeQuestionNum, activeSectionQuestions, jumpToQuestion]
  );

  const handleRemoveSingleHighlight = (highlightId: string) => {
    if (!activeSection) return;
    updateAnnotations(
      activeSection.id,
      currentAn.highlights.filter((h) => h.id !== highlightId),
      currentAn.notes
    );
  };

  const handleClearHighlights = () => {
    if (!activeSection) return;
    updateAnnotations(activeSection.id, [], currentAn.notes);
    setSelectionPopup(null);
  };

  const handleAddNote = () => {
    if (!activeSection || !noteDraft.trim()) return;
    const nextNotes: NoteItem[] = [
      ...currentAn.notes,
      { id: crypto.randomUUID(), text: noteDraft.trim(), createdAt: Date.now() },
    ];
    updateAnnotations(activeSection.id, currentAn.highlights, nextNotes);
    setNoteDraft("");
  };

  const handleRemoveNote = (noteId: string) => {
    if (!activeSection) return;
    updateAnnotations(
      activeSection.id,
      currentAn.highlights,
      currentAn.notes.filter((n) => n.id !== noteId)
    );
  };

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

  function renderHighlightedText(text: string, pIndex: number) {
    const pHighlights = currentAn.highlights.filter(
      (h) => h.paragraphIndex === pIndex && h.text
    );
    if (pHighlights.length === 0) return text;

    const parts: Array<{ str: string; highlightId: string | null }> = [
      { str: text, highlightId: null },
    ];
    for (const h of pHighlights) {
      const snip = h.text;
      const nextParts: Array<{ str: string; highlightId: string | null }> = [];
      let matchedOnce = false;
      for (const seg of parts) {
        if (seg.highlightId || matchedOnce) {
          nextParts.push(seg);
          continue;
        }
        const idx = seg.str.indexOf(snip);
        if (idx === -1) {
          nextParts.push(seg);
        } else {
          matchedOnce = true;
          if (idx > 0) {
            nextParts.push({ str: seg.str.slice(0, idx), highlightId: null });
          }
          nextParts.push({ str: snip, highlightId: h.id });
          const rest = seg.str.slice(idx + snip.length);
          if (rest) nextParts.push({ str: rest, highlightId: null });
        }
      }
      parts.splice(0, parts.length, ...nextParts);
    }

    return parts.map((p, idx) =>
      p.highlightId ? (
        <mark
          key={`${p.highlightId}-${idx}`}
          className="exam-highlight cursor-pointer hover:bg-[#FDE047] transition-colors"
          title={t("clearHighlight")}
          onClick={() => handleRemoveSingleHighlight(p.highlightId!)}
        >
          {p.str}
        </mark>
      ) : (
        <React.Fragment key={idx}>{p.str}</React.Fragment>
      )
    );
  }

  return (
    <ExamShell
      attemptId={initialState.attempt.id}
      studentName={initialState.student?.fullName ?? "Student"}
      studentLoginId={initialState.student?.loginId ?? ""}
      examTitle={initialState.test.title}
      studyCategory={initialState.practiceMode ? "practice" : "mock"}
      studyModule="reading"
      sectionId={activeSection?.id}
      sectionTitle={activeSection?.title ?? `Passage ${activePassageIdx + 1}`}
      serverNow={initialState.serverNow}
      expiresAt={initialState.attempt.expiresAt}
      saveStatus={saveStatus}
      submitting={submitting}
      lockViewport
      answeredCount={answeredCount}
      totalQuestions={allQuestions.length}
      flaggedCount={Object.values(flagged).filter(Boolean).length}
      onSubmit={() => void handleSubmit(false)}
      onAutoExpire={() => void handleSubmit(true)}
      bottomBar={
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {sections.map((sec, idx) => {
                const secQs = sec.questionGroups.flatMap((g) => g.questions);
                const secAns = secQs.filter((q) => Boolean(answeredMap[q.id])).length;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setActivePassageIdx(idx);
                      setActiveQuestionNum(secQs[0]?.number ?? null);
                      setSelectionPopup(null);
                      lastFragmentsRef.current = null;
                    }}
                    className={cn(
                      "rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border-2 border-b-[3px] active:translate-y-[1px]",
                      activePassageIdx === idx
                        ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary-lip)]"
                        : "bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border-subtle)] border-b-[var(--border-lip)] hover:bg-[var(--soft-accent-bg)] hover:text-[var(--soft-accent-ink)]"
                    )}
                  >
                    {t("passageLabel", { number: idx + 1 })}{" "}
                    <span className="opacity-80 tabular-nums">
                      · {secAns}/{secQs.length}
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-bold text-[var(--text-muted)] tabular-nums whitespace-nowrap shrink-0">
              {t("answeredProgress", {
                answered: answeredCount,
                total: allQuestions.length,
              })}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-nowrap overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden items-center gap-1.5 flex-1">
              {activeSectionQuestions.map((q) => {
                const isAnswered = Boolean(answeredMap[q.id]);
                const isFlagged = Boolean(flagged[q.id]);
                const isCurrent = activeQuestionNum === q.number;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => jumpToQuestion(q.number)}
                    className={cn(
                      "relative h-9 min-w-9 shrink-0 rounded-xl text-xs font-extrabold px-2 cursor-pointer border-2 border-b-[3px] active:translate-y-[1px] transition-all tabular-nums",
                      isAnswered
                        ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary-lip)]"
                        : "bg-[var(--bg-card)] text-[var(--text-ink)] border-[var(--border-subtle)] border-b-[var(--border-lip)] hover:border-[var(--brand-primary)]/60",
                      isCurrent &&
                        "ring-2 ring-[var(--brand-cta)] ring-offset-1 ring-offset-[var(--bg-chrome)]"
                    )}
                  >
                    {q.number}
                    {isFlagged && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 h-2 w-2 rounded-full bg-[var(--brand-cta)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => stepQuestion(-1)}
                className="inline-flex h-9 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-card)] px-2.5 text-xs font-bold text-[var(--text-ink)] hover:bg-[var(--bg-paper)] active:translate-y-[1px] cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {t("prevShort")}
              </button>
              <button
                type="button"
                onClick={() => stepQuestion(1)}
                className="inline-flex h-9 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-card)] px-2.5 text-xs font-bold text-[var(--text-ink)] hover:bg-[var(--bg-paper)] active:translate-y-[1px] cursor-pointer"
              >
                {t("nextShort")}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      }
    >
      {/* Floating Selection Popover (CD-IELTS style) */}
      {selectionPopup && (
        <div
          style={{
            top: `${selectionPopup.top}px`,
            left: `${selectionPopup.left}px`,
          }}
          className="fixed z-50 -translate-x-1/2 flex items-center gap-1 rounded-xl border border-[#E4E2DA] bg-[#0C3F30] px-1.5 py-1 text-white shadow-xl"
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyHighlightFragments(selectionPopup.fragments)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Highlighter className="h-3.5 w-3.5 text-[#FEF08A]" />
            {t("highlightText")}
          </button>
          <span className="h-4 w-px bg-white/20" />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const snippet = selectionPopup.fragments
                .map((f) => f.text)
                .join(" ")
                .slice(0, 140);
              setNotesOpen(true);
              setNoteDraft((prev) => (prev ? prev : `"${snippet}" — `));
              setSelectionPopup(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap"
          >
            <StickyNote className="h-3.5 w-3.5 text-[#E5C873]" />
            {t("passageNotes")}
          </button>
        </div>
      )}

      {/* Reading Toolbar */}
      <div className="shrink-0 bg-[var(--bg-chrome)] border-b-2 border-[var(--border-subtle)] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3 transition-colors duration-150">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleHighlightSelection}
          >
            <Highlighter className="h-3.5 w-3.5" />
            {t("highlightText")}
            <kbd className="hidden md:inline-flex items-center justify-center rounded border border-[var(--soft-accent-border)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--soft-accent-ink)] leading-none">
              H
            </kbd>
          </Button>
          {currentAn.highlights.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClearHighlights}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("clearHighlight")} ({currentAn.highlights.length})
            </Button>
          )}
          <Button
            variant={notesOpen ? "primary" : "outline"}
            size="sm"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setNotesOpen(!notesOpen)}
          >
            <StickyNote className="h-3.5 w-3.5" />
            {t("passageNotes")} ({currentAn.notes.length})
            <kbd className="hidden md:inline-flex items-center justify-center rounded border border-current/25 bg-black/10 px-1.5 py-0.5 text-[10px] font-bold leading-none">
              N
            </kbd>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs shrink-0">
          <ThemePicker compact />
          <div className="inline-flex items-center rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
            {(
              [
                { id: "sm", label: "A-" },
                { id: "md", label: "A" },
                { id: "lg", label: "A+" },
              ] as const
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                aria-label={`${t("fontSize")}: ${sz.label}`}
                onClick={() => setFontSize(sz.id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-extrabold cursor-pointer transition-colors",
                  fontSize === sz.id
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                )}
              >
                {sz.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mobile Sticky [ Passage | Questions ] Segmented Switcher */}
      <div className="lg:hidden sticky top-16 z-20 shrink-0 bg-[var(--bg-chrome)] border-b-2 border-[var(--border-subtle)] px-4 py-2">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-canvas)] p-1 border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setMobilePane("passage")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer",
              mobilePane === "passage"
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
            )}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {t("passageTab")}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("questions")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer tabular-nums",
              mobilePane === "questions"
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
            )}
          >
            <ListChecks className="h-3.5 w-3.5" />
            {t("questionsTab")} ({answeredCount}/{allQuestions.length})
          </button>
        </div>
      </div>

      {/* Split Screen Passage & Questions */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 lg:overflow-hidden">
        {/* Left: Passage */}
        <section
          ref={passageContainerRef}
          onMouseUp={captureSelectionFromDom}
          onTouchEnd={captureSelectionFromDom}
          onKeyUp={captureSelectionFromDom}
          onScroll={() => setSelectionPopup(null)}
          className={cn(
            "flex-1 min-h-0 border-b lg:border-b-0 lg:border-r-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] lg:overflow-y-auto p-4 sm:p-6 space-y-4 select-text transition-colors duration-150",
            mobilePane !== "passage" && "hidden lg:block"
          )}
        >
          {notesOpen && (
            <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3 mb-4">
              <div className="text-xs font-extrabold uppercase text-[var(--soft-accent-ink)]">
                {t("passageNotes")}
              </div>
              <div className="flex gap-2">
                <Textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  className="min-h-[64px] bg-[var(--bg-card)]"
                  placeholder={t("passageNotePlaceholder")}
                />
                <Button variant="primary" size="sm" onClick={handleAddNote}>
                  +
                </Button>
              </div>
              {currentAn.notes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-[var(--bg-card)] p-2.5 text-xs border border-[var(--border-subtle)] text-[var(--text-ink)]"
                >
                  <span>{n.text}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveNote(n.id)}
                    className="text-[var(--danger-soft-ink)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeSection?.passage ? (
            <>
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--gold-soft-ink)]">
                  {t("passageLabel", { number: activePassageIdx + 1 })}
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-ink)] mt-2">
                  {activeSection.passage.title}
                </h2>
                {activeSection.passage.subtitle && (
                  <p className="text-sm italic text-[var(--text-muted)] mt-1">
                    {activeSection.passage.subtitle}
                  </p>
                )}
                {activeSection.passage.intro && (
                  <p className="text-sm font-medium text-[var(--text-muted)] mt-2">
                    {activeSection.passage.intro}
                  </p>
                )}
              </div>

              {activeSection.passage.imageFileId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${activeSection.passage.imageFileId}`}
                  alt={activeSection.passage.title}
                  className="max-h-72 rounded-xl border border-[var(--border-subtle)]"
                />
              )}

              <div
                className={cn(
                  "space-y-4 leading-relaxed text-[var(--text-body)] select-text",
                  fontSize === "sm" && "text-sm",
                  fontSize === "md" && "text-[15px]",
                  fontSize === "lg" && "text-base"
                )}
              >
                {paragraphs.map((p, idx) => (
                  <p key={idx} data-paragraph-idx={idx} className="whitespace-pre-line">
                    {p.label && (
                      <strong className="text-[var(--soft-accent-ink)] mr-2 select-none">
                        {p.label}
                      </strong>
                    )}
                    <span data-paragraph-text="1">
                      {renderHighlightedText(p.text, idx)}
                    </span>
                  </p>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">{activeSection?.instructions}</p>
          )}
        </section>

        {/* Right: Questions */}
        <section
          className={cn(
            "flex-1 min-h-0 lg:overflow-y-auto p-4 sm:p-6 space-y-5 bg-[var(--bg-canvas)]",
            fontSize === "sm" && "text-sm",
            fontSize === "lg" && "text-base",
            mobilePane !== "questions" && "hidden lg:block"
          )}
        >
          {activeSection?.questionGroups.map((grp) => (
            <QuestionGroupRenderer
              key={grp.id}
              group={grp}
              answers={answers}
              flagged={flagged}
              onAnswerChange={setQuestionAnswer}
              onToggleFlag={toggleQuestionFlag}
            />
          ))}
        </section>
      </div>
    </ExamShell>
  );
}
