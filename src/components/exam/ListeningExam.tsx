"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  Headphones,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Volume2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ExamShell } from "./ExamShell";
import { QuestionGroupRenderer } from "./QuestionGroupRenderer";
import { useExamAutosave } from "@/lib/exam/useExamAutosave";
import { emitAudioStudyBeat } from "@/lib/study-activity-bus";
import type { ExamStateSingle } from "@/lib/exam/types";

interface ListeningExamProps {
  initialState: ExamStateSingle;
  onSubmitted: () => void;
}

export function ListeningExam({
  initialState,
  onSubmitted,
}: ListeningExamProps) {
  const t = useTranslations("exam");
  const tCommon = useTranslations("common");
  const { toast } = useToast();
  const {
    answers,
    flagged,
    saveStatus,
    setQuestionAnswer,
    toggleQuestionFlag,
    flushNow,
  } = useExamAutosave(initialState);

  const isPractice = initialState.practiceMode === true;

  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const [activeQuestionNum, setActiveQuestionNum] = useState<number | null>(
    () => initialState.sections[0]?.questionGroups[0]?.questions[0]?.number ?? null
  );
  const [volume, setVolume] = useState(0.9);
  const [audioStarted, setAudioStarted] = useState(false);
  const [playingPartIdx, setPlayingPartIdx] = useState(0);
  const [audioFinished, setAudioFinished] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastValidTimeRef = useRef<number>(0);
  const programmaticSeekRef = useRef<boolean>(false);
  const submittedRef = useRef<boolean>(false);
  const mountTimeRef = useRef<number>(0);
  const localAudioStartAtRef = useRef<number | null>(null);
  const loadedHandlerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    mountTimeRef.current = Date.now();
    const audioEl = audioRef.current;
    return () => {
      if (audioEl && loadedHandlerRef.current) {
        audioEl.removeEventListener("loadedmetadata", loadedHandlerRef.current);
      }
    };
  }, []);

  const sections = initialState.sections;
  const allQuestions = useMemo(
    () => sections.flatMap((s) => s.questionGroups.flatMap((g) => g.questions)),
    [sections]
  );

  const audioSections = useMemo(
    () =>
      sections
        .map((sec, idx) => ({ sec, idx }))
        .filter(({ sec }) => Boolean(sec.audioFileId)),
    [sections]
  );
  const isCombinedAudio = audioSections.length === 1;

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

  // Compute resume offset from live elapsed ms, skipping sections without audioFileId
  const computeTargetFromElapsed = useCallback(
    (elapsedMs: number) => {
      if (audioSections.length === 0) {
        return { partIdx: 0, offsetSec: 0, finished: true };
      }
      const safeElapsed = Math.max(0, elapsedMs);

      if (audioSections.length === 1) {
        const only = audioSections[0];
        if (
          only.sec.audioDurationMs &&
          only.sec.audioDurationMs > 0 &&
          safeElapsed >= only.sec.audioDurationMs
        ) {
          return { partIdx: only.idx, offsetSec: 0, finished: true };
        }
        return {
          partIdx: only.idx,
          offsetSec: safeElapsed / 1000,
          finished: false,
        };
      }

      let rem = safeElapsed;
      for (let i = 0; i < audioSections.length; i++) {
        const { sec, idx } = audioSections[i];
        const durMs =
          sec.audioDurationMs && sec.audioDurationMs > 0
            ? sec.audioDurationMs
            : null;
        if (durMs === null) {
          return { partIdx: idx, offsetSec: rem / 1000, finished: false };
        }
        if (rem < durMs) {
          return { partIdx: idx, offsetSec: rem / 1000, finished: false };
        }
        rem -= durMs;
      }
      return {
        partIdx: audioSections[audioSections.length - 1].idx,
        offsetSec: 0,
        finished: true,
      };
    },
    [audioSections]
  );

  const logEvent = useCallback(
    (type: string, meta: Record<string, unknown> = {}) => {
      fetch(`/api/exam/${initialState.attempt.id}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, meta }),
        keepalive: true,
      }).catch(() => {});
    },
    [initialState.attempt.id]
  );

  const startOrResumeAudio = useCallback(
    async (isRetry = false) => {
      const audio = audioRef.current;
      if (!audio) return;

      setAudioError(false);

      let liveElapsedMs = 0;
      if (initialState.audioElapsedMs !== null) {
        const sinceMount =
          mountTimeRef.current > 0
            ? Math.max(0, Date.now() - mountTimeRef.current)
            : 0;
        liveElapsedMs = initialState.audioElapsedMs + sinceMount;
      } else if (isRetry && localAudioStartAtRef.current !== null) {
        liveElapsedMs = Math.max(0, Date.now() - localAudioStartAtRef.current);
      } else {
        localAudioStartAtRef.current = Date.now();
        await fetch(`/api/exam/${initialState.attempt.id}/events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "audio_start" }),
        }).catch(() => {});
      }

      const target = computeTargetFromElapsed(liveElapsedMs);
      const { partIdx, offsetSec, finished } = target;

      setAudioStarted(true);
      setIsPaused(false);
      setAudioFinished(false);
      if (!isRetry) {
        setActiveTab(partIdx);
      }
      setPlayingPartIdx(partIdx);

      if (finished || !sections[partIdx]?.audioFileId) {
        programmaticSeekRef.current = false;
        setAudioFinished(true);
        return;
      }

      if (loadedHandlerRef.current) {
        audio.removeEventListener("loadedmetadata", loadedHandlerRef.current);
        loadedHandlerRef.current = null;
      }

      const onLoaded = () => {
        audio.removeEventListener("loadedmetadata", onLoaded);
        if (loadedHandlerRef.current === onLoaded) {
          loadedHandlerRef.current = null;
        }
        const dur = audio.duration;
        if (Number.isFinite(dur) && dur > 0) {
          setDurationSec(dur);
        }
        if (
          !isPractice &&
          offsetSec > 0 &&
          Number.isFinite(dur) &&
          dur > 0 &&
          offsetSec >= dur
        ) {
          programmaticSeekRef.current = false;
          setAudioFinished(true);
          return;
        }
        if (!isPractice && offsetSec > 0 && Math.abs(audio.currentTime - offsetSec) >= 0.1) {
          programmaticSeekRef.current = true;
          lastValidTimeRef.current = offsetSec;
          audio.currentTime = offsetSec;
        } else {
          programmaticSeekRef.current = false;
          lastValidTimeRef.current = 0;
        }
        audio.play().catch(() => {});
      };

      loadedHandlerRef.current = onLoaded;
      audio.addEventListener("loadedmetadata", onLoaded);
      audio.volume = volume;
      programmaticSeekRef.current = true;
      const baseSrc = `/api/exam/${initialState.attempt.id}/audio/${sections[partIdx].id}`;
      audio.src = isRetry ? `${baseSrc}?r=${Date.now()}` : baseSrc;
      audio.load();
    },
    [
      computeTargetFromElapsed,
      initialState.attempt.id,
      initialState.audioElapsedMs,
      isPractice,
      sections,
      volume,
    ]
  );

  const switchPracticePartAudio = useCallback(
    (partIdx: number) => {
      if (!isPractice) return;
      const sec = sections[partIdx];
      if (!sec?.audioFileId) return;
      const audio = audioRef.current;
      if (!audio) return;
      setAudioError(false);
      setAudioFinished(false);
      setAudioStarted(true);
      setPlayingPartIdx(partIdx);
      setCurrentSec(0);
      setDurationSec(sec.audioDurationMs ? sec.audioDurationMs / 1000 : 0);
      setIsPaused(false);
      audio.src = `/api/exam/${initialState.attempt.id}/audio/${sec.id}`;
      audio.volume = volume;
      audio.load();
      audio.play().catch(() => {});
    },
    [initialState.attempt.id, isPractice, sections, volume]
  );

  const togglePracticePause = useCallback(() => {
    if (!isPractice) return;
    const audio = audioRef.current;
    if (!audio) return;
    if (!audioStarted) {
      void startOrResumeAudio(false);
      return;
    }
    if (audio.paused || audioFinished) {
      if (audioFinished) {
        audio.currentTime = 0;
        setAudioFinished(false);
      }
      audio.play().catch(() => {});
      setIsPaused(false);
    } else {
      audio.pause();
      setIsPaused(true);
    }
  }, [audioFinished, audioStarted, isPractice, startOrResumeAudio]);

  const seekPracticeBy = useCallback(
    (deltaSec: number) => {
      if (!isPractice) return;
      const audio = audioRef.current;
      if (!audio || !audioStarted) return;
      const dur = Number.isFinite(audio.duration) ? audio.duration : durationSec;
      const next = Math.max(0, Math.min(dur || 0, audio.currentTime + deltaSec));
      audio.currentTime = next;
      setCurrentSec(next);
      if (audioFinished && next < dur) {
        setAudioFinished(false);
      }
    },
    [audioFinished, audioStarted, durationSec, isPractice]
  );

  const seekPracticeTo = useCallback(
    (targetSec: number) => {
      if (!isPractice) return;
      const audio = audioRef.current;
      if (!audio || !audioStarted) return;
      audio.currentTime = targetSec;
      setCurrentSec(targetSec);
      if (audioFinished) {
        setAudioFinished(false);
      }
    },
    [audioFinished, audioStarted, isPractice]
  );

  const formatAudioClock = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (isPractice) return;
    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      const noop = () => {};
      try {
        navigator.mediaSession.setActionHandler("pause", noop);
        navigator.mediaSession.setActionHandler("seekbackward", noop);
        navigator.mediaSession.setActionHandler("seekforward", noop);
        navigator.mediaSession.setActionHandler("seekto", noop);
      } catch {}
    }
  }, [isPractice]);

  const handleSubmit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      if (audioRef.current) {
        audioRef.current.pause();
      }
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

  const activeSection = sections[activeTab];
  const activeTabQuestions = useMemo(
    () =>
      activeSection
        ? activeSection.questionGroups.flatMap((g) => g.questions)
        : allQuestions,
    [activeSection, allQuestions]
  );

  const jumpToQuestion = useCallback((qNumber: number) => {
    setActiveQuestionNum(qNumber);
    window.setTimeout(() => {
      document
        .getElementById(`exam-q-${qNumber}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 30);
  }, []);

  const stepQuestion = useCallback(
    (delta: -1 | 1) => {
      if (activeTabQuestions.length === 0) return;
      const idx = activeTabQuestions.findIndex(
        (q) => q.number === activeQuestionNum
      );
      const nextIdx =
        idx === -1
          ? delta > 0
            ? 0
            : activeTabQuestions.length - 1
          : Math.max(0, Math.min(activeTabQuestions.length - 1, idx + delta));
      jumpToQuestion(activeTabQuestions[nextIdx].number);
    },
    [activeQuestionNum, activeTabQuestions, jumpToQuestion]
  );

  return (
    <ExamShell
      attemptId={initialState.attempt.id}
      studentName={initialState.student?.fullName ?? "Student"}
      studentLoginId={initialState.student?.loginId ?? ""}
      examTitle={initialState.test.title}
      studyCategory={isPractice ? "practice" : "mock"}
      studyModule="listening"
      sectionId={activeSection?.id}
      sectionTitle={activeSection?.title ?? `Part ${activeTab + 1}`}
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
                      setActiveTab(idx);
                      setActiveQuestionNum(secQs[0]?.number ?? null);
                      if (
                        isPractice &&
                        audioStarted &&
                        !isCombinedAudio &&
                        sec.audioFileId &&
                        idx !== playingPartIdx
                      ) {
                        switchPracticePartAudio(idx);
                      }
                    }}
                    className={cn(
                      "rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border-2 border-b-[3px] active:translate-y-[1px]",
                      activeTab === idx
                        ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--brand-primary-lip)]"
                        : "bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border-subtle)] border-b-[var(--border-lip)] hover:bg-[var(--soft-accent-bg)] hover:text-[var(--soft-accent-ink)]"
                    )}
                  >
                    {t("partLabel", { number: idx + 1 })}{" "}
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
              {activeTabQuestions.map((q) => {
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
      {/* Hidden controlled audio element — NEVER exposes controls */}
      <audio
        ref={audioRef}
        preload="auto"
        className="hidden"
        onTimeUpdate={() => {
          const a = audioRef.current;
          if (!a) return;
          if (isPractice) {
            setCurrentSec(a.currentTime);
            if (Number.isFinite(a.duration) && a.duration > 0) {
              setDurationSec(a.duration);
            }
            return;
          }
          if (!programmaticSeekRef.current) {
            lastValidTimeRef.current = a.currentTime;
          }
          if (!a.paused && !a.ended) {
            emitAudioStudyBeat();
          }
        }}
        onLoadedMetadata={() => {
          const a = audioRef.current;
          if (a && Number.isFinite(a.duration) && a.duration > 0) {
            setDurationSec(a.duration);
          }
        }}
        onPlay={() => {
          if (isPractice) setIsPaused(false);
        }}
        onPause={() => {
          if (isPractice) {
            setIsPaused(true);
            return;
          }
          const a = audioRef.current;
          if (
            a &&
            !a.ended &&
            !submittedRef.current &&
            audioStarted &&
            !audioFinished &&
            !audioError
          ) {
            logEvent("pause_blocked", { part: playingPartIdx + 1 });
            a.play().catch(() => {});
          }
        }}
        onSeeking={() => {
          if (isPractice) return;
          const a = audioRef.current;
          if (!a || programmaticSeekRef.current) return;
          if (Math.abs(a.currentTime - lastValidTimeRef.current) < 0.5) return;
          programmaticSeekRef.current = true;
          a.currentTime = lastValidTimeRef.current;
          logEvent("seek_blocked", { part: playingPartIdx + 1 });
        }}
        onSeeked={() => {
          programmaticSeekRef.current = false;
        }}
        onError={() => {
          if (audioStarted && !audioFinished && !submittedRef.current) {
            programmaticSeekRef.current = false;
            setAudioError(true);
          }
        }}
        onEnded={() => {
          const nextAudio = audioSections.find(
            (item) => item.idx > playingPartIdx
          );
          if (nextAudio) {
            setPlayingPartIdx(nextAudio.idx);
            setActiveTab(nextAudio.idx);
            const a = audioRef.current;
            if (a) {
              programmaticSeekRef.current = false;
              lastValidTimeRef.current = 0;
              a.src = `/api/exam/${initialState.attempt.id}/audio/${nextAudio.sec.id}`;
              a.load();
              a.play().catch(() => {});
            }
          } else {
            setAudioFinished(true);
          }
        }}
      />

      {/* Audio status, Practice controls & volume strip */}
      <div className="shrink-0 bg-[var(--bg-chrome)] border-b-2 border-[var(--border-subtle)] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {isPractice ? (
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={togglePracticePause}
              data-testid="practice-audio-toggle-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[3px] px-3 text-xs font-extrabold text-[var(--brand-primary-text)] hover:opacity-95 active:translate-y-[1px] transition-all cursor-pointer shrink-0"
            >
              {!audioStarted || isPaused || audioFinished ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  {t("practicePlay")}
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  {t("practicePause")}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => seekPracticeBy(-10)}
              disabled={!audioStarted}
              aria-label="-10s"
              className="inline-flex h-9 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-card)] px-2.5 text-xs font-bold text-[var(--text-ink)] hover:bg-[var(--bg-paper)] disabled:opacity-45 cursor-pointer shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              10s
            </button>
            <button
              type="button"
              onClick={() => seekPracticeBy(10)}
              disabled={!audioStarted}
              aria-label="+10s"
              className="inline-flex h-9 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-card)] px-2.5 text-xs font-bold text-[var(--text-ink)] hover:bg-[var(--bg-paper)] disabled:opacity-45 cursor-pointer shrink-0"
            >
              10s
              <RotateCw className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center gap-2 flex-1 min-w-[160px] max-w-md">
              <span className="text-[11px] font-mono font-bold text-[var(--text-muted)] tabular-nums shrink-0">
                {formatAudioClock(currentSec)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(durationSec))}
                step={1}
                value={Math.min(Math.floor(currentSec), Math.max(1, Math.floor(durationSec)))}
                disabled={!audioStarted || durationSec <= 0}
                onChange={(e) => seekPracticeTo(Number.parseFloat(e.target.value))}
                aria-label="Seek audio"
                className="flex-1 accent-[var(--brand-primary)] cursor-pointer"
              />
              <span className="text-[11px] font-mono font-bold text-[var(--text-muted)] tabular-nums shrink-0">
                {formatAudioClock(durationSec)}
              </span>
            </div>

            <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--soft-accent-ink)] shrink-0">
              <Headphones className="h-3 w-3" />
              {isCombinedAudio
                ? t("practiceAudioBadge")
                : t("playingPart", {
                    current: playingPartIdx + 1,
                    total: sections.length,
                  })}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-xs font-semibold text-[var(--soft-accent-ink)] min-w-0">
            <Headphones className="h-4 w-4 shrink-0 text-[var(--brand-cta)]" />
            <span className="leading-snug">
              {audioFinished
                ? t("audioCompleted")
                : audioStarted
                  ? `${
                      isCombinedAudio
                        ? t("playingCombinedAudio")
                        : t("playingPart", {
                            current: playingPartIdx + 1,
                            total: sections.length,
                          })
                    } • ${t("listeningWarning")}`
                  : t("listeningWarning")}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] shrink-0">
          <Volume2 className="h-4 w-4 shrink-0 text-[var(--soft-accent-ink)]" />
          <span>{t("volume")}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number.parseFloat(e.target.value))}
            aria-label={t("volume")}
            className="w-24 accent-[var(--brand-primary)]"
          />
        </div>
      </div>

      {/* Audio Error Retry Banner */}
      {audioError && (
        <div className="shrink-0 bg-[var(--danger-soft-bg)] border-b border-[var(--danger-soft-border)] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-[var(--danger-soft-ink)]">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {t("audioLoadError")}
          </span>
          <Button
            variant="danger"
            size="sm"
            onClick={() => void startOrResumeAudio(true)}
            data-testid="listening-retry-audio-btn"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tCommon("retry")}
          </Button>
        </div>
      )}

      {/* Start / Resume Audio Overlay */}
      {!audioStarted && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="sarbon-card max-w-md w-full p-7 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)]">
              <Headphones className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-extrabold text-[var(--text-ink)]">
              {initialState.audioElapsedMs !== null
                ? t("resumeAudioPrompt")
                : initialState.test.title}
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              {isPractice ? t("practiceListeningHint") : t("listeningWarning")}
            </p>
            <Button
              variant="gold"
              size="lg"
              onClick={() => void startOrResumeAudio(false)}
              data-testid="listening-start-audio-btn"
              className="w-full uppercase tracking-wide text-xs font-extrabold"
            >
              {initialState.audioElapsedMs !== null
                ? t("resumeAudioButton")
                : t("startListeningAudio")}
            </Button>
          </div>
        </div>
      )}

      {/* Questions Area */}
      <div className="flex-1 min-h-0 lg:overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-4xl w-full mx-auto space-y-5">
          {activeSection && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-[var(--soft-accent-ink)]">
                  {activeSection.title}
                </h2>
              </div>
              {activeSection.questionGroups.map((grp) => (
                <QuestionGroupRenderer
                  key={grp.id}
                  group={grp}
                  answers={answers}
                  flagged={flagged}
                  onAnswerChange={setQuestionAnswer}
                  onToggleFlag={toggleQuestionFlag}
                />
              ))}
            </>
          )}
        </div>
      </div>
    </ExamShell>
  );
}
