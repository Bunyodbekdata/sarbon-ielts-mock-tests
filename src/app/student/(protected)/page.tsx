import Link from "next/link";
import { asc, eq, inArray } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Flame,
  PlaySquare,
  Calendar,
  Clock,
} from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { db } from "@/server/db";
import { fullMockComponents, tests } from "@/server/db/schema";
import {
  getStudentDashboardData,
  getStudentPracticeCatalog,
} from "@/server/student/queries";
import { formatDateTime, cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { StartTestButton } from "@/components/student/StartTestButton";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();

  const [{ context, assignments }, practiceCatalog] = await Promise.all([
    getStudentDashboardData(user.id),
    getStudentPracticeCatalog(user.id),
  ]);

  const fullMockTestIds = Array.from(
    new Set(
      assignments
        .filter((a) => a.test.module === "full_mock")
        .map((a) => a.test.id)
    )
  );
  const fullMockModuleNames = new Map<string, string[]>();
  if (fullMockTestIds.length > 0) {
    const compRows = await db
      .select({
        fullMockTestId: fullMockComponents.fullMockTestId,
        module: tests.module,
      })
      .from(fullMockComponents)
      .innerJoin(tests, eq(fullMockComponents.componentTestId, tests.id))
      .where(inArray(fullMockComponents.fullMockTestId, fullMockTestIds))
      .orderBy(asc(fullMockComponents.orderIndex));
    for (const row of compRows) {
      const list = fullMockModuleNames.get(row.fullMockTestId) ?? [];
      list.push(row.module);
      fullMockModuleNames.set(row.fullMockTestId, list);
    }
  }

  const sortedMocks = [...assignments].sort((a, b) => {
    const rank = (item: (typeof assignments)[number]) => {
      if (item.inProgressAttempt) return 0;
      if (
        item.windowStatus === "available" &&
        item.attemptCount < item.assignment.maxAttempts
      ) {
        return 1;
      }
      if (item.windowStatus === "scheduled") return 2;
      return 3;
    };
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return a.assignment.closesAt - b.assignment.closesAt;
  });

  const activeMockCount = sortedMocks.filter(
    (a) =>
      Boolean(a.inProgressAttempt) ||
      (a.windowStatus === "available" &&
        a.attemptCount < a.assignment.maxAttempts)
  ).length;

  const primaryGroup = context.groups[0]?.name ?? null;
  const groupNames =
    context.groups.map((g) => g.name).join(", ") || t("common.notAvailable");

  const practiceBook = practiceCatalog.cambridgeBooks[0];
  const practiceTestCount = practiceBook?.tests.length ?? 0;
  const practiceBadgeLabel = practiceBook
    ? t("student.pillarPracticeBadge", {
        book: `Cambridge ${practiceBook.bookNumber}`,
        count: practiceTestCount,
      })
    : practiceCatalog.sarbonExtra.length > 0
      ? t("student.pillarPracticeBadge", {
          book: t("student.bookSarbonExtra"),
          count: practiceCatalog.sarbonExtra.length,
        })
      : t("common.comingSoon");
  const practiceDescription =
    practiceCatalog.totalPracticeTests > 0
      ? t("student.pillarPracticeDesc")
      : t("student.pillarPracticeDescEmpty");

  const firstActionableMock =
    sortedMocks.find((a) => Boolean(a.inProgressAttempt)) ??
    sortedMocks.find(
      (a) =>
        a.windowStatus === "available" &&
        a.attemptCount < a.assignment.maxAttempts
    ) ??
    null;

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-ink)]">
            {t("student.welcomeBack", { name: user.fullName })}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-3 py-1 text-xs font-semibold text-[var(--soft-accent-ink)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-primary)]" />
              {t("student.groupLabel")}: {groupNames} • {t("student.academicIelts")}
            </span>
          </div>
        </div>

        <Link
          href="/student/profile"
          className="inline-flex h-10 items-center justify-center gap-2 self-start sm:self-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 text-xs sm:text-sm font-semibold text-[var(--soft-accent-ink)] shadow-xs hover:bg-[var(--bg-paper)] transition-colors whitespace-nowrap"
        >
          {t("student.viewProgressInProfile")}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Top 4 Learning Pillars */}
      <section
        aria-label="Student learning sections"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* 1. Mock */}
        <div className="relative flex flex-col justify-between rounded-2xl border-2 border-[var(--brand-cta)]/65 bg-[var(--brand-topbar)] p-5 text-[var(--brand-topbar-text)] shadow-[var(--card-shadow)]">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-[var(--brand-cta)]/40 text-[var(--brand-cta)]">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-soft-bg)] border border-[var(--gold-soft-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-soft-ink)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-cta)]" />
                {activeMockCount > 0
                  ? t("student.pillarMockActiveCount", { count: activeMockCount })
                  : t("student.pillarMockNone")}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[var(--brand-topbar-text)]">
              {t("student.pillarMockTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--brand-topbar-sub)]">
              {t("student.pillarMockDesc")}
            </p>
          </div>

          <div className="mt-5">
            {firstActionableMock?.inProgressAttempt ? (
              <Link
                href={`/student/exam/${firstActionableMock.inProgressAttempt.id}`}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-cta)] px-4 text-sm font-semibold text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] transition-colors whitespace-nowrap"
              >
                {t("student.resumeTest")}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <a
                href="#mock-section"
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-cta)] px-4 text-sm font-semibold text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] transition-colors whitespace-nowrap"
              >
                {t("student.pillarMockCta")}
                <ArrowRight className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>

        {/* 2. IELTS Practice */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-[var(--card-shadow)] hover:border-[var(--brand-primary)]/40 transition-colors">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]">
                <BookOpen className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center rounded-full bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--soft-accent-ink)]">
                {practiceBadgeLabel}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-ink)]">
              {t("student.pillarPracticeTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {practiceDescription}
            </p>
          </div>

          <div className="mt-5">
            <Link
              href="/student/practice"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--brand-primary)] bg-[var(--bg-paper)] px-4 text-sm font-semibold text-[var(--soft-accent-ink)] hover:bg-[var(--brand-primary)] hover:text-[var(--brand-primary-text)] transition-colors whitespace-nowrap"
            >
              {t("student.pillarPracticeCta")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* 3. Lessons */}
        <Link
          href="/student/lessons"
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-[var(--card-shadow)] hover:border-[var(--brand-cta)]/60 transition-colors"
        >
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-canvas)] text-[var(--text-muted)] group-hover:bg-[var(--gold-soft-bg)] group-hover:text-[var(--gold-soft-ink)] transition-colors">
                <PlaySquare className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-soft-bg)] border border-[var(--gold-soft-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-soft-ink)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-cta)]" />
                {t("common.comingSoon")}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-ink)]">
              {t("student.pillarLessonsTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {t("student.pillarLessonsDesc")}
            </p>
          </div>

          <div className="mt-5">
            <span className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-4 text-sm font-semibold text-[var(--text-muted)] group-hover:bg-[var(--bg-paper)] transition-colors">
              {t("common.comingSoon")}
            </span>
          </div>
        </Link>

        {/* 4. Daily Activities */}
        <Link
          href="/student/daily-activities"
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-[var(--card-shadow)] hover:border-[var(--brand-cta)]/60 transition-colors"
        >
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-canvas)] text-[var(--text-muted)] group-hover:bg-[var(--gold-soft-bg)] group-hover:text-[var(--gold-soft-ink)] transition-colors">
                <Flame className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-soft-bg)] border border-[var(--gold-soft-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-soft-ink)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-cta)]" />
                {t("common.comingSoon")}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-ink)]">
              {t("student.pillarDailyTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {t("student.pillarDailyDesc")}
            </p>
          </div>

          <div className="mt-5">
            <span className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-4 text-sm font-semibold text-[var(--text-muted)] group-hover:bg-[var(--bg-paper)] transition-colors">
              {t("common.comingSoon")}
            </span>
          </div>
        </Link>
      </section>

      {/* Mock Section — Exclusively Teacher/Admin Assigned Exams */}
      <section id="mock-section" className="space-y-4 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-bold text-[var(--text-ink)]">
            {primaryGroup
              ? t("student.assignedMocksHeading", { group: primaryGroup })
              : t("student.assignedMocksDefaultHeading")}
          </h2>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {t("student.assignedCount", { count: sortedMocks.length })}
          </span>
        </div>

        {sortedMocks.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center shadow-xs">
            <p className="text-sm font-medium text-[var(--text-ink)]">
              {t("student.noAssignedMocks")}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {t("student.practiceHint")}
            </p>
            <Link
              href="/student/practice"
              className="mt-4 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 text-xs font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] transition-colors"
            >
              {t("student.pillarPracticeCta")}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedMocks.map((item) => {
              const isInProgress = Boolean(item.inProgressAttempt);
              const isCompleted =
                !isInProgress && item.attemptCount >= item.assignment.maxAttempts;
              const canStart =
                isInProgress ||
                (item.windowStatus === "available" &&
                  item.attemptCount < item.assignment.maxAttempts);

              const durationMin = Math.max(
                1,
                Math.round(item.test.durationSeconds / 60)
              );
              const compModules =
                item.test.module === "full_mock"
                  ? fullMockModuleNames.get(item.test.id) ?? []
                  : [];

              const moduleLabelText =
                item.test.module === "full_mock" && compModules.length > 0
                  ? compModules
                      .map((m) => m.charAt(0).toUpperCase() + m.slice(1))
                      .join(" • ")
                  : t(`modules.${item.test.module}`);

              return (
                <div
                  key={item.assignment.id}
                  className={cn(
                    "relative overflow-hidden rounded-2xl border bg-[var(--bg-card)] p-5 shadow-[var(--card-shadow)] transition-colors",
                    isInProgress || canStart
                      ? "border-[var(--border-subtle)] border-l-4 border-l-[var(--brand-cta)]"
                      : "border-[var(--border-subtle)]"
                  )}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-2">
                      <h3 className="text-base sm:text-lg font-bold text-[var(--text-ink)] truncate">
                        {item.test.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center rounded-full bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-2.5 py-0.5 font-semibold text-[var(--soft-accent-ink)]">
                          {moduleLabelText}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-0.5 font-medium text-[var(--text-muted)]">
                          <Clock className="h-3 w-3" />
                          {durationMin} {t("common.minutes")}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-0.5 font-medium text-[var(--text-muted)]">
                          <Calendar className="h-3 w-3" />
                          {t("student.assignedByTeacher")} •{" "}
                          {t("student.closesAt")}:{" "}
                          {formatDateTime(item.assignment.closesAt, locale)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
                            : item.windowStatus === "closed"
                              ? t("status.closed")
                              : t(`status.${item.windowStatus}`)}
                      </Badge>

                      {isInProgress && item.inProgressAttempt ? (
                        <Link
                          href={`/student/exam/${item.inProgressAttempt.id}`}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-cta)] px-5 text-sm font-semibold text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] transition-colors whitespace-nowrap"
                        >
                          {t("student.resumeTest")}
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      ) : canStart ? (
                        <StartTestButton
                          assignmentId={item.assignment.id}
                          label={t("student.startTest")}
                          variant="gold"
                          className="h-10 rounded-xl px-5 font-semibold"
                        />
                      ) : item.latestAttempt ? (
                        <Link
                          href={`/student/results/${item.latestAttempt.id}`}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--soft-accent-border)] bg-[var(--soft-accent-bg)] px-4 text-sm font-semibold text-[var(--soft-accent-ink)] hover:opacity-90 transition-opacity whitespace-nowrap"
                        >
                          {t("nav.results")}
                        </Link>
                      ) : null}

                      <Link
                        href={`/student/tests/${item.assignment.id}`}
                        className="inline-flex h-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-4 text-sm font-medium text-[var(--text-ink)] hover:bg-[var(--bg-canvas)] transition-colors whitespace-nowrap"
                      >
                        {t("student.viewDetails")}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>{t("student.practiceHint")}</span>
          <Link
            href="/student/practice"
            className="inline-flex items-center gap-1 font-semibold text-[var(--soft-accent-ink)] hover:underline"
          >
            {t("student.pillarPracticeTitle")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
