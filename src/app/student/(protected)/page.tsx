import Link from "next/link";
import { asc, eq, inArray } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Flame,
  Calendar,
  Clock,
  Play,
  MessageSquareQuote,
  Check,
} from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { db } from "@/server/db";
import { examAttempts, fullMockComponents, tests } from "@/server/db/schema";
import {
  getStudentDashboardData,
  getStudentPracticeCatalog,
  type PracticeModuleItem,
} from "@/server/student/queries";
import { formatDateTime, formatBand, cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { StartTestButton } from "@/components/student/StartTestButton";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();

  const [{ context, assignments, feedback }, practiceCatalog] =
    await Promise.all([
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
  const fullMockModuleList = new Map<
    string,
    Array<{ testId: string; module: string }>
  >();

  if (fullMockTestIds.length > 0) {
    const compRows = await db
      .select({
        fullMockTestId: fullMockComponents.fullMockTestId,
        componentTestId: fullMockComponents.componentTestId,
        module: tests.module,
      })
      .from(fullMockComponents)
      .innerJoin(tests, eq(fullMockComponents.componentTestId, tests.id))
      .where(inArray(fullMockComponents.fullMockTestId, fullMockTestIds))
      .orderBy(asc(fullMockComponents.orderIndex));
    for (const row of compRows) {
      const list = fullMockModuleList.get(row.fullMockTestId) ?? [];
      list.push({ testId: row.componentTestId, module: row.module });
      fullMockModuleList.set(row.fullMockTestId, list);
    }
  }

  // Real child attempt statuses for any in-progress full mocks so we can show segmented progress
  const activeFullMockAttemptIds = assignments
    .filter((a) => a.test.module === "full_mock" && a.inProgressAttempt)
    .map((a) => a.inProgressAttempt!.id);

  const childStatusByParent = new Map<string, Map<string, string>>();
  if (activeFullMockAttemptIds.length > 0) {
    const childRows = await db
      .select({
        parentAttemptId: examAttempts.parentAttemptId,
        testId: examAttempts.testId,
        status: examAttempts.status,
      })
      .from(examAttempts)
      .where(inArray(examAttempts.parentAttemptId, activeFullMockAttemptIds));
    for (const ch of childRows) {
      if (!ch.parentAttemptId) continue;
      const map =
        childStatusByParent.get(ch.parentAttemptId) ?? new Map<string, string>();
      map.set(ch.testId, ch.status);
      childStatusByParent.set(ch.parentAttemptId, map);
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

  // Real Recent Practice item (only if student has an in-progress or attempted Cambridge/Sarbon practice test)
  const allPracticeItems: PracticeModuleItem[] = [
    ...practiceCatalog.cambridgeBooks.flatMap((book) =>
      book.tests.flatMap((tr) =>
        Object.values(tr.modules).filter((m): m is PracticeModuleItem =>
          Boolean(m)
        )
      )
    ),
    ...practiceCatalog.sarbonExtra,
  ];
  const recentPractice =
    allPracticeItems.find((item) => Boolean(item.inProgressAttemptId)) ??
    allPracticeItems.find(
      (item) => item.latestAttemptId !== null || item.latestBand !== null
    ) ??
    null;

  const latestInstructorNote = feedback[0] ?? null;

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
            {t("student.welcomeBack", { name: user.fullName })}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--soft-accent-bg)] border-2 border-[var(--soft-accent-border)] px-3 py-1 text-xs font-bold text-[var(--soft-accent-ink)]">
              <span className="h-2 w-2 rounded-full bg-[var(--brand-primary)]" />
              {t("student.groupLabel")}: {groupNames} • {t("student.academicIelts")}
            </span>
          </div>
        </div>

        <Link
          href="/student/profile"
          className="inline-flex h-10 items-center justify-center gap-2 self-start sm:self-auto rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-card)] px-4 text-xs sm:text-sm font-bold text-[var(--soft-accent-ink)] hover:bg-[var(--bg-paper)] active:translate-y-[1.5px] active:border-b-[1.5px] transition-all whitespace-nowrap"
        >
          {t("student.viewProgressInProfile")}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Top 4 Tactile Learning Pillars */}
      <section
        aria-label="Student learning sections"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* 1. Mock */}
        <div className="relative flex flex-col justify-between rounded-2xl border-2 border-[var(--brand-cta)]/70 border-b-[5px] border-b-[var(--brand-cta-lip)] bg-[var(--brand-topbar)] p-5 text-[var(--brand-topbar-text)]">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-[var(--brand-cta)]/40 text-[var(--brand-cta)]">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-soft-bg)] border border-[var(--gold-soft-border)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--gold-soft-ink)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-cta)]" />
                {activeMockCount > 0
                  ? t("student.pillarMockActiveCount", { count: activeMockCount })
                  : t("student.pillarMockNone")}
              </span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--brand-topbar-text)]">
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
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[4px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {t("student.resumeTest")}
              </Link>
            ) : (
              <a
                href="#mock-section"
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[4px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
              >
                {t("student.pillarMockCta")}
                <ArrowRight className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>

        {/* 2. IELTS Practice */}
        <div className="flex flex-col justify-between rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-5 hover:border-[var(--brand-primary)]/50 transition-colors">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)]">
                <BookOpen className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center rounded-full bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--soft-accent-ink)]">
                {practiceBadgeLabel}
              </span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
              {t("student.pillarPracticeTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {practiceDescription}
            </p>
          </div>

          <div className="mt-5">
            <Link
              href="/student/practice"
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--brand-primary)] border-b-[4px] border-b-[var(--brand-primary-lip)] bg-[var(--bg-paper)] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--soft-accent-ink)] hover:bg-[var(--brand-primary)] hover:text-[var(--brand-primary-text)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
            >
              {t("student.pillarPracticeCta")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* 3. My Tests */}
        <div className="flex flex-col justify-between rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-5 hover:border-[var(--brand-primary)]/50 transition-colors">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)]">
                <ClipboardList className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center rounded-full bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--soft-accent-ink)]">
                {t("student.assignedCount", { count: sortedMocks.length })}
              </span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
              {t("student.pillarMyTestsTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {t("student.pillarMyTestsDesc")}
            </p>
          </div>

          <div className="mt-5">
            <Link
              href="/student/tests"
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--brand-primary)] border-b-[4px] border-b-[var(--brand-primary-lip)] bg-[var(--bg-paper)] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--soft-accent-ink)] hover:bg-[var(--brand-primary)] hover:text-[var(--brand-primary-text)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
            >
              {t("student.pillarMyTestsCta")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* 4. Daily Activities (Coming Soon) */}
        <Link
          href="/student/daily-activities"
          className="group flex flex-col justify-between rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-5 hover:border-[var(--brand-cta)]/60 active:translate-y-[1.5px] transition-all"
        >
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)] group-hover:bg-[var(--gold-soft-bg)] group-hover:text-[var(--gold-soft-ink)] transition-colors">
                <Flame className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-soft-bg)] border border-[var(--gold-soft-border)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--gold-soft-ink)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-cta)]" />
                {t("common.comingSoon")}
              </span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
              {t("student.pillarDailyTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {t("student.pillarDailyDesc")}
            </p>
          </div>

          <div className="mt-5">
            <span className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[var(--bg-canvas)] border-2 border-[var(--border-subtle)] border-b-[3px] px-4 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)] group-hover:bg-[var(--bg-paper)] transition-colors">
              {t("common.comingSoon")}
            </span>
          </div>
        </Link>
      </section>

      {/* Mock Section — Exclusively Teacher/Admin Assigned Exams */}
      <section id="mock-section" className="space-y-4 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-ink)]">
            {primaryGroup
              ? t("student.assignedMocksHeading", { group: primaryGroup })
              : t("student.assignedMocksDefaultHeading")}
          </h2>
          <span className="text-xs font-bold text-[var(--text-muted)]">
            {t("student.assignedCount", { count: sortedMocks.length })}
          </span>
        </div>

        {sortedMocks.length === 0 ? (
          <div className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-8 text-center">
            <p className="text-sm font-bold text-[var(--text-ink)]">
              {t("student.noAssignedMocks")}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {t("student.practiceHint")}
            </p>
            <Link
              href="/student/practice"
              className="mt-4 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[3px] px-5 text-xs font-bold uppercase tracking-wide text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] active:translate-y-[1.5px] transition-all"
            >
              {t("student.pillarPracticeCta")}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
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
              const compItems =
                item.test.module === "full_mock"
                  ? fullMockModuleList.get(item.test.id) ?? []
                  : [];

              const moduleLabelText =
                item.test.module === "full_mock" && compItems.length > 0
                  ? compItems
                      .map(
                        (c) =>
                          c.module.charAt(0).toUpperCase() + c.module.slice(1)
                      )
                      .join(" • ")
                  : t(`modules.${item.test.module}`);

              const childMap = item.inProgressAttempt
                ? childStatusByParent.get(item.inProgressAttempt.id)
                : undefined;

              return (
                <div
                  key={item.assignment.id}
                  className={cn(
                    "relative overflow-hidden rounded-2xl border-2 border-b-[4px] bg-[var(--bg-card)] p-5 sm:p-6 transition-colors",
                    isInProgress || canStart
                      ? "border-[var(--border-subtle)] border-b-[var(--border-lip)] border-l-[6px] border-l-[var(--brand-cta)]"
                      : "border-[var(--border-subtle)] border-b-[var(--border-lip)]"
                  )}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base sm:text-lg font-extrabold text-[var(--text-ink)] truncate">
                          {item.test.title}
                        </h3>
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
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center rounded-full bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] px-2.5 py-0.5 font-bold text-[var(--soft-accent-ink)]">
                          {moduleLabelText}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-0.5 font-semibold text-[var(--text-muted)]">
                          <Clock className="h-3 w-3" />
                          {durationMin} {t("common.minutes")}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-0.5 font-semibold text-[var(--text-muted)]">
                          <Calendar className="h-3 w-3" />
                          {t("student.assignedByTeacher")} •{" "}
                          {t("student.closesAt")}:{" "}
                          {formatDateTime(item.assignment.closesAt, locale)}
                        </span>
                      </div>

                      {/* Real Segmented Module Progress Bar for active Full Mocks */}
                      {isInProgress && compItems.length > 0 && childMap && (
                        <div className="pt-1 grid grid-cols-3 sm:grid-cols-4 gap-2 max-w-xl">
                          {compItems.map((comp) => {
                            const st = childMap.get(comp.testId);
                            const done = Boolean(st && st !== "in_progress");
                            const active = st === "in_progress";
                            const label =
                              comp.module.charAt(0).toUpperCase() +
                              comp.module.slice(1);
                            return (
                              <div key={comp.testId} className="space-y-1">
                                <div className="flex items-center justify-between text-[11px] font-bold">
                                  <span
                                    className={cn(
                                      done
                                        ? "text-[var(--soft-accent-ink)]"
                                        : active
                                          ? "text-[var(--gold-soft-ink)]"
                                          : "text-[var(--text-muted)]"
                                    )}
                                  >
                                    {label}
                                  </span>
                                  {done && (
                                    <Check className="h-3 w-3 text-[var(--brand-primary)]" />
                                  )}
                                </div>
                                <div className="h-2 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                                  <div
                                    className={cn(
                                      "h-full rounded-full transition-all",
                                      done
                                        ? "w-full bg-[var(--brand-primary)]"
                                        : active
                                          ? "w-1/2 bg-[var(--brand-cta)]"
                                          : "w-0"
                                    )}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <Link
                        href={`/student/tests/${item.assignment.id}`}
                        className="inline-flex h-10 items-center justify-center rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-4 text-xs font-bold uppercase tracking-wide text-[var(--text-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1.5px] active:border-b-[1.5px] transition-all whitespace-nowrap"
                      >
                        {t("student.viewDetails")}
                      </Link>

                      {isInProgress && item.inProgressAttempt ? (
                        <Link
                          href={`/student/exam/${item.inProgressAttempt.id}`}
                          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[4px] px-5 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {t("student.resumeTest")}
                        </Link>
                      ) : canStart ? (
                        <StartTestButton
                          assignmentId={item.assignment.id}
                          label={t("student.startTest")}
                          variant="gold"
                          className="h-11 rounded-xl px-5 text-xs font-extrabold uppercase tracking-wide"
                        />
                      ) : item.latestAttempt ? (
                        <Link
                          href={`/student/results/${item.latestAttempt.id}`}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--soft-accent-border)] border-b-[3px] border-b-[var(--soft-accent-lip)] bg-[var(--soft-accent-bg)] px-4 text-xs font-bold uppercase tracking-wide text-[var(--soft-accent-ink)] active:translate-y-[1.5px] transition-all whitespace-nowrap"
                        >
                          {t("nav.results")}
                        </Link>
                      ) : null}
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
            className="inline-flex items-center gap-1 font-bold text-[var(--soft-accent-ink)] hover:underline"
          >
            {t("student.pillarPracticeTitle")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* Bottom Real-Data 2-Column Activity Row (only renders when real data exists) */}
      {(recentPractice || latestInstructorNote) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recentPractice && (
            <div className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--soft-accent-ink)]">
                    <BookOpen className="h-3.5 w-3.5" />
                    {t("student.recentPracticeTitle")}
                  </span>
                  {recentPractice.latestBand !== null && (
                    <Badge variant="sage">
                      Band {formatBand(recentPractice.latestBand)}
                    </Badge>
                  )}
                </div>
                <h3 className="text-base font-bold text-[var(--text-ink)]">
                  {recentPractice.title}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {t(`modules.${recentPractice.module}`)} •{" "}
                  {recentPractice.durationMinutes} {t("common.minutes")}
                </p>
              </div>
              <div>
                <Link
                  href={
                    recentPractice.inProgressAttemptId
                      ? `/student/exam/${recentPractice.inProgressAttemptId}`
                      : "/student/practice"
                  }
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--brand-primary)] border-b-[3px] border-b-[var(--brand-primary-lip)] bg-[var(--bg-paper)] px-4 text-xs font-bold uppercase tracking-wide text-[var(--soft-accent-ink)] hover:bg-[var(--brand-primary)] hover:text-[var(--brand-primary-text)] active:translate-y-[1.5px] transition-all"
                >
                  {t("student.recentPracticeContinue")}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {latestInstructorNote && (
            <div className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-5 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--gold-soft-ink)]">
                    <MessageSquareQuote className="h-3.5 w-3.5" />
                    {t("student.instructorNoteTitle")}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {context.teachers[0]?.fullName ?? t("student.teacherLabel")}
                  </span>
                </div>
                <p className="text-sm text-[var(--text-body)] leading-relaxed line-clamp-3">
                  “{latestInstructorNote.comments}”
                </p>
              </div>
              {latestInstructorNote.testTitle && (
                <div className="text-xs font-semibold text-[var(--text-muted)]">
                  {latestInstructorNote.testTitle}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
