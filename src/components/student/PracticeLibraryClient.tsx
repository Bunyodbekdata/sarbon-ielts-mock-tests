"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BookOpen,
  Check,
  Clock,
  Headphones,
  Mic,
  PenTool,
  Sparkles,
  Loader2,
  ChevronRight,
} from "lucide-react";
import type {
  PracticeModule,
  PracticeModuleItem,
  StudentPracticeCatalog,
} from "@/server/student/queries";
import { useToast } from "@/components/ui/toast";
import { cn, formatBand } from "@/lib/utils";

const MODULE_ORDER: PracticeModule[] = [
  "listening",
  "reading",
  "writing",
  "speaking",
];

const MODULE_SHORT_LABELS: Record<PracticeModule, string> = {
  listening: "Listening",
  reading: "Reading",
  writing: "Writing",
  speaking: "Speaking",
};

const MODULE_ICONS: Record<PracticeModule, typeof Headphones> = {
  listening: Headphones,
  reading: BookOpen,
  writing: PenTool,
  speaking: Mic,
};

export function PracticeLibraryClient({
  catalog,
}: {
  catalog: StudentPracticeCatalog;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const defaultBookId =
    catalog.cambridgeBooks[0]?.id ??
    (catalog.sarbonExtra.length > 0 ? "sarbon-extra" : "cambridge-19");

  const [selectedBookId, setSelectedBookId] = useState<string>(defaultBookId);
  const [startingTestId, setStartingTestId] = useState<string | null>(null);

  const activeCambridgeBook = catalog.cambridgeBooks.find(
    (b) => b.id === selectedBookId
  );

  async function handleStartPractice(item: PracticeModuleItem) {
    if (item.inProgressAttemptId) {
      router.push(`/student/exam/${item.inProgressAttemptId}`);
      return;
    }
    setStartingTestId(item.testId);
    try {
      const key = "sarbon_client_session_id";
      let clientSessionId = window.sessionStorage.getItem(key);
      if (!clientSessionId) {
        clientSessionId = crypto.randomUUID();
        window.sessionStorage.setItem(key, clientSessionId);
      }
      const res = await fetch("/api/exam/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testId: item.testId, clientSessionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || t("student.startExamError"), "error");
        setStartingTestId(null);
        return;
      }
      router.push(`/student/exam/${data.attemptId}`);
    } catch {
      toast(t("student.startExamNetworkError"), "error");
      setStartingTestId(null);
    }
  }

  const activeBreadcrumbTitle = activeCambridgeBook
    ? activeCambridgeBook.title
    : t("student.bookSarbonExtra");

  return (
    <div className="space-y-7">
      {/* Breadcrumb & Title */}
      <div className="space-y-2">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]"
        >
          <Link href="/student" className="hover:text-[var(--soft-accent-ink)] transition-colors">
            {t("nav.dashboard")}
          </Link>
          <ChevronRight className="h-3.5 w-3.5 opacity-60" />
          <span>{t("student.pillarPracticeTitle")}</span>
          <ChevronRight className="h-3.5 w-3.5 opacity-60" />
          <span className="font-semibold text-[var(--text-ink)]">
            {activeBreadcrumbTitle}
          </span>
        </nav>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-ink)]">
          {t("student.practiceLibraryTitle")}
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          {t("student.practiceLibrarySubtitle")}
        </p>
      </div>

      {/* Book Selector Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {catalog.cambridgeBooks.map((book) => {
          const isSelected = selectedBookId === book.id;
          return (
            <button
              key={book.id}
              type="button"
              onClick={() => setSelectedBookId(book.id)}
              aria-pressed={isSelected}
              className={cn(
                "text-left rounded-2xl p-5 border-2 border-b-[4px] active:translate-y-[2px] active:border-b-[2px] transition-all cursor-pointer",
                isSelected
                  ? "border-[var(--brand-cta)] border-b-[var(--brand-cta-lip)] bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)]"
                  : "border-[var(--border-subtle)] border-b-[var(--border-lip)] bg-[var(--bg-card)] text-[var(--text-ink)] hover:border-[var(--brand-primary)]/50"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BookOpen
                    className={cn(
                      "h-5 w-5 shrink-0",
                      isSelected ? "text-[var(--brand-cta)]" : "text-[var(--soft-accent-ink)]"
                    )}
                  />
                  <span className="text-base font-bold truncate">
                    {book.title}
                  </span>
                </div>
                {isSelected && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-paper)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--soft-accent-ink)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {t("student.bookSelected")}
                  </span>
                )}
              </div>
              <p
                className={cn(
                  "mt-2 text-xs font-medium",
                  isSelected ? "text-[var(--brand-topbar-sub)]" : "text-[var(--text-muted)]"
                )}
              >
                {t("student.bookTestsRange", { count: book.tests.length })}
              </p>
            </button>
          );
        })}

        {/* Cambridge IELTS 18 (Coming Soon) */}
        <div className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-5 opacity-85">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <BookOpen className="h-5 w-5 shrink-0 text-[var(--text-muted)]" />
              <span className="text-base font-bold text-[var(--text-ink)] truncate">
                {t("student.bookCambridge18")}
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
              {t("common.comingSoon")}
            </span>
          </div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            {t("student.bookCambridge18Sub")}
          </p>
        </div>

        {/* Sarbon Extra Practice Book */}
        {catalog.sarbonExtra.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectedBookId("sarbon-extra")}
            aria-pressed={selectedBookId === "sarbon-extra"}
            className={cn(
              "text-left rounded-2xl p-5 border-2 border-b-[4px] active:translate-y-[2px] active:border-b-[2px] transition-all cursor-pointer",
              selectedBookId === "sarbon-extra"
                ? "border-[var(--brand-cta)] border-b-[var(--brand-cta-lip)] bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)]"
                : "border-[var(--border-subtle)] border-b-[var(--border-lip)] bg-[var(--bg-card)] text-[var(--text-ink)] hover:border-[var(--brand-primary)]/50"
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles
                  className={cn(
                    "h-5 w-5 shrink-0",
                    selectedBookId === "sarbon-extra"
                      ? "text-[var(--brand-cta)]"
                      : "text-[var(--soft-accent-ink)]"
                  )}
                />
                <span className="text-base font-bold truncate">
                  {t("student.bookSarbonExtra")}
                </span>
              </div>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  selectedBookId === "sarbon-extra"
                    ? "bg-[var(--bg-paper)] text-[var(--soft-accent-ink)]"
                    : "bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]"
                )}
              >
                {selectedBookId === "sarbon-extra"
                  ? t("student.bookSelected")
                  : t("student.extraMaterialBadge")}
              </span>
            </div>
            <p
              className={cn(
                "mt-2 text-xs font-medium",
                selectedBookId === "sarbon-extra"
                  ? "text-[var(--brand-topbar-sub)]"
                  : "text-[var(--text-muted)]"
              )}
            >
              {t("student.bookSarbonExtraSub")} ({catalog.sarbonExtra.length})
            </p>
          </button>
        )}
      </div>

      {/* Expanded Cambridge Tests List (Test 1 -> Test 2 -> Test 3 -> Test 4) */}
      {activeCambridgeBook ? (
        <div className="space-y-3">
          {activeCambridgeBook.tests.map((testRow) => {
            const numFormatted = String(testRow.testNumber).padStart(2, "0");
            return (
              <div
                key={testRow.testNumber}
                className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] border-b-[3px] border-b-[var(--brand-primary-lip)] text-sm font-extrabold text-[var(--brand-primary-text)] tabular-nums">
                      {numFormatted}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[var(--text-ink)] truncate">
                        {testRow.label}
                      </h2>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {t("student.officialPracticeMeta")}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
                    {MODULE_ORDER.map((mod) => {
                      const item = testRow.modules[mod];
                      const modLabel = MODULE_SHORT_LABELS[mod];
                      const ModIcon = MODULE_ICONS[mod];

                      if (!item) {
                        return (
                          <div
                            key={mod}
                            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-xs font-medium text-[var(--text-muted)] whitespace-nowrap"
                          >
                            <ModIcon className="h-3.5 w-3.5 shrink-0 opacity-70" />
                            {modLabel} • {t("common.comingSoon")}
                          </div>
                        );
                      }

                      const isStarting = startingTestId === item.testId;
                      const isInProgress = Boolean(item.inProgressAttemptId);
                      const hasBand = item.latestBand !== null;

                      return (
                        <button
                          key={mod}
                          type="button"
                          disabled={startingTestId !== null}
                          onClick={() => handleStartPractice(item)}
                          className={cn(
                            "inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 active:translate-y-[1.5px] active:border-b-[1.5px]",
                            isInProgress
                              ? "bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[3px] text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)]"
                              : hasBand
                                ? "bg-[var(--soft-accent-bg)] border-2 border-[var(--soft-accent-border)] border-b-[3px] border-b-[var(--soft-accent-lip)] text-[var(--soft-accent-ink)] hover:brightness-[0.97]"
                                : item.waitingReview
                                  ? "bg-[var(--gold-soft-bg)] border-2 border-[var(--gold-soft-border)] border-b-[3px] text-[var(--gold-soft-ink)] hover:brightness-[0.97]"
                                  : "border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] text-[var(--text-ink)] hover:bg-[var(--soft-accent-bg)] hover:border-[var(--brand-primary)] hover:text-[var(--soft-accent-ink)]"
                          )}
                        >
                          {isStarting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ModIcon className="h-3.5 w-3.5 shrink-0" />
                          )}
                          {isInProgress ? (
                            <span>
                              {modLabel} • {t("student.practiceResume")}
                            </span>
                          ) : hasBand ? (
                            <>
                              <span>
                                {modLabel} • {formatBand(item.latestBand)}
                              </span>
                              <Check className="h-3.5 w-3.5 shrink-0" />
                            </>
                          ) : item.waitingReview ? (
                            <span>
                              {modLabel} • {t("student.practiceReviewPending")}
                            </span>
                          ) : (
                            <span>
                              {modLabel} • {t("student.practiceStart")}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {catalog.sarbonExtra.map((item, idx) => {
            const isStarting = startingTestId === item.testId;
            const isInProgress = Boolean(item.inProgressAttemptId);
            const hasBand = item.latestBand !== null;
            const ModIcon = MODULE_ICONS[item.module];
            return (
              <div
                key={item.testId}
                className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] text-xs font-bold text-[var(--soft-accent-ink)] tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-bold text-[var(--text-ink)] truncate">
                        {item.title}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] px-2.5 py-0.5 font-semibold text-[var(--soft-accent-ink)]">
                          <ModIcon className="h-3 w-3" />
                          {MODULE_SHORT_LABELS[item.module]}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {item.durationMinutes} {t("common.minutes")}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {hasBand && item.latestAttemptId && (
                      <Link
                        href={`/student/results/${item.latestAttemptId}`}
                        className="inline-flex h-10 items-center gap-1 rounded-xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-3.5 text-xs font-semibold text-[var(--soft-accent-ink)] hover:opacity-90 transition-opacity"
                      >
                        Band {formatBand(item.latestBand)}
                        <Check className="h-3.5 w-3.5" />
                      </Link>
                    )}
                    <button
                      type="button"
                      disabled={startingTestId !== null}
                      onClick={() => handleStartPractice(item)}
                      className={cn(
                        "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold uppercase tracking-wide transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 active:translate-y-[1.5px] active:border-b-[1.5px]",
                        isInProgress
                          ? "bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[3px] text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)]"
                          : "bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[3px] text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)]"
                      )}
                    >
                      {isStarting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isInProgress ? (
                        t("student.practiceResume")
                      ) : (
                        t("student.practiceStart")
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
