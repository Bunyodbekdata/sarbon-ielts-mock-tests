"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Clock, CloudOff, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DarkModeToggle } from "@/components/student/ThemePicker";
import { StudyTimeTracker } from "@/components/student/StudyTimeTracker";
import type { StudyModule } from "@/lib/study-activity-bus";

export type SaveStatus = "saved" | "saving" | "offline";

interface ExamShellProps {
  attemptId: string;
  studentName: string;
  studentLoginId: string;
  examTitle: string;
  studyCategory?: "mock" | "practice";
  studyModule?: StudyModule;
  sectionId?: string;
  sectionTitle?: string;
  serverNow: number;
  expiresAt: number | null;
  saveStatus: SaveStatus;
  submitting: boolean;
  onSubmit: () => void;
  onAutoExpire: () => void;
  submitDisabled?: boolean;
  lockViewport?: boolean;
  answeredCount?: number;
  totalQuestions?: number;
  flaggedCount?: number;
  children: React.ReactNode;
  bottomBar?: React.ReactNode;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0
    ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;
}

export function ExamShell({
  attemptId,
  studentName,
  studentLoginId,
  examTitle,
  studyCategory = "mock",
  studyModule,
  sectionId,
  sectionTitle,
  serverNow,
  expiresAt,
  saveStatus,
  submitting,
  onSubmit,
  onAutoExpire,
  submitDisabled,
  lockViewport = false,
  answeredCount,
  totalQuestions,
  flaggedCount = 0,
  children,
  bottomBar,
}: ExamShellProps) {
  const t = useTranslations("exam");
  const tCommon = useTranslations("common");

  // Compute server-client clock skew inside effect per serverNow update
  const skewRef = useRef<number>(0);
  useEffect(() => {
    skewRef.current = serverNow - Date.now();
  }, [serverNow]);

  const [remainingMs, setRemainingMs] = useState<number>(() =>
    expiresAt ? Math.max(0, expiresAt - serverNow) : 0
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [tabWarning, setTabWarning] = useState(false);
  const expiredTriggeredRef = useRef(false);

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => {
      const serverEstNow = Date.now() + skewRef.current;
      const rem = Math.max(0, expiresAt - serverEstNow);
      setRemainingMs(rem);
      if (rem === 0 && !expiredTriggeredRef.current) {
        expiredTriggeredRef.current = true;
        onAutoExpire();
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [expiresAt, onAutoExpire]);

  useEffect(() => {
    const logEvent = (type: string) => {
      fetch(`/api/exam/${attemptId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, meta: { at: Date.now() } }),
        keepalive: true,
      }).catch(() => {});
    };

    const onVisibility = () => {
      if (document.hidden) {
        setTabWarning(true);
        logEvent("visibility_hidden");
      }
    };
    const onOnline = () => {
      logEvent("reconnect");
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [attemptId]);

  const isLowTime = expiresAt !== null && remainingMs < 5 * 60_000;
  const isCritical = expiresAt !== null && remainingMs < 60_000;

  return (
    <div
      data-exam-surface="true"
      className={cn(
        "min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-ink)] transition-colors duration-150",
        lockViewport && "lg:h-screen lg:overflow-hidden"
      )}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <StudyTimeTracker
        category={studyCategory}
        module={studyModule}
        attemptId={attemptId}
        testTitle={examTitle}
        sectionId={sectionId}
        sectionTitle={sectionTitle}
        activeWindowMs={studyModule === "listening" ? 150_000 : 65_000}
      />
      {/* Top Examination Bar */}
      <header className="sticky top-0 z-30 h-16 shrink-0 bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)] px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="hidden sm:flex flex-col leading-none pr-3 border-r border-white/15">
            <span className="text-sm font-extrabold tracking-[0.14em]">
              SARBON
            </span>
            <span className="text-[9px] font-semibold tracking-[0.18em] text-[var(--brand-cta)] mt-0.5">
              IELTS MOCK
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{examTitle}</div>
            <div className="text-xs text-[var(--brand-topbar-sub)] truncate">
              {t("candidate")}: {studentName} ({studentLoginId})
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <DarkModeToggle variant="dark" />
          {/* Save status (always visible dot on mobile, full pill on sm+) */}
          <div
            data-testid="exam-save-status"
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-[10px] px-2.5 sm:px-3 text-xs font-medium",
              saveStatus === "saved" && "bg-white/10 text-[var(--brand-topbar-sub)]",
              saveStatus === "saving" && "bg-white/15 text-[var(--brand-topbar-text)]",
              saveStatus === "offline" && "bg-[var(--danger-soft-bg)] text-[var(--danger-soft-ink)]"
            )}
          >
            {saveStatus === "saved" && (
              <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
            )}
            {saveStatus === "saving" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            )}
            {saveStatus === "offline" && <CloudOff className="h-3.5 w-3.5 shrink-0" />}
            <span className="hidden sm:inline">
              {saveStatus === "saved"
                ? t("saveStatusSaved")
                : saveStatus === "saving"
                  ? t("saveStatusSaving")
                  : t("saveStatusOffline")}
            </span>
          </div>

          {/* Countdown Timer */}
          {expiresAt !== null && (
            <div
              data-testid="exam-timer"
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 font-mono text-sm font-bold",
                isCritical
                  ? "bg-[#C2413B] text-white"
                  : isLowTime
                    ? "bg-[var(--brand-cta)] text-[var(--brand-cta-ink)]"
                    : "bg-white/15 text-[var(--brand-topbar-text)]"
              )}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span className="tabular-nums">{formatCountdown(remainingMs)}</span>
            </div>
          )}

          <Button
            variant="gold"
            size="sm"
            disabled={submitting || submitDisabled}
            onClick={() => setConfirmOpen(true)}
            data-testid="exam-finish-btn"
          >
            {t("finishAndSubmit")}
          </Button>
        </div>
      </header>

      {tabWarning && (
        <div className="shrink-0 bg-[var(--gold-soft-bg)] border-b border-[var(--gold-soft-border)] px-4 py-2 text-xs font-semibold text-[var(--gold-soft-ink)] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {t("tabLeaveWarning")}
          </span>
          <button
            type="button"
            onClick={() => setTabWarning(false)}
            className="underline cursor-pointer shrink-0 font-bold"
          >
            {tCommon("close")}
          </button>
        </div>
      )}

      {/* Main Content */}
      <main
        className={cn(
          "flex-1 flex flex-col min-h-0",
          lockViewport && "lg:overflow-hidden"
        )}
      >
        {children}
      </main>

      {/* Bottom Question / Section Navigator */}
      {bottomBar && (
        <footer className="sticky bottom-0 z-20 shrink-0 bg-[var(--bg-chrome)] border-t border-[var(--border-subtle)] px-4 py-2.5 transition-colors duration-150">
          {bottomBar}
        </footer>
      )}

      {/* Confirm Submit Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !submitting) setConfirmOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-submit-title"
            aria-describedby="exam-submit-desc"
            className="w-full max-w-md sarbon-card p-6 space-y-4"
          >
            <h2
              id="exam-submit-title"
              className="text-lg font-extrabold text-[var(--text-ink)]"
            >
              {t("confirmSubmitTitle")}
            </h2>
            <p id="exam-submit-desc" className="text-sm text-[var(--text-muted)]">
              {t("confirmSubmitBody")}
            </p>

            {typeof answeredCount === "number" &&
              typeof totalQuestions === "number" &&
              answeredCount < totalQuestions && (
                <div className="rounded-xl border-2 border-[var(--gold-soft-border)] bg-[var(--gold-soft-bg)] px-4 py-3 text-sm text-[var(--gold-soft-ink)]">
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>
                      {t("confirmSubmitUnanswered", {
                        count: totalQuestions - answeredCount,
                        total: totalQuestions,
                      })}
                    </span>
                  </div>
                  {flaggedCount > 0 && (
                    <p className="mt-1.5 pl-6 text-xs">
                      {t("confirmSubmitFlagged", { count: flaggedCount })}
                    </p>
                  )}
                </div>
              )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                autoFocus
                onClick={() => setConfirmOpen(false)}
                disabled={submitting}
              >
                {tCommon("cancel")}
              </Button>
              <Button
                variant="primary"
                disabled={submitting}
                data-testid="exam-confirm-submit-btn"
                onClick={() => {
                  setConfirmOpen(false);
                  onSubmit();
                }}
              >
                {submitting ? tCommon("loading") : tCommon("submit")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
