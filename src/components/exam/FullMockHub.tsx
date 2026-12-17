"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Play,
  ArrowLeft,
  Headphones,
  BookOpen,
  PenTool,
  Mic,
} from "lucide-react";
import { cn, formatBand } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DarkModeToggle } from "@/components/student/ThemePicker";
import { useToast } from "@/components/ui/toast";
import type { ExamStateFullMock } from "@/lib/exam/types";

const MODULE_ICONS = {
  listening: Headphones,
  reading: BookOpen,
  writing: PenTool,
  speaking: Mic,
} as const;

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

  const hasSpeakingComponent = state.components.some(
    (c) => c.test?.module === "speaking"
  );

  const stepperNodes: Array<{
    key: string;
    stepNum: number;
    label: string;
    status: "done" | "active" | "upcoming" | "soon";
  }> = [
    ...state.components.map((comp) => {
      const mod = comp.test?.module ?? "listening";
      const done = Boolean(comp.attempt && comp.attempt.status !== "in_progress");
      const active = comp.attempt?.status === "in_progress";
      return {
        key: `${comp.orderIndex}-${mod}`,
        stepNum: comp.orderIndex + 1,
        label: mod.charAt(0).toUpperCase() + mod.slice(1),
        status: done ? ("done" as const) : active ? ("active" as const) : ("upcoming" as const),
      };
    }),
    ...(!hasSpeakingComponent
      ? [
          {
            key: "speaking-soon",
            stepNum: state.components.length + 1,
            label: "Speaking",
            status: "soon" as const,
          },
        ]
      : []),
  ];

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
      <header className="sticky top-0 z-30 h-16 shrink-0 bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)] px-4 sm:px-6 border-b border-white/10">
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
          <div className="flex items-center gap-2">
            <DarkModeToggle variant="dark" />
            <Link
              href="/student"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-[var(--brand-topbar-text)] hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              {t("nav.dashboard")}
            </Link>
          </div>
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
                  <CardTitle className="text-xl sm:text-2xl font-extrabold">
                    {state.test.title}
                  </CardTitle>
                </div>
                <div className="rounded-2xl bg-[var(--brand-topbar)] border-2 border-[var(--brand-cta)]/50 text-[var(--brand-topbar-text)] px-5 py-2.5 text-center shrink-0">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--brand-cta)] font-bold">
                    {t("student.overallBand")}
                  </div>
                  <div className="text-xl font-extrabold tabular-nums">
                    {state.attempt.overallBand !== null
                      ? formatBand(state.attempt.overallBand)
                      : t("common.pending")}
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Connected Horizontal 1 -> 4 Stepper */}
              <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--soft-accent-ink)]">
                  <span>
                    {t("exam.modulesCompletedProgress", {
                      done: completedModules,
                      total: totalModules,
                    })}
                  </span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {progressPct}%
                  </span>
                </div>

                <div className="flex items-center justify-between gap-1 sm:gap-2">
                  {stepperNodes.map((node, idx) => (
                    <React.Fragment key={node.key}>
                      <div className="flex flex-col items-center gap-1.5 min-w-0">
                        <span
                          className={cn(
                            "flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-xs font-extrabold border-2 transition-all tabular-nums",
                            node.status === "done" &&
                              "bg-[var(--brand-primary)] border-[var(--brand-primary-lip)] text-[var(--brand-primary-text)]",
                            node.status === "active" &&
                              "bg-[var(--brand-cta)] border-[var(--brand-cta-lip)] text-[var(--brand-cta-ink)] ring-4 ring-[var(--brand-cta)]/25",
                            node.status === "upcoming" &&
                              "bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-muted)]",
                            node.status === "soon" &&
                              "bg-[var(--bg-canvas)] border-dashed border-[var(--border-subtle)] text-[var(--text-muted)] opacity-75"
                          )}
                        >
                          {node.status === "done" ? (
                            <Check className="h-4 w-4 stroke-[3]" />
                          ) : (
                            node.stepNum
                          )}
                        </span>
                        <span
                          className={cn(
                            "text-[11px] font-bold truncate max-w-[72px] sm:max-w-none",
                            node.status === "active"
                              ? "text-[var(--gold-soft-ink)]"
                              : node.status === "done"
                                ? "text-[var(--soft-accent-ink)]"
                                : "text-[var(--text-muted)]"
                          )}
                        >
                          {node.label}
                        </span>
                      </div>
                      {idx < stepperNodes.length - 1 && (
                        <div
                          className={cn(
                            "flex-1 h-1.5 rounded-full -mt-5 transition-colors",
                            node.status === "done"
                              ? "bg-[var(--brand-primary)]"
                              : "bg-[var(--border-subtle)]"
                          )}
                          aria-hidden="true"
                        />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3.5 text-xs text-[var(--text-muted)]">
                {t("exam.overallPendingNotice")}
              </div>

              {/* Tactile Module Cards */}
              <div className="space-y-3">
                {state.components.map((comp) => {
                  const mod = (comp.test?.module ?? "listening") as keyof typeof MODULE_ICONS;
                  const ModIcon = MODULE_ICONS[mod] ?? Headphones;
                  const att = comp.attempt;
                  const isObj = mod === "listening" || mod === "reading";
                  const isCompleted = Boolean(att && att.status !== "in_progress");
                  const isActive = att?.status === "in_progress";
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
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-b-[4px] p-4 transition-colors",
                        isActive
                          ? "border-[var(--brand-cta)] border-b-[var(--brand-cta-lip)] bg-[var(--gold-soft-bg)]/40"
                          : isCompleted
                            ? "border-[var(--soft-accent-border)] border-b-[var(--soft-accent-lip)] bg-[var(--bg-card)]"
                            : "border-[var(--border-subtle)] border-b-[var(--border-lip)] bg-[var(--bg-card)]"
                      )}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <span
                          className={cn(
                            "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold border-2",
                            isCompleted
                              ? "bg-[var(--brand-primary)] border-[var(--brand-primary-lip)] text-[var(--brand-primary-text)]"
                              : isActive
                                ? "bg-[var(--brand-cta)] border-[var(--brand-cta-lip)] text-[var(--brand-cta-ink)]"
                                : "bg-[var(--bg-paper)] border-[var(--border-subtle)] text-[var(--text-muted)]"
                          )}
                        >
                          <ModIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-[var(--text-ink)] leading-snug">
                              {comp.test?.title || t(`modules.${mod}`)}
                            </span>
                            {isActive && (
                              <Badge variant="gold">
                                {t("exam.activeStepBadge")}
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs font-medium text-[var(--text-muted)] mt-0.5">
                            {t(`modules.${mod}`)} •{" "}
                            {Math.round((comp.test?.durationSeconds ?? 0) / 60)}{" "}
                            {t("common.minutes")}
                          </div>
                        </div>
                      </div>

                      <div
                        className={cn(
                          "flex items-center gap-3 shrink-0",
                          isActive && "w-full sm:w-auto"
                        )}
                      >
                        {isActive && att ? (
                          <Link
                            href={`/student/exam/${att.id}`}
                            className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[4px] hover:bg-[var(--brand-cta-hover)] px-5 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-cta-ink)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
                          >
                            <Play className="h-3.5 w-3.5 fill-current shrink-0" />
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

                {!hasSpeakingComponent && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-paper)]/70 p-4 opacity-85">
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                        <Mic className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--text-muted)]">
                          {t("modules.speaking")}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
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
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--gold-soft-ink)] tabular-nums">
                      <Clock className="h-4 w-4 shrink-0" />
                      {t("exam.breakEndsIn", { seconds: breakRemainingSec })}
                    </div>
                  ) : (
                    <Button
                      variant="gold"
                      size="lg"
                      disabled={loading}
                      onClick={() => void handleStartNext()}
                      className="w-full sm:w-auto justify-center h-12 uppercase tracking-wide text-xs font-extrabold"
                    >
                      <Play className="h-4 w-4 fill-current shrink-0" />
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
                    className="inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[4px] hover:bg-[var(--brand-primary-hover)] px-6 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-primary-text)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
                  >
                    <Award className="h-4 w-4 shrink-0 text-[var(--brand-cta)]" />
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
