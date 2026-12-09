import Link from "next/link";
import { inArray } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import {
  Calendar,
  Clock,
  Download,
  FileText,
  ArrowRight,
  ClipboardCheck,
  Headphones,
  BookOpen,
  PenTool,
  Mic,
  Target,
  Sparkles,
} from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { db } from "@/server/db";
import { fullMockComponents } from "@/server/db/schema";
import { getStudentDashboardData } from "@/server/student/queries";
import { formatBand, formatDate, formatDateTime, cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BandProgressChart,
  type BandProgressPoint,
} from "@/components/student/BandProgressChart";
import { StartTestButton } from "@/components/student/StartTestButton";

export const dynamic = "force-dynamic";

type ModuleKey = "full_mock" | "listening" | "reading" | "writing" | "speaking";

/** Whole days until a timestamp; kept outside the component so render stays pure. */
function daysUntil(timestamp: number): number {
  return Math.ceil((timestamp - Date.now()) / 86_400_000);
}

export default async function StudentDashboardPage() {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();
  const { context, assignments, results, summary, feedback } =
    await getStudentDashboardData(user.id);

  const fullMockTestIds = Array.from(
    new Set(
      assignments
        .filter((a) => a.test.module === "full_mock")
        .map((a) => a.test.id)
    )
  );
  const fullMockModuleCounts = new Map<string, number>();
  if (fullMockTestIds.length > 0) {
    const compRows = await db
      .select({ fullMockTestId: fullMockComponents.fullMockTestId })
      .from(fullMockComponents)
      .where(inArray(fullMockComponents.fullMockTestId, fullMockTestIds));
    for (const row of compRows) {
      fullMockModuleCounts.set(
        row.fullMockTestId,
        (fullMockModuleCounts.get(row.fullMockTestId) ?? 0) + 1
      );
    }
  }

  const groupNames =
    context.groups.map((g) => g.name).join(", ") || t("common.notAvailable");
  const teacherNames =
    context.teachers.map((tc) => tc.fullName).join(", ") ||
    t("common.notAvailable");

  const initials = user.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const perfCards = [
    { key: "overall", label: t("student.overallBand"), data: summary.overall, highlight: true },
    { key: "listening", label: t("student.listeningBand"), data: summary.listening },
    { key: "reading", label: t("student.readingBand"), data: summary.reading },
    { key: "writing", label: t("student.writingBand"), data: summary.writing },
    { key: "speaking", label: t("student.speakingBand"), data: summary.speaking },
  ];

  const chartData: BandProgressPoint[] = [...results]
    .sort((a, b) => a.dateMs - b.dateMs)
    .slice(-10)
    .map((r) => ({
      label: formatDate(r.dateMs, locale),
      overall: r.overallBand,
      listening: r.listeningBand,
      reading: r.readingBand,
      writing: r.writingBand,
      speaking: r.speakingBand,
    }));

  // Helper to pick the most actionable assignment for a given IELTS module
  function pickAssignmentForModule(moduleKey: ModuleKey) {
    const matching = assignments.filter((a) => a.test.module === moduleKey);
    const inProgress = matching.find((a) => Boolean(a.inProgressAttempt));
    if (inProgress) return inProgress;
    const available = matching.find(
      (a) =>
        a.windowStatus === "available" &&
        a.attemptCount < a.assignment.maxAttempts
    );
    return available ?? null;
  }

  const fullMockAssignment = pickAssignmentForModule("full_mock");
  const heroPrimaryAssignment =
    fullMockAssignment ??
    assignments.find((a) => Boolean(a.inProgressAttempt)) ??
    assignments.find(
      (a) =>
        a.windowStatus === "available" &&
        a.attemptCount < a.assignment.maxAttempts
    ) ??
    null;

  // Compute live IELTS band ring display for the right-hand hero dashboard card
  const moduleScores = [
    summary.listening.score,
    summary.reading.score,
    summary.writing.score,
    summary.speaking.score,
  ].filter((v): v is number => typeof v === "number");

  const heroRingScore =
    summary.overall.score ??
    (moduleScores.length > 0
      ? Math.round(
          (moduleScores.reduce((acc, n) => acc + n, 0) / moduleScores.length) * 2
        ) / 2
      : null);

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const hasHeroRingArc = heroRingScore !== null && heroRingScore > 0;
  const ringRatio = hasHeroRingArc
    ? Math.max(0.08, Math.min(1, heroRingScore / 9))
    : 0;
  const ringOffset = ringCircumference * (1 - ringRatio);

  // Only real module scores belong in the bar chart: mixing the target band in as
  // a fifth bar made the chart read as if the target were an achieved score.
  const heroBarSeries = [
    { key: "L", score: summary.listening.score, color: "from-[#52B788] to-[#2D8A65]" },
    { key: "R", score: summary.reading.score, color: "from-[#E5C873] to-[#C8A64B]" },
    { key: "W", score: summary.writing.score, color: "from-[#52B788] to-[#2D8A65]" },
    { key: "S", score: summary.speaking.score, color: "from-[#E5C873] to-[#C8A64B]" },
  ];

  const moduleCards: Array<{
    key: ModuleKey;
    title: string;
    meta: string;
    icon: typeof ClipboardCheck;
    featured?: boolean;
  }> = [
    {
      key: "full_mock",
      title: t("student.moduleFullMock"),
      meta: t("student.fullMockMeta"),
      icon: ClipboardCheck,
      featured: true,
    },
    {
      key: "listening",
      title: t("student.moduleListening"),
      meta: t("student.listeningMeta"),
      icon: Headphones,
    },
    {
      key: "reading",
      title: t("student.moduleReading"),
      meta: t("student.readingMeta"),
      icon: BookOpen,
    },
    {
      key: "writing",
      title: t("student.moduleWriting"),
      meta: t("student.writingMeta"),
      icon: PenTool,
    },
    {
      key: "speaking",
      title: t("student.moduleSpeaking"),
      meta: t("student.speakingMeta"),
      icon: Mic,
    },
  ];

  const latestFeedback = feedback[0] ?? null;

  // Band movement vs the previous exam, per module and overall (Stitch v2 idea:
  // the summary strip shows whether each band is trending up or down).
  const resultsDesc = [...results].sort((a, b) => b.dateMs - a.dateMs);
  const bandDelta = (
    pick: (row: (typeof resultsDesc)[number]) => number | null
  ): number | null => {
    const values = resultsDesc
      .map(pick)
      .filter((v): v is number => typeof v === "number");
    if (values.length < 2) return null;
    return Math.round((values[0] - values[1]) * 2) / 2;
  };
  const perfDeltas: Record<string, number | null> = {
    overall: bandDelta((r) => r.overallBand),
    listening: bandDelta((r) => r.listeningBand),
    reading: bandDelta((r) => r.readingBand),
    writing: bandDelta((r) => r.writingBand),
    speaking: bandDelta((r) => r.speakingBand),
  };

  // Brand-new students used to see four separate "nothing here yet" cards; show a
  // single actionable onboarding panel instead.
  const isFreshStart =
    assignments.length === 0 && results.length === 0 && feedback.length === 0;

  return (
    <div className="w-full">
      {/* FULL-BLEED DEEP FOREST GREEN HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_78%_22%,_#155D45_0%,_#0C3F30_46%,_#062018_100%)] text-white">
        {/* Subtle geometric emerald lattice overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.09]"
          style={{
            backgroundImage:
              "linear-gradient(30deg, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(150deg, rgba(255,255,255,0.22) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-1/4 h-72 w-72 rounded-full bg-[#38A169]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 h-64 w-64 rounded-full bg-[#C8A64B]/15 blur-3xl"
        />

        <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-12 lg:pt-10 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Hero Column */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl sm:rounded-full border border-white/15 bg-white/[0.08] px-3.5 py-1.5 text-xs text-[#DCEAE0] backdrop-blur-sm">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#E5C873]" />
                  {t("student.welcomeBack", { name: user.fullName })}
                </span>
                <span className="hidden sm:inline text-white/30">•</span>
                <span>{groupNames}</span>
                <span className="hidden sm:inline text-white/30">•</span>
                <span className="inline-flex items-center gap-1 text-[#E5C873] font-semibold tabular-nums">
                  <Target className="h-3 w-3 shrink-0" />
                  {t("student.targetBandLabel")}: {context.targetBand.toFixed(1)}
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight leading-[1.12] uppercase">
                <span className="block text-white">{t("student.heroTitleTop")}</span>
                <span className="block mt-1 bg-gradient-to-r from-[#E5C873] via-[#C8A64B] to-[#52B788] bg-clip-text text-transparent">
                  {t("student.heroTitleAccent")}
                </span>
              </h1>

              <p className="max-w-xl text-sm sm:text-base text-[#D0E4DA] leading-relaxed">
                {t("student.heroSubtitle")}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {heroPrimaryAssignment?.inProgressAttempt ? (
                  <Link
                    href={`/student/exam/${heroPrimaryAssignment.inProgressAttempt.id}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E5C873] via-[#C8A64B] to-[#B4903A] px-7 py-3.5 text-sm font-extrabold tracking-wider text-[#0A251C] uppercase shadow-[0_10px_28px_rgba(200,166,75,0.38)] hover:brightness-105 transition-all"
                  >
                    {t("student.heroResumeCta")}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : heroPrimaryAssignment ? (
                  <StartTestButton
                    assignmentId={heroPrimaryAssignment.assignment.id}
                    label={t("student.heroCta")}
                    variant="gold"
                    hideIcon
                    className="h-auto rounded-xl bg-gradient-to-r from-[#E5C873] via-[#C8A64B] to-[#B4903A] px-7 py-3.5 text-sm font-extrabold tracking-wider text-[#0A251C] uppercase shadow-[0_10px_28px_rgba(200,166,75,0.38)] hover:brightness-105 border-0"
                  />
                ) : (
                  // Nothing to start yet: offer one honest "browse" action instead
                  // of two competing buttons that both lead to the test list.
                  <Link
                    href="/student/tests"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E5C873] via-[#C8A64B] to-[#B4903A] px-7 py-3.5 text-sm font-extrabold tracking-wider text-[#0A251C] uppercase shadow-[0_10px_28px_rgba(200,166,75,0.38)] hover:brightness-105 transition-all"
                  >
                    {t("student.heroBrowseCta")}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}

                {heroPrimaryAssignment && (
                  <Link
                    href="/student/tests"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.07] px-4 py-3.5 text-xs font-semibold text-white/90 hover:bg-white/15 transition-colors"
                  >
                    {t("nav.myTests")}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>

            {/* Right Hero Column — Frosted Glass Live Band Score Dashboard Preview */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/20 bg-white/[0.09] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-md">
                {/* Mini window header */}
                <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-white/15">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="rounded-md bg-[#0C3F30] border border-[#C8A64B]/40 px-2 py-0.5 text-[10px] font-extrabold tracking-[0.16em] text-[#E5C873]">
                      SARBON
                    </span>
                    <span className="truncate text-xs font-semibold text-white/95">
                      {t("student.heroDashboardTitle")}
                    </span>
                  </div>
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E5C873]/50 bg-[#0C3F30] text-[10px] font-bold text-[#E5C873]">
                    {initials || "ST"}
                  </div>
                </div>

                {/* Inner 2-column visual cards */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  {/* Left: Module Bar Chart */}
                  <div className="sm:col-span-7 rounded-xl border border-white/12 bg-white/[0.07] p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-semibold text-white/90 truncate">
                        {t("student.heroProgressTitle")}
                      </span>
                      <span className="hidden sm:inline shrink-0 text-[10px] text-[#A8D5BE] font-mono tabular-nums">
                        0–9.0
                      </span>
                    </div>

                    <div className="relative h-[118px] flex items-end justify-between gap-2 pt-4 px-1">
                      {heroBarSeries.map((bar) => {
                        const hasPositiveScore = bar.score !== null && bar.score > 0;
                        const pct = hasPositiveScore
                          ? Math.max(18, Math.round((bar.score! / 9) * 100))
                          : 6;
                        return (
                          <div
                            key={bar.key}
                            className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                          >
                            <span className="text-[11px] font-bold text-white tabular-nums">
                              {bar.score !== null ? formatBand(bar.score) : "—"}
                            </span>
                            <div className="w-full max-w-[34px] h-[86px] rounded-lg bg-white/[0.07] flex items-end overflow-hidden p-[3px]">
                              <div
                                className={cn(
                                  "w-full rounded-md bg-gradient-to-t transition-all",
                                  hasPositiveScore
                                    ? bar.color
                                    : "from-white/20 to-white/10"
                                )}
                                style={{ height: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold text-[#A8D5BE]">
                              {bar.key}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Glowing Circular IELTS Band Gauge */}
                  <div className="sm:col-span-5 rounded-xl border border-white/12 bg-white/[0.07] p-3 flex flex-col items-center justify-between">
                    <span className="text-[11px] font-semibold text-white/90 self-start">
                      {t("student.heroScoreTitle")}
                    </span>

                    <div className="relative my-1 flex items-center justify-center">
                      <svg
                        viewBox="0 0 96 96"
                        className={cn(
                          "h-[92px] w-[92px] -rotate-90",
                          hasHeroRingArc && "drop-shadow-[0_0_12px_rgba(82,183,136,0.45)]"
                        )}
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient
                            id="sarbonBandRing"
                            x1="0%"
                            y1="0%"
                            x2="100%"
                            y2="100%"
                          >
                            <stop offset="0%" stopColor="#52B788" />
                            <stop offset="60%" stopColor="#8FD4B4" />
                            <stop offset="100%" stopColor="#E5C873" />
                          </linearGradient>
                        </defs>
                        <circle
                          cx="48"
                          cy="48"
                          r={ringRadius}
                          fill="none"
                          stroke="rgba(255,255,255,0.14)"
                          strokeWidth="8"
                        />
                        {hasHeroRingArc && (
                          <circle
                            cx="48"
                            cy="48"
                            r={ringRadius}
                            fill="none"
                            stroke="url(#sarbonBandRing)"
                            strokeWidth="8"
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringOffset}
                          />
                        )}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-[9px] font-bold tracking-widest text-[#A8D5BE] uppercase">
                          IELTS
                        </span>
                        <span className="text-xl font-extrabold text-white leading-none mt-0.5 tabular-nums">
                          {heroRingScore !== null ? formatBand(heroRingScore) : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="w-full flex items-center justify-between gap-2 text-[10px] text-[#DCEAE0] pt-1 border-t border-white/10">
                      <span className="truncate tabular-nums">
                        {t("student.completedCount")}: {results.length}
                      </span>
                      <span className="shrink-0 text-[#E5C873] font-semibold tabular-nums">
                        → {context.targetBand.toFixed(1)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Dark Forest Strip */}
                <div className="mt-3 rounded-xl border border-white/10 bg-[#062219]/85 px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-white truncate">
                      {latestFeedback
                        ? `${latestFeedback.testTitle} (${t(`modules.${latestFeedback.module}`)})`
                        : heroPrimaryAssignment
                          ? heroPrimaryAssignment.test.title
                          : t("student.heroNextExam")}
                    </div>
                    <div className="text-[11px] text-[#A8D5BE] truncate">
                      {latestFeedback?.comments
                        ? latestFeedback.comments
                        : `${t("student.teacherLabel")}: ${teacherNames}`}
                    </div>
                  </div>
                  <Link
                    href="/student/results"
                    className="shrink-0 rounded-lg bg-[#C8A64B] px-3 py-1.5 text-[11px] font-bold text-[#0A251C] hover:bg-[#D8B85F] transition-colors"
                  >
                    {t("nav.results")}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5 MODULE CARDS ROW — SOFT MISTY EMERALD-TO-GOLD AMBIENT WASH */}
      <section className="relative bg-[linear-gradient(108deg,_#F4F6F9_0%,_#EBF4EE_50%,_#F7EED4_100%)] border-b border-[#E4E2DA]/80">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-8 sm:py-9">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {moduleCards.map((mod) => {
              const Icon = mod.icon;
              const matched = pickAssignmentForModule(mod.key);
              const isInProgress = Boolean(matched?.inProgressAttempt);

              const dynamicMeta =
                !matched
                  ? t("student.noTestAssigned")
                  : mod.key === "full_mock"
                    ? fullMockModuleCounts.has(matched.test.id)
                      ? `${Math.round(matched.test.durationSeconds / 60)} ${t("common.minutes")} • ${t("common.modulesCount", {
                          count: fullMockModuleCounts.get(matched.test.id)!,
                        })}`
                      : mod.meta
                    : `${Math.round(matched.test.durationSeconds / 60)} ${t("common.minutes")} • ${
                        matched.questionCount > 0
                          ? `${matched.questionCount} ${t("common.questions")}`
                          : matched.sectionCount > 0
                            ? `${matched.sectionCount} ${t("common.tasks")}`
                            : mod.meta
                      }`;

              return (
                <div
                  key={mod.key}
                  className={cn(
                    "relative flex flex-col justify-between rounded-2xl p-4 transition-all duration-200",
                    mod.featured
                      ? "bg-gradient-to-b from-[#F5E7BC]/85 via-white/95 to-[#F3E3B3]/75 border-2 border-[#D4B45A]/80 shadow-[0_12px_28px_rgba(200,166,75,0.22)] hover:-translate-y-0.5"
                      : "bg-white/90 backdrop-blur-sm border border-white shadow-[0_8px_24px_rgba(12,63,48,0.08)] hover:shadow-[0_12px_28px_rgba(12,63,48,0.13)] hover:-translate-y-0.5"
                  )}
                >
                  {mod.featured && (
                    <span className="ml-auto shrink-0 rounded-md border border-[#D4B45A]/60 bg-[#FBF3DC] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7D6117]">
                      {t("student.featuredChip")}
                    </span>
                  )}
                  <div>
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm",
                          mod.featured
                            ? "bg-[#0C3F30] text-[#E5C873]"
                            : "bg-[#DCEAE0] text-[#0C3F30]"
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <h2 className="text-[15px] font-bold leading-snug text-[#162620]">
                        {mod.title}
                      </h2>
                    </div>

                    <p className="mt-3 min-h-[32px] text-left text-xs font-medium leading-relaxed text-[#54635C]">
                      {dynamicMeta}
                    </p>
                  </div>

                  <div className="mt-4">
                    {isInProgress && matched?.inProgressAttempt ? (
                      <Link
                        href={`/student/exam/${matched.inProgressAttempt.id}`}
                        className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#C8A64B] px-3 text-xs font-bold text-[#0A251C] hover:bg-[#B8943A] transition-colors shadow-sm whitespace-nowrap"
                      >
                        {t("student.resumeTest")}
                      </Link>
                    ) : matched ? (
                      <StartTestButton
                        assignmentId={matched.assignment.id}
                        label={t("student.takeTest")}
                        hideIcon
                        className="w-full h-10 rounded-xl bg-[#0C3F30] hover:bg-[#082E23] text-white text-xs font-semibold shadow-sm"
                      />
                    ) : (
                      // No assignment for this module: do not pretend a test can be
                      // started — send the student to the module-filtered list.
                      <Link
                        href={`/student/tests?module=${mod.key}`}
                        className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-[#E4E2DA] bg-white px-3 text-xs font-semibold text-[#0C3F30] hover:bg-[#F5F4EF] transition-colors whitespace-nowrap"
                      >
                        {t("student.browseModuleTests")}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* AUTHENTICATED STUDENT WORKSPACE SECTIONS */}
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-8 space-y-8">
        {isFreshStart && (
          <section className="sarbon-card overflow-hidden">
            <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DCEAE0] text-[#0C3F30]">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#1F2A26]">
                    {t("student.getStartedTitle")}
                  </h2>
                  <p className="mt-1 max-w-xl text-sm text-[#5A625E]">
                    {t("student.getStartedBody")}
                  </p>
                </div>
              </div>
              <Link
                href="/student/tests"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0C3F30] px-5 text-sm font-semibold text-white hover:bg-[#082E23] transition-colors"
              >
                {t("nav.myTests")}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        )}

        {/* 5 Performance Cards */}
        {!isFreshStart && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {perfCards.map((card) => (
            <Card
              key={card.key}
              className={cn(
                card.highlight &&
                  "col-span-2 sm:col-span-1 bg-[#0C3F30] text-white border-[#0C3F30] shadow-md"
              )}
            >
              <CardHeader className="pb-1">
                <CardTitle
                  className={cn(
                    "text-xs font-semibold uppercase tracking-wider",
                    card.highlight ? "text-[#E5C873]" : "text-[#5A625E]"
                  )}
                >
                  {card.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="min-h-[36px] flex items-center">
                  {card.data.pending ? (
                    <Badge
                      variant="gold"
                      className={cn(
                        "max-w-full truncate px-2 text-[11px] sm:px-2.5 sm:text-xs",
                        card.highlight &&
                          "bg-[#E5C873]/20 text-[#E5C873] border-[#E5C873]/40"
                      )}
                    >
                      {t("common.waitingForReview")}
                    </Badge>
                  ) : (
                    <div className="flex items-baseline gap-2">
                      <div
                        className={cn(
                          "text-3xl font-bold tabular-nums",
                          card.highlight ? "text-white" : "text-[#0C3F30]"
                        )}
                      >
                        {card.data.score !== null ? formatBand(card.data.score) : "—"}
                      </div>
                      {perfDeltas[card.key] !== null &&
                        perfDeltas[card.key] !== undefined &&
                        card.data.score !== null && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                              card.highlight
                                ? "bg-white/15 text-[#E5C873]"
                                : perfDeltas[card.key]! > 0
                                  ? "bg-[#DCEAE0] text-[#0C3F30]"
                                  : perfDeltas[card.key]! < 0
                                    ? "bg-[#FEE2E2] text-[#991B1B]"
                                    : "bg-[#F5F4EF] text-[#5A625E]"
                            )}
                            title={t("student.bandChange")}
                          >
                            {perfDeltas[card.key]! > 0
                              ? "▲"
                              : perfDeltas[card.key]! < 0
                                ? "▼"
                                : ""}
                            {Math.abs(perfDeltas[card.key]!).toFixed(1)}
                          </span>
                        )}
                    </div>
                  )}
                </div>
                <div
                  className={cn(
                    "mt-2 text-xs",
                    card.highlight ? "text-[#DCEAE0]/80" : "text-[#5A625E]"
                  )}
                >
                  {card.data.dateMs
                    ? `${t("student.lastExam")}: ${formatDate(card.data.dateMs, locale)}`
                    : t("student.noExamsYet")}
                </div>
                {card.highlight && (
                  <div className="mt-1 text-[11px] text-[#DCEAE0]/75 tabular-nums">
                    {t("student.targetToGo", {
                      target: context.targetBand.toFixed(1),
                      gap: Math.max(
                        0,
                        context.targetBand - (card.data.score ?? 0)
                      ).toFixed(1),
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </section>
        )}

        {/* Assigned Examinations */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#1F2A26]">
              {t("student.assignedTests")}
            </h2>
            <Link
              href="/student/tests"
              className="text-sm font-medium text-[#0C3F30] hover:underline inline-flex items-center gap-1"
            >
              {t("common.view")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {assignments.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-[#5A625E]">
                {t("student.noAssignedTests")}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {assignments.slice(0, 6).map((item) => {
                const durationMin = Math.round(item.test.durationSeconds / 60);
                const isInProgress = Boolean(item.inProgressAttempt);
                const isCompleted =
                  !isInProgress && item.attemptCount >= item.assignment.maxAttempts;
                const canStart =
                  isInProgress ||
                  (item.windowStatus === "available" &&
                    item.attemptCount < item.assignment.maxAttempts);

                const itemCountLabel =
                  item.test.module === "full_mock"
                    ? t("common.modulesCount", {
                        count: fullMockModuleCounts.get(item.test.id) ?? 4,
                      })
                    : item.questionCount > 0
                      ? `${item.questionCount} ${t("common.questions")}`
                      : `${item.sectionCount} ${t("common.tasks")}`;

                const daysLeft = daysUntil(item.assignment.closesAt);
                const showDaysLeft =
                  item.windowStatus === "available" && daysLeft >= 0 && daysLeft <= 14;

                return (
                  <Card key={item.assignment.id} className="flex flex-col justify-between">
                    <CardHeader>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <Badge variant="sage">
                          {t(`modules.${item.test.module}`)}
                        </Badge>
                        <div className="flex items-center gap-1.5">
                          {showDaysLeft && (
                            <Badge variant="muted" className="tabular-nums">
                              {t("student.daysLeft", { count: daysLeft })}
                            </Badge>
                          )}
                          <Badge
                            variant={
                              isInProgress
                                ? "gold"
                                : isCompleted
                                  ? "sage"
                                  : item.windowStatus === "available"
                                    ? "forest"
                                    : "muted"
                            }
                          >
                            {isInProgress
                              ? t("status.in_progress")
                              : isCompleted
                                ? t("status.completed")
                                : t(
                                    `status.${item.windowStatus === "closed" ? "archived" : item.windowStatus}`
                                  )}
                          </Badge>
                        </div>
                      </div>
                      <CardTitle>{item.test.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-1.5 text-xs text-[#5A625E]">
                        <div className="flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {durationMin} {t("common.minutes")} • {itemCountLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {t("student.opensAt")}:{" "}
                            {formatDateTime(item.assignment.opensAt, locale)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {t("student.closesAt")}:{" "}
                            {formatDateTime(item.assignment.closesAt, locale)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        {isInProgress && item.inProgressAttempt ? (
                          <Link
                            href={`/student/exam/${item.inProgressAttempt.id}`}
                            className="inline-flex h-10 flex-1 items-center justify-center rounded-[10px] bg-[#C8A64B] px-4 text-sm font-semibold text-[#1F2A26] hover:bg-[#B6943C] transition-colors whitespace-nowrap"
                          >
                            {t("student.resumeTest")}
                          </Link>
                        ) : canStart ? (
                          <div className="flex-1 flex items-center gap-2">
                            <StartTestButton
                              assignmentId={item.assignment.id}
                              label={t("student.startTest")}
                              className="flex-1 h-10"
                            />
                            <Link
                              href={`/student/tests/${item.assignment.id}`}
                              className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E4E2DA] px-3 text-xs font-medium text-[#1F2A26] hover:bg-[#F5F4EF] whitespace-nowrap"
                            >
                              {t("student.viewDetails")}
                            </Link>
                          </div>
                        ) : item.latestAttempt ? (
                          <Link
                            href={`/student/results/${item.latestAttempt.id}`}
                            className="inline-flex h-10 flex-1 items-center justify-center rounded-[10px] border border-[#E4E2DA] bg-[#F5F4EF] px-4 text-sm font-medium text-[#0C3F30] hover:bg-[#EAE7DD] transition-colors whitespace-nowrap"
                          >
                            {t("student.viewDetails")}
                          </Link>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Band Progress Chart & Teacher Feedback */}
        {!isFreshStart && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{t("student.bandProgress")}</CardTitle>
              <p className="mt-1 text-xs text-[#5A625E]">
                {t("student.bandProgressSubtitle")}
              </p>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <p className="text-sm text-[#5A625E] py-12 text-center">
                  {t("student.bandProgressEmpty")}
                </p>
              ) : (
                <BandProgressChart data={chartData} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("student.teacherFeedback")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {feedback.length === 0 ? (
                <p className="text-sm text-[#5A625E]">{t("student.noFeedbackYet")}</p>
              ) : (
                feedback.slice(0, 4).map((fb) => (
                  <div
                    key={fb.id}
                    className="rounded-xl border border-[#E4E2DA] bg-[#F5F4EF]/50 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0C3F30] uppercase">
                        {t(`modules.${fb.module}`)}
                      </span>
                      <span className="text-[11px] text-[#5A625E] tabular-nums">
                        {formatDate(fb.dateMs, locale)}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-[#1F2A26]">
                      {fb.testTitle}
                      {fb.band !== null && (
                        <span className="tabular-nums"> • Band {formatBand(fb.band)}</span>
                      )}
                    </div>
                    {fb.comments && (
                      <p className="text-xs text-[#5A625E] line-clamp-3">
                        {fb.comments}
                      </p>
                    )}
                    {fb.checkedPdfFileId && (
                      <a
                        href={`/api/files/${fb.checkedPdfFileId}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline pt-1"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t("student.downloadCheckedPdf")}
                      </a>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
        )}

        {/* Results History Table */}
        {!isFreshStart && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>{t("student.resultsHistory")}</CardTitle>
            <p className="mt-1 text-xs text-[#5A625E]">
              {t("student.resultsHistorySubtitle")}
            </p>
            <Link
              href="/student/results"
              className="shrink-0 whitespace-nowrap text-sm font-medium text-[#0C3F30] hover:underline"
            >
              {t("common.view")}
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {results.length === 0 ? (
              <p className="px-6 py-4 text-sm text-[#5A625E]">
                {t("student.noExamsYet")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("common.date")}</TableHead>
                    <TableHead>{t("student.testName")}</TableHead>
                    <TableHead>L</TableHead>
                    <TableHead>R</TableHead>
                    <TableHead>W</TableHead>
                    <TableHead>S</TableHead>
                    <TableHead>{t("student.overall")}</TableHead>
                    <TableHead>{t("common.status")}</TableHead>
                    <TableHead className="text-right">{t("common.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.slice(0, 8).map((row) => (
                    <TableRow key={row.attemptId}>
                      <TableCell className="whitespace-nowrap text-xs text-[#5A625E] tabular-nums">
                        {formatDate(row.dateMs, locale)}
                      </TableCell>
                      <TableCell className="font-medium">{row.testTitle}</TableCell>
                      <TableCell className="tabular-nums">{formatBand(row.listeningBand)}</TableCell>
                      <TableCell className="tabular-nums">{formatBand(row.readingBand)}</TableCell>
                      <TableCell className="tabular-nums">
                        {row.waitingModules.includes("writing") ? (
                          <Badge variant="gold">{t("common.pending")}</Badge>
                        ) : (
                          formatBand(row.writingBand)
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {row.waitingModules.includes("speaking") ? (
                          <Badge variant="gold">{t("common.pending")}</Badge>
                        ) : (
                          formatBand(row.speakingBand)
                        )}
                      </TableCell>
                      <TableCell className="font-bold text-[#0C3F30] tabular-nums">
                        {row.overallBand !== null
                          ? formatBand(row.overallBand)
                          : t("common.pending")}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            row.status === "completed" || row.status === "submitted"
                              ? "sage"
                              : "gold"
                          }
                        >
                          {t(`status.${row.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-3 whitespace-nowrap">
                          <Link
                            href={`/student/results/${row.attemptId}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            {t("student.viewDetails")}
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
        )}
      </div>
    </div>
  );
}
