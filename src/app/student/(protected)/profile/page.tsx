import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import {
  Palette,
  Headphones,
  BookOpen,
  PenTool,
  Mic,
} from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getStudentProfileProgressData } from "@/server/student/queries";
import { getStudentProductivityReport } from "@/server/study-time";
import {
  DEFAULT_THEME,
  THEME_COOKIE_NAME,
  isValidSarbonTheme,
} from "@/lib/theme";
import { formatBand, formatDate } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { PasswordChangeForm } from "@/components/student/ProfileForms";
import { ThemePicker } from "@/components/student/ThemePicker";
import {
  BandProgressChart,
  type BandProgressPoint,
} from "@/components/student/BandProgressChart";
import { StudentProductivityPanel } from "@/components/teacher/StudentProductivityPanel";

export const dynamic = "force-dynamic";

export default async function StudentProfilePage() {
  const user = await requirePortalRole("student");
  const [t, locale, cookieStore, { context, results, summary }, productivity] =
    await Promise.all([
      getTranslations(),
      getLocale(),
      cookies(),
      getStudentProfileProgressData(user.id),
      getStudentProductivityReport(user.id),
    ]);

  const rawTheme = cookieStore.get(THEME_COOKIE_NAME)?.value;
  const activeTheme = isValidSarbonTheme(rawTheme) ? rawTheme : DEFAULT_THEME;

  const initials =
    user.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "ST";

  const groupNames =
    context.groups.map((g) => g.name).join(", ") || t("common.notAvailable");

  const moduleScores = [
    summary.listening.score,
    summary.reading.score,
    summary.writing.score,
    summary.speaking.score,
  ].filter((v): v is number => typeof v === "number");

  const ringScore =
    summary.overall.score ??
    (moduleScores.length > 0
      ? Math.round(
          (moduleScores.reduce((acc, n) => acc + n, 0) / moduleScores.length) *
            2
        ) / 2
      : null);

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const hasRingArc = ringScore !== null && ringScore > 0;
  const ringRatio = hasRingArc
    ? Math.max(0.08, Math.min(1, ringScore / 9))
    : 0;
  const ringOffset = ringCircumference * (1 - ringRatio);

  const scoredResults = results.filter(
    (r) => typeof r.overallBand === "number"
  );
  let deltaText: string | null = null;
  if (scoredResults.length >= 2) {
    const diff =
      (scoredResults[0].overallBand ?? 0) -
      (scoredResults[1].overallBand ?? 0);
    if (diff !== 0) {
      deltaText = `${diff > 0 ? "+" : ""}${diff.toFixed(1)}`;
    }
  }

  const targetGap =
    ringScore !== null
      ? Math.round((context.targetBand - ringScore) * 10) / 10
      : null;

  const moduleBreakdown = [
    {
      key: "listening" as const,
      label: "Listening",
      data: summary.listening,
      badge: null as string | null,
    },
    {
      key: "reading" as const,
      label: "Reading",
      data: summary.reading,
      badge: null as string | null,
    },
    {
      key: "writing" as const,
      label: "Writing",
      data: summary.writing,
      badge:
        summary.writing.score !== null
          ? t("status.completed")
          : summary.writing.pending
            ? t("status.awaiting_review")
            : null,
    },
    {
      key: "speaking" as const,
      label: "Speaking",
      data: summary.speaking,
      badge:
        summary.speaking.score !== null
          ? t("status.completed")
          : summary.speaking.pending
            ? t("status.awaiting_review")
            : t("common.comingSoon"),
    },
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

  return (
    <div className="space-y-6">
      {/* Top Student Identity & Overall Band Score Banner Card */}
      <section className="rounded-2xl border-2 border-[var(--brand-cta)]/65 border-b-[5px] border-b-[var(--brand-cta-lip)] bg-[var(--brand-topbar)] p-6 sm:p-7 text-[var(--brand-topbar-text)] transition-colors duration-150">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-full border-2 border-[var(--brand-cta)] bg-[var(--bg-paper)] text-xl sm:text-2xl font-bold text-[var(--brand-primary)]">
              {initials}
            </div>
            <div className="min-w-0 space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--brand-topbar-text)] truncate">
                {user.fullName}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[var(--brand-topbar-sub)]">
                <span>
                  {t("auth.loginIdLabel")}:{" "}
                  <strong className="font-mono text-[var(--brand-topbar-text)]">
                    {user.loginId}
                  </strong>
                </span>
                <span aria-hidden="true">•</span>
                <span>
                  {t("student.groupLabel")}:{" "}
                  <strong className="text-[var(--brand-topbar-text)]">
                    {groupNames}
                  </strong>
                </span>
                <span aria-hidden="true">•</span>
                <span>
                  {t("student.targetBandLabel")}:{" "}
                  <strong className="text-[var(--brand-cta)] tabular-nums">
                    {context.targetBand.toFixed(1)}
                  </strong>
                </span>
              </div>
              <p className="text-xs text-[var(--brand-topbar-sub)]/80">
                {t("student.profileExamsCompleted", {
                  count: results.filter((r) => !r.isPractice).length,
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 sm:gap-5 shrink-0">
            <div className="relative h-24 w-24 shrink-0">
              <svg
                className="h-24 w-24 -rotate-90"
                viewBox="0 0 100 100"
                aria-hidden="true"
              >
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="8"
                />
                {hasRingArc && (
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--brand-cta)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold tabular-nums text-[var(--brand-topbar-text)] leading-none">
                  {ringScore !== null ? formatBand(ringScore) : "—"}
                </span>
                <span className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-[var(--brand-topbar-sub)]">
                  {t("student.overallBand")}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              {deltaText && (
                <span className="inline-flex items-center rounded-full bg-[var(--soft-accent-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--soft-accent-ink)]">
                  {t("student.profileDeltaLast", { delta: deltaText })}
                </span>
              )}
              <div className="text-xs sm:text-sm font-medium text-[var(--brand-topbar-sub)] tabular-nums">
                {targetGap !== null && targetGap > 0
                  ? t("student.profileTargetGap", {
                      target: context.targetBand.toFixed(1),
                      gap: targetGap.toFixed(1),
                    })
                  : targetGap !== null && targetGap <= 0
                    ? t("student.profileTargetReached", {
                        target: context.targetBand.toFixed(1),
                      })
                    : `${t("student.targetBandLabel")}: ${context.targetBand.toFixed(1)}`}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Eye-Comfort Color Theme Selector */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]">
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>{t("student.themeSectionTitle")}</CardTitle>
              <CardDescription>{t("student.themeSectionSubtitle")}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ThemePicker initialTheme={activeTheme} />
        </CardContent>
      </Card>

      {/* 4-Card Module Band Breakdown Row */}
      <section
        aria-label="Module band breakdown"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {moduleBreakdown.map((mod) => {
          const score = mod.data.score;
          const pct =
            score !== null ? Math.max(4, Math.min(100, (score / 9) * 100)) : 0;
          const ModIcon =
            mod.key === "listening"
              ? Headphones
              : mod.key === "reading"
                ? BookOpen
                : mod.key === "writing"
                  ? PenTool
                  : Mic;

          return (
            <div
              key={mod.key}
              className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-5 transition-colors duration-150"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-ink)]">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]">
                    <ModIcon className="h-3.5 w-3.5" />
                  </span>
                  {mod.label}
                </span>
                {mod.badge && (
                  <Badge
                    variant={
                      score !== null
                        ? "sage"
                        : mod.data.pending
                          ? "gold"
                          : "muted"
                    }
                  >
                    {mod.badge}
                  </Badge>
                )}
              </div>

              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold tabular-nums text-[var(--soft-accent-ink)]">
                  {score !== null ? formatBand(score) : "—"}
                </span>
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  / 9.0
                </span>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                <div
                  className="h-full rounded-full bg-[var(--brand-primary)] transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-2.5 text-xs font-medium text-[var(--text-muted)]">
                {score !== null
                  ? t("student.profileBandOfNine", { band: formatBand(score) })
                  : mod.data.pending
                    ? t("student.profilePendingAssessment")
                    : t("student.noExamsYet")}
              </div>
            </div>
          );
        })}
      </section>

      {/* Student's Own Daily Productivity & Activity Log */}
      <StudentProductivityPanel report={productivity} isStudentView />

      {/* Bottom 2-Column Workspace: Band Progression (Left 8 cols) + Account & Security (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>{t("student.bandProgress")}</CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length > 0 ? (
              <BandProgressChart
                data={chartData}
                targetBand={context.targetBand}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-paper)] px-6 py-12 text-center text-sm text-[var(--text-muted)]">
                {t("student.bandProgressEmpty")}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>{t("student.profileAccountSecurity")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("student.preferredLanguage")}
              </div>
              <LanguageSelector variant="light" />
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-5 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("student.changePassword")}
              </div>
              <PasswordChangeForm />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
