"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Award, CheckCircle2, Clock, Play, ArrowLeft } from "lucide-react";
import { cn, formatBand } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import type { ExamStateFullMock } from "@/lib/exam/types";

export function FullMockHub({ state }: { state: ExamStateFullMock }) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [nowMs, setNowMs] = useState(state.serverNow);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs((n) => n + 1000), 1000);
    return () => window.clearInterval(id);
  }, []);

  const activeComp = state.components.find(
    (c) => c.attempt?.status === "in_progress"
  );
  const nextUnstartedIdx = state.components.findIndex((c) => !c.attempt);
  const prevComp =
    nextUnstartedIdx > 0 ? state.components[nextUnstartedIdx - 1] : null;
  const breakEndsAt =
    prevComp?.attempt?.submittedAt && prevComp.breakSecondsAfter > 0
      ? prevComp.attempt.submittedAt + prevComp.breakSecondsAfter * 1000
      : 0;
  const breakRemainingSec = Math.max(
    0,
    Math.ceil((breakEndsAt - nowMs) / 1000)
  );

  const totalModules = state.components.length;
  const completedModules = state.components.filter(
    (c) => c.attempt && c.attempt.status !== "in_progress"
  ).length;
  const progressPct =
    totalModules > 0 ? Math.round((completedModules / totalModules) * 100) : 0;

  async function handleStartNext() {
    setLoading(true);
    try {
      const res = await fetch(`/api/exam/${state.attempt.id}/next-component`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || t("common.errorGeneric"), "error");
        setLoading(false);
        return;
      }
      router.push(`/student/exam/${data.childAttemptId}`);
    } catch {
      toast(t("common.errorGeneric"), "error");
      setLoading(false);
    }
  }

  return (
    <div
      data-exam-surface="true"
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-ink)] flex flex-col transition-colors duration-150"
    >
      {/* Brand Top Header Bar */}
      <header className="sticky top-0 z-30 h-14 shrink-0 bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)] px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-3xl h-full mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex flex-col leading-none">
              <span className="text-sm font-extrabold tracking-[0.14em]">
                SARBON
              </span>
              <span className="text-[9px] font-semibold tracking-[0.18em] text-[var(--brand-cta)] mt-0.5">
                IELTS MOCK
              </span>
            </div>
          </div>
          <Link
            href="/student"
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--brand-topbar-sub)] hover:bg-white/10 hover:text-[var(--brand-topbar-text)] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            {t("nav.dashboard")}
          </Link>
        </div>
      </header>

      <div className="flex-1 py-6 sm:py-8 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <Badge variant="sage" className="mb-2">
                    {t("exam.fullMockHubTitle")}
                  </Badge>
                  <CardTitle className="text-xl sm:text-2xl">
                    {state.test.title}
                  </CardTitle>
                </div>
                <div className="rounded-xl bg-[#0C3F30] text-white px-4 py-2.5 text-center shrink-0">
                  <div className="text-[10px] uppercase tracking-wider text-[#C8A64B] font-semibold">
                    {t("student.overallBand")}
                  </div>
                  <div className="text-xl font-bold tabular-nums">
                    {state.attempt.overallBand !== null
                      ? formatBand(state.attempt.overallBand)
                      : t("common.pending")}
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Visual Module Progress Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0C3F30]">
                  <span>
                    {t("exam.modulesCompletedProgress", {
                      done: completedModules,
                      total: totalModules,
                    })}
                  </span>
                  <span className="tabular-nums text-[#5A625E]">
                    {progressPct}%
                  </span>
                </div>
                <div
                  className="h-2 w-full rounded-full bg-[#E4E2DA] overflow-hidden"
                  role="progressbar"
                  aria-valuenow={completedModules}
                  aria-valuemin={0}
                  aria-valuemax={totalModules}
                >
                  <div
                    className="h-full rounded-full bg-[#0C3F30] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E2DA] bg-[#F5F4EF] p-4 text-xs text-[#5A625E]">
                {t("exam.overallPendingNotice")}
              </div>

              <div className="space-y-3">
                {state.components.map((comp) => {
                  const mod = comp.test?.module ?? "listening";
                  const att = comp.attempt;
                  const isObj = mod === "listening" || mod === "reading";
                  const isCompleted = Boolean(att && att.status !== "in_progress");
                  const scoreText = att
                    ? isObj
                      ? formatBand(att.bandScore)
                      : comp.publishedBand !== null
                        ? formatBand(comp.publishedBand)
                        : att.status === "in_progress"
                          ? t("status.in_progress")
                          : t("common.waitingForReview")
                    : t("common.pending");

                  return (
                    <div
                      key={comp.orderIndex}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E2DA] bg-white p-4"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={cn(
                            "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums",
                            isCompleted
                              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)]"
                              : att?.status === "in_progress"
                                ? "bg-[var(--gold-soft-bg)] text-[var(--gold-soft-ink)] border-2 border-[var(--brand-cta)]"
                                : "bg-[var(--bg-canvas)] text-[var(--text-muted)] border border-[var(--border-subtle)]"
                          )}
                        >
                          {comp.orderIndex + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#1F2A26] leading-snug">
                            {comp.test?.title || t(`modules.${mod}`)}
                          </div>
                          <div className="text-xs text-[#5A625E]">
                            {t(`modules.${mod}`)} •{" "}
                            {Math.round((comp.test?.durationSeconds ?? 0) / 60)}{" "}
                            {t("common.minutes")}
                          </div>
                        </div>
                      </div>

                      <div
                        className={cn(
                          "flex items-center gap-3 shrink-0",
                          att?.status === "in_progress" && "w-full sm:w-auto"
                        )}
                      >
                        {att?.status === "in_progress" ? (
                          <Link
                            href={`/student/exam/${att.id}`}
                            className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-[10px] bg-[#C8A64B] hover:bg-[#B8953D] px-4 py-2 text-xs font-semibold text-[#1F2A26] transition-colors whitespace-nowrap"
                          >
                            <Play className="h-3.5 w-3.5 shrink-0" />
                            {t("student.resumeTest")}
                          </Link>
                        ) : att ? (
                          <Badge variant="sage">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {scoreText}
                          </Badge>
                        ) : (
                          <Badge variant="muted">{t("status.scheduled")}</Badge>
                        )}
                      </div>
                    </div>
                  );
                })}

                {!state.components.some((c) => c.test?.module === "speaking") && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#D6D3C8] bg-[#F5F4EF]/70 p-4 opacity-85">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E4E2DA] text-sm font-bold text-[#5A625E] tabular-nums">
                        {state.components.length + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#54635C]">
                          {t("modules.speaking")}
                        </div>
                        <div className="text-xs text-[#5A625E]">
                          {t("student.speakingMeta")}
                        </div>
                      </div>
                    </div>
                    <Badge variant="gold">{t("common.comingSoon")}</Badge>
                  </div>
                )}
              </div>

              {!activeComp && nextUnstartedIdx !== -1 && (
                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {breakRemainingSec > 0 ? (
                    <div className="inline-flex items-center gap-2 text-sm font-medium text-[#92400E] tabular-nums">
                      <Clock className="h-4 w-4 shrink-0" />
                      {t("exam.breakEndsIn", { seconds: breakRemainingSec })}
                    </div>
                  ) : (
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={loading}
                      onClick={() => void handleStartNext()}
                      className="w-full sm:w-auto justify-center"
                    >
                      <Play className="h-4 w-4 shrink-0" />
                      {t("exam.startNextSection", {
                        title:
                          state.components[nextUnstartedIdx]?.test?.title ?? "",
                      })}
                    </Button>
                  )}
                </div>
              )}

              {!activeComp && nextUnstartedIdx === -1 && (
                <div className="pt-2">
                  <Link
                    href={`/student/results/${state.attempt.id}`}
                    data-testid="fullmock-view-results-btn"
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-[10px] bg-[#0C3F30] hover:bg-[#093226] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors whitespace-nowrap"
                  >
                    <Award className="h-4 w-4 shrink-0 text-[#C8A64B]" />
                    {t("exam.viewMockResults")}
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
