"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { BookOpen, Headphones } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ListeningReviewData } from "@/server/student/listening-review";
import type { ReadingReviewData } from "@/server/student/reading-review";
import { ListeningReviewClient } from "./ListeningReviewClient";
import { ReadingReviewClient } from "./ReadingReviewClient";

export function ResultReviewTabs({
  listeningReview,
  readingReview,
}: {
  listeningReview: ListeningReviewData | null;
  readingReview: ReadingReviewData | null;
}) {
  const t = useTranslations();
  const [active, setActive] = useState<"listening" | "reading">(
    readingReview ? "reading" : "listening"
  );

  if (!listeningReview && !readingReview) return null;

  if (listeningReview && !readingReview) {
    return <ListeningReviewClient data={listeningReview} />;
  }
  if (readingReview && !listeningReview) {
    return <ReadingReviewClient data={readingReview} />;
  }

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-1 gap-1.5">
        <button
          type="button"
          onClick={() => setActive("listening")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all cursor-pointer",
            active === "listening"
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border border-[var(--brand-primary-lip)] border-b-[3px]"
              : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          )}
        >
          <Headphones className="h-4 w-4" />
          <span>
            {t("modules.listening")} ({listeningReview!.rawScore}/
            {listeningReview!.totalQuestions})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActive("reading")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all cursor-pointer",
            active === "reading"
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border border-[var(--brand-primary-lip)] border-b-[3px]"
              : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          )}
        >
          <BookOpen className="h-4 w-4" />
          <span>
            {t("modules.reading")} ({readingReview!.rawScore}/
            {readingReview!.totalQuestions})
          </span>
        </button>
      </div>

      {active === "listening" ? (
        <ListeningReviewClient data={listeningReview!} />
      ) : (
        <ReadingReviewClient data={readingReview!} />
      )}
    </div>
  );
}
