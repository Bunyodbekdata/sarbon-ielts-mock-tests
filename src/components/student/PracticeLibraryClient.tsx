"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BookOpen,
  Check,
  Clock,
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
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#525C57]"
        >
          <Link href="/student" className="hover:text-[#0C3F30] transition-colors">
            {t("nav.dashboard")}
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-[#525C57]/60" />
          <span>{t("student.pillarPracticeTitle")}</span>
          <ChevronRight className="h-3.5 w-3.5 text-[#525C57]/60" />
          <span className="font-semibold text-[#1F2A26]">
            {activeBreadcrumbTitle}
          </span>
        </nav>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0C3F30]">
          {t("student.practiceLibraryTitle")}
        </h1>
        <p className="text-sm text-[#525C57]">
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
                "text-left rounded-2xl p-5 transition-all cursor-pointer",
                isSelected
                  ? "border-2 border-[#C8A64B] bg-[#0C3F30] text-white shadow-[0_10px_28px_rgba(12,63,48,0.18)]"
                  : "border border-[#E4E2DA] bg-white text-[#1F2A26] shadow-xs hover:border-[#0C3F30]/35"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BookOpen
                    className={cn(
                      "h-5 w-5 shrink-0",
                      isSelected ? "text-[#E5C873]" : "text-[#0C3F30]"
                    )}
                  />
                  <span className="text-base font-bold truncate">
                    {book.title}
                  </span>
                </div>
                {isSelected && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0C3F30]">
                    <Check className="h-3 w-3" />
                    {t("student.bookSelected")}
                  </span>
                )}
              </div>
              <p
                className={cn(
                  "mt-2 text-xs font-medium",
                  isSelected ? "text-[#E5C873]" : "text-[#525C57]"
                )}
              >
                {t("student.bookTestsRange", { count: book.tests.length })}
              </p>
            </button>
          );
        })}

        {/* Cambridge IELTS 18 (Coming Soon placeholder) */}
        <div className="rounded-2xl border border-[#E4E2DA] bg-white p-5 opacity-85">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <BookOpen className="h-5 w-5 shrink-0 text-[#525C57]" />
              <span className="text-base font-bold text-[#1F2A26] truncate">
                {t("student.bookCambridge18")}
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-full bg-[#F5F4EF] border border-[#E4E2DA] px-2.5 py-0.5 text-[11px] font-semibold text-[#525C57]">
              {t("common.comingSoon")}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#525C57]">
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
              "text-left rounded-2xl p-5 transition-all cursor-pointer",
              selectedBookId === "sarbon-extra"
                ? "border-2 border-[#C8A64B] bg-[#0C3F30] text-white shadow-[0_10px_28px_rgba(12,63,48,0.18)]"
                : "border border-[#E4E2DA] bg-white text-[#1F2A26] shadow-xs hover:border-[#0C3F30]/35"
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles
                  className={cn(
                    "h-5 w-5 shrink-0",
                    selectedBookId === "sarbon-extra"
                      ? "text-[#E5C873]"
                      : "text-[#0C3F30]"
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
                    ? "bg-white text-[#0C3F30]"
                    : "bg-[#F5F4EF] text-[#525C57]"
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
                  ? "text-[#E5C873]"
                  : "text-[#525C57]"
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
                className="rounded-2xl border border-[#E4E2DA] bg-white p-4 sm:p-5 shadow-[0_2px_10px_rgba(12,63,48,0.04)]"
              >
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0C3F30] text-sm font-bold text-white tabular-nums">
                      {numFormatted}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#1F2A26] truncate">
                        {testRow.label}
                      </h2>
                      <p className="text-xs text-[#525C57] mt-0.5">
                        {t("student.officialPracticeMeta")}
                      </p>
                    </div>
                  </div>

                  {/* 4 Ordered Module Pills: Listening, Reading, Writing, Speaking */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
                    {MODULE_ORDER.map((mod) => {
                      const item = testRow.modules[mod];
                      const modLabel = MODULE_SHORT_LABELS[mod];

                      if (!item) {
                        return (
                          <div
                            key={mod}
                            className="inline-flex h-10 items-center justify-center rounded-full border border-[#E4E2DA] bg-[#F5F4EF] px-3.5 text-xs font-medium text-[#525C57] whitespace-nowrap"
                          >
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
                            "inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap disabled:opacity-60",
                            isInProgress
                              ? "bg-[#C8A64B] text-[#1F2A26] hover:bg-[#B6943C] shadow-xs"
                              : hasBand
                                ? "bg-[#DCEAE0] text-[#0C3F30] hover:bg-[#CBE0D1]"
                                : item.waitingReview
                                  ? "bg-[#FBF3DC] border border-[#E8D59C] text-[#7D6117] hover:bg-[#F5E7BC]"
                                  : "border border-[#0C3F30]/35 bg-white text-[#1F2A26] hover:bg-[#0C3F30] hover:text-white hover:border-[#0C3F30]"
                          )}
                        >
                          {isStarting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : isInProgress ? (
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
        /* Sarbon Extra Practice List */
        <div className="space-y-3">
          {catalog.sarbonExtra.map((item, idx) => {
            const isStarting = startingTestId === item.testId;
            const isInProgress = Boolean(item.inProgressAttemptId);
            const hasBand = item.latestBand !== null;
            return (
              <div
                key={item.testId}
                className="rounded-2xl border border-[#E4E2DA] bg-white p-4 sm:p-5 shadow-[0_2px_10px_rgba(12,63,48,0.04)]"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCEAE0] text-xs font-bold text-[#0C3F30] tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-bold text-[#1F2A26] truncate">
                        {item.title}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#525C57]">
                        <span className="inline-flex items-center rounded-full bg-[#F5F4EF] px-2 py-0.5 font-semibold text-[#0C3F30]">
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
                        className="inline-flex h-9 items-center gap-1 rounded-full bg-[#DCEAE0] px-3 text-xs font-semibold text-[#0C3F30] hover:bg-[#CBE0D1] transition-colors"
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
                        "inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60",
                        isInProgress
                          ? "bg-[#C8A64B] text-[#1F2A26] hover:bg-[#B6943C]"
                          : "bg-[#0C3F30] text-white hover:bg-[#093226]"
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
