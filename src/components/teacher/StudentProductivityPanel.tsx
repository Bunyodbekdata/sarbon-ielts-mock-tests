"use client";

import React, { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Target,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatStudyDuration } from "@/lib/study-time-format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  ActivityTimelineEntry,
  PartBreakdownRow,
  ProductivityWindowSummary,
  StudentProductivityReport,
} from "@/server/study-time";

type PeriodKey = "today" | "7d" | "all";

const TASHKENT_OFFSET_MS = 5 * 3600_000;

function formatClockHHMM(ms: number): string {
  const d = new Date(ms + TASHKENT_OFFSET_MS);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function StudentProductivityPanel({
  report,
  isStudentView = false,
}: {
  report: StudentProductivityReport;
  isStudentView?: boolean;
}) {
  const t = useTranslations("teacher");
  const locale = useLocale();

  const defaultPeriod: PeriodKey =
    report.today.totalSeconds > 0 || report.today.questionsAnswered > 0
      ? "today"
      : report.last7d.totalSeconds > 0 || report.last7d.questionsAnswered > 0
        ? "7d"
        : "all";

  const [period, setPeriod] = useState<PeriodKey>(defaultPeriod);

  const { summary, timeline, parts } = useMemo<{
    summary: ProductivityWindowSummary;
    timeline: ActivityTimelineEntry[];
    parts: PartBreakdownRow[];
  }>(() => {
    if (period === "today") {
      return {
        summary: report.today,
        timeline: report.timelineToday,
        parts: report.partsToday,
      };
    }
    if (period === "7d") {
      return {
        summary: report.last7d,
        timeline: report.timeline7d,
        parts: report.parts7d,
      };
    }
    return {
      summary: report.allTime,
      timeline: report.timelineAll,
      parts: report.partsAll,
    };
  }, [period, report]);

  const activePct =
    summary.totalSeconds > 0
      ? Math.round((summary.activeSeconds / summary.totalSeconds) * 100)
      : 0;
  const idlePct = summary.totalSeconds > 0 ? Math.max(0, 100 - activePct) : 0;

  const ringCirc = 2 * Math.PI * 24;
  const ringScore = summary.productivityScore ?? 0;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(100, ringScore)) / 100);

  const statusBadgeVariant =
    summary.status === "high"
      ? "sage"
      : summary.status === "moderate"
        ? "gold"
        : summary.status === "low"
          ? "danger"
          : "muted";

  const statusLabel =
    summary.status === "high"
      ? t("prodStatusHigh")
      : summary.status === "moderate"
        ? t("prodStatusModerate")
        : summary.status === "low"
          ? t("prodStatusLow")
          : t("prodStatusNone");

  const ringStrokeColor =
    summary.status === "high"
      ? "#10B981"
      : summary.status === "moderate"
        ? "#E0A134"
        : summary.status === "low"
          ? "#EF4444"
          : "#8C9A93";

  const maxPartSec = Math.max(1, ...parts.map((p) => p.seconds));

  const categoryBadgeLabel = (cat: ActivityTimelineEntry["category"]) => {
    if (cat === "mock") return t("studyCatMock");
    if (cat === "practice") return t("studyCatPractice");
    if (cat === "review") return t("studyCatReview");
    return t("studyCatGeneral");
  };

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-paper)]">
        <div>
          <CardTitle className="font-extrabold flex items-center gap-2 text-[var(--text-ink)]">
            <Activity className="h-4 w-4 text-[var(--brand-cta)] shrink-0" />
            {isStudentView ? t("prodStudentTitle") : t("prodTitle")}
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {t("prodSubtitle")}
          </p>
        </div>

        {/* Period Switcher */}
        <div className="inline-flex rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5">
          {(
            [
              ["today", t("prodPeriodToday")],
              ["7d", t("prodPeriod7d")],
              ["all", t("prodPeriodAll")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer",
                period === key
                  ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-5 space-y-5">
        {/* Top 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* 1. Open Time (Active vs Idle) */}
          <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                {t("prodOpenTime")}
              </span>
              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
                {formatStudyDuration(summary.totalSeconds, locale)}
              </span>
              {summary.totalSeconds > 0 && (
                <span
                  className={cn(
                    "text-[11px] font-extrabold px-2 py-0.5 rounded-full tabular-nums",
                    activePct >= 70
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : activePct >= 45
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "bg-red-500/15 text-red-700 dark:text-red-300"
                  )}
                >
                  {t("prodActivePct", { pct: activePct })}
                </span>
              )}
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
              <div
                className="h-full bg-[#10B981] transition-all"
                style={{ width: `${activePct}%` }}
              />
              <div
                className={cn(
                  "h-full transition-all",
                  summary.lowOutputWarning ? "bg-[#EF4444]" : "bg-[#E0A134]"
                )}
                style={{ width: `${idlePct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
              <span>
                {t("prodActiveLabel")}:{" "}
                <strong className="text-[var(--text-ink)]">
                  {formatStudyDuration(summary.activeSeconds, locale)}
                </strong>
              </span>
              <span>
                {t("prodIdleLabel")}:{" "}
                <strong className="text-[var(--text-ink)]">
                  {formatStudyDuration(summary.idleSeconds, locale)}
                </strong>
              </span>
            </div>
          </div>

          {/* 2. Productivity Score Ring */}
          <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 flex items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                {t("prodScoreTitle")}
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-[var(--text-ink)] tabular-nums">
                  {summary.productivityScore !== null
                    ? `${summary.productivityScore}`
                    : "—"}
                </span>
                {summary.productivityScore !== null && (
                  <span className="text-xs font-bold text-[var(--text-muted)]">
                    / 100
                  </span>
                )}
              </div>
              <Badge variant={statusBadgeVariant} className="text-[11px]">
                {statusLabel}
              </Badge>
            </div>
            <svg
              className="h-16 w-16 shrink-0 -rotate-90"
              viewBox="0 0 60 60"
              aria-hidden="true"
            >
              <circle
                cx="30"
                cy="30"
                r="24"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="6"
              />
              {summary.productivityScore !== null && (
                <circle
                  cx="30"
                  cy="30"
                  r="24"
                  fill="none"
                  stroke={ringStrokeColor}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              )}
            </svg>
          </div>

          {/* 3. Real Output Completed */}
          <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                {t("prodRealWorkTitle")}
              </span>
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--brand-cta)] shrink-0" />
            </div>
            <div className="text-2xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums">
              {t("prodQuestionsSolved", { count: summary.questionsAnswered })}
            </div>
            <div className="text-xs text-[var(--text-muted)] leading-relaxed">
              {summary.writingWords > 0 && (
                <span>
                  {t("prodWritingWords", { count: summary.writingWords })} •{" "}
                </span>
              )}
              {summary.reviewActions > 0 && (
                <span>
                  {t("prodReviewsDone", { count: summary.reviewActions })} •{" "}
                </span>
              )}
              <span>
                {t("prodExamsCompleted", { count: summary.completedExams })}
              </span>
            </div>
          </div>

          {/* 4. Accuracy */}
          <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                {t("prodAccuracyTitle")}
              </span>
              <Target className="h-3.5 w-3.5 text-[var(--soft-accent-ink)] shrink-0" />
            </div>
            <div className="text-2xl font-extrabold text-[var(--text-ink)] tabular-nums">
              {summary.accuracyPct !== null ? `${summary.accuracyPct}%` : "—"}
            </div>
            <div className="text-xs text-[var(--text-muted)] tabular-nums">
              {summary.questionsAnswered > 0
                ? t("prodAccuracySub", {
                    correct: summary.questionsCorrect,
                    total: summary.questionsAnswered,
                  })
                : t("prodStatusNone")}
            </div>
          </div>
        </div>

        {/* Low Output / Fake Screen Time Alert */}
        {summary.lowOutputWarning && (
          <div className="rounded-2xl border-2 border-red-500/40 bg-red-500/10 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-red-600 dark:text-red-300">
                {t("prodLowOutputTitle")}
              </div>
              <p className="text-xs text-[var(--text-ink)] leading-relaxed">
                {t("prodLowOutputDesc", {
                  total: formatStudyDuration(summary.totalSeconds, locale),
                  idle: formatStudyDuration(summary.idleSeconds, locale),
                  questions: summary.questionsAnswered,
                })}
              </p>
            </div>
          </div>
        )}

        {/* 2-Column Deep Dive: Timeline (Left) + Part Breakdown (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Chronological Activity Timeline */}
          <div className="lg:col-span-7 space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--text-ink)]">
                {t("prodTimelineTitle")}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {t("prodTimelineSubtitle")}
              </p>
            </div>

            {timeline.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-paper)] p-6 text-center text-xs text-[var(--text-muted)]">
                {t("prodTimelineEmpty")}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {timeline.map((item) => {
                  const dotColor = item.isLowActivity
                    ? "bg-[#EF4444]"
                    : item.category === "review"
                      ? "bg-[#2E7D9B]"
                      : item.category === "practice"
                        ? "bg-[#E0A134]"
                        : "bg-[#10B981]";

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "rounded-xl border-2 p-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 transition-colors",
                        item.isLowActivity
                          ? "border-amber-500/35 bg-amber-500/5"
                          : "border-[var(--border-subtle)] bg-[var(--bg-paper)]"
                      )}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={cn("h-2.5 w-2.5 rounded-full shrink-0", dotColor)}
                          />
                          <span className="font-mono font-bold text-[var(--text-ink)] tabular-nums">
                            {item.dateKey.slice(5)} • {formatClockHHMM(item.startedAt)}–
                            {formatClockHHMM(item.endedAt)}
                          </span>
                          <span className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums">
                            ({formatStudyDuration(item.durationSeconds, locale)})
                          </span>
                          <Badge
                            variant={
                              item.isLowActivity
                                ? "warning"
                                : item.category === "review"
                                  ? "muted"
                                  : "sage"
                            }
                            className="text-[10px]"
                          >
                            {categoryBadgeLabel(item.category)}
                          </Badge>
                        </div>

                        <div className="text-sm font-extrabold text-[var(--text-ink)] pl-4 truncate">
                          {item.title}
                          {item.sectionLabel ? ` — ${item.sectionLabel}` : ""}
                        </div>

                        <div className="text-xs text-[var(--text-muted)] pl-4 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                          {item.questionsAnswered > 0 && (
                            <span>
                              {item.questionsCorrect}/{item.questionsAnswered}{" "}
                              {t("prodQsShort")}
                            </span>
                          )}
                          {item.bandScore !== null && (
                            <span className="font-bold text-[var(--soft-accent-ink)]">
                              Band {item.bandScore.toFixed(1)}
                            </span>
                          )}
                          {item.writingWords > 0 && (
                            <span>
                              {t("prodWritingWords", { count: item.writingWords })}
                            </span>
                          )}
                          {item.category === "review" && item.actionsCount > 0 && (
                            <span>
                              {t("prodReviewsDone", { count: item.actionsCount })}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 pl-4 sm:pl-0">
                        {item.isLowActivity ? (
                          <Badge variant="danger" className="text-[10px]">
                            {t("prodPassivePill")}
                          </Badge>
                        ) : (
                          <Badge variant="sage" className="text-[10px] tabular-nums">
                            {t("prodActivePct", { pct: item.activeRatioPct })}
                          </Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* IELTS Part-by-Part Breakdown */}
          <div className="lg:col-span-5 space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--text-ink)] flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-[var(--brand-cta)]" />
                {t("prodPartsTitle")}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {t("prodPartsSubtitle")}
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 space-y-3.5">
              {parts.length === 0 ? (
                <div className="py-4 text-center text-xs text-[var(--text-muted)]">
                  {t("prodPartsEmpty")}
                </div>
              ) : (
                parts.map((part) => {
                  const barPct =
                    part.accuracyPct !== null
                      ? part.accuracyPct
                      : Math.min(100, Math.round((part.seconds / maxPartSec) * 100));
                  const barColor =
                    part.module === "idle"
                      ? "bg-[#EF4444]"
                      : part.module === "review"
                        ? "bg-[#2E7D9B]"
                        : part.accuracyPct !== null && part.accuracyPct < 55
                          ? "bg-[#E0A134]"
                          : "bg-[#10B981]";

                  return (
                    <div key={part.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[var(--text-ink)] truncate">
                          {part.label}
                        </span>
                        <span className="text-[var(--text-muted)] tabular-nums shrink-0">
                          {part.seconds > 0 && (
                            <strong className="text-[var(--text-ink)]">
                              {formatStudyDuration(part.seconds, locale)}
                            </strong>
                          )}
                          {part.seconds > 0 &&
                            (part.answeredCount > 0 ||
                              (part.module === "writing" && part.actionsCount > 0) ||
                              (part.module === "review" && part.actionsCount > 0)) &&
                            " • "}
                          {part.answeredCount > 0 && (
                            <span>
                              {part.correctCount}/{part.answeredCount} (
                              {part.accuracyPct}%)
                            </span>
                          )}
                          {part.module === "writing" && part.actionsCount > 0 && (
                            <span>
                              {t("prodWritingWords", { count: part.actionsCount })}
                            </span>
                          )}
                          {part.module === "review" && part.actionsCount > 0 && (
                            <span>
                              {t("prodReviewsDone", { count: part.actionsCount })}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--bg-canvas)]">
                        <div
                          className={cn("h-full rounded-full transition-all", barColor)}
                          style={{ width: `${Math.max(4, barPct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}

              <p className="pt-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] leading-relaxed">
                {t("prodFormulaNote")}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
