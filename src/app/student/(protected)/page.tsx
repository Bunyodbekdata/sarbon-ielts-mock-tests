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

  // Resolve configured modules for any full_mock assignments so cards show e.g. "Listening • Reading • Writing"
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

  // Sort assigned mocks: in-progress first, then available, then scheduled, then completed/closed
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

  const cambridge19Book = practiceCatalog.cambridgeBooks[0];
  const cambridgeTestCount = cambridge19Book?.tests.length ?? 4;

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
      {/* Greeting Header (Clean Warm Ivory Surface — Scores live in Profile) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2A26]">
            {t("student.welcomeBack", { name: user.fullName })}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-[#DCEAE0] px-3 py-1 text-xs font-semibold text-[#0C3F30]">
              {t("student.groupLabel")}: {groupNames} • Academic IELTS
            </span>
          </div>
        </div>

        <Link
          href="/student/profile"
          className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-xl border border-[#E4E2DA] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0C3F30] shadow-xs hover:bg-[#F5F4EF] hover:border-[#0C3F30]/25 transition-colors whitespace-nowrap"
        >
          {t("student.viewProgressInProfile")}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Top 4 Learning Pillars: 1. Mock · 2. IELTS Practice · 3. Lessons · 4. Daily Activities */}
      <section
        aria-label="Student learning sections"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* 1. Mock (Highlighted Deep Forest Green Card) */}
        <div className="relative flex flex-col justify-between rounded-2xl border-2 border-[#C8A64B]/70 bg-[#0C3F30] p-5 text-white shadow-[0_10px_28px_rgba(12,63,48,0.18)]">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-[#C8A64B]/40 text-[#E5C873]">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center rounded-full bg-[#FBF3DC] px-2.5 py-0.5 text-[11px] font-semibold text-[#7D6117]">
                {activeMockCount > 0
                  ? t("student.pillarMockActiveCount", { count: activeMockCount })
                  : t("student.pillarMockNone")}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              {t("student.pillarMockTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#DCEAE0]/85">
              {t("student.pillarMockDesc")}
            </p>
          </div>

          <div className="mt-5">
            {firstActionableMock?.inProgressAttempt ? (
              <Link
                href={`/student/exam/${firstActionableMock.inProgressAttempt.id}`}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#C8A64B] px-4 text-sm font-semibold text-[#1F2A26] hover:bg-[#B6943C] transition-colors whitespace-nowrap"
              >
                {t("student.resumeTest")}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <a
                href="#mock-section"
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#C8A64B] px-4 text-sm font-semibold text-[#1F2A26] hover:bg-[#B6943C] transition-colors whitespace-nowrap"
              >
                {t("student.pillarMockCta")}
                <ArrowRight className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>

        {/* 2. IELTS Practice (Cambridge 19 Library) */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E4E2DA] bg-white p-5 shadow-[0_2px_12px_rgba(12,63,48,0.05)] hover:border-[#0C3F30]/35 transition-colors">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#DCEAE0]/60 text-[#0C3F30]">
                <BookOpen className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center rounded-full bg-[#DCEAE0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0C3F30]">
                {t("student.pillarPracticeBadge", { count: cambridgeTestCount })}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[#1F2A26]">
              {t("student.pillarPracticeTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#525C57]">
              {t("student.pillarPracticeDesc")}
            </p>
          </div>

          <div className="mt-5">
            <Link
              href="/student/practice"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#0C3F30] bg-white px-4 text-sm font-semibold text-[#0C3F30] hover:bg-[#0C3F30] hover:text-white transition-colors whitespace-nowrap"
            >
              {t("student.pillarPracticeCta")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* 3. Lessons (Open & Coming Soon) */}
        <Link
          href="/student/lessons"
          className="group flex flex-col justify-between rounded-2xl border border-[#E4E2DA] bg-white p-5 shadow-[0_2px_12px_rgba(12,63,48,0.05)] hover:border-[#C8A64B]/60 transition-colors"
        >
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F4EF] text-[#525C57] group-hover:bg-[#FBF3DC] group-hover:text-[#7D6117] transition-colors">
                <PlaySquare className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center rounded-full bg-[#FBF3DC] border border-[#E8D59C] px-2.5 py-0.5 text-[11px] font-semibold text-[#7D6117]">
                {t("common.comingSoon")}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[#1F2A26]">
              {t("student.pillarLessonsTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#525C57]">
              {t("student.pillarLessonsDesc")}
            </p>
          </div>

          <div className="mt-5">
            <span className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#F5F4EF] px-4 text-sm font-semibold text-[#525C57] group-hover:bg-[#EFECE3] transition-colors">
              {t("common.comingSoon")}
            </span>
          </div>
        </Link>

        {/* 4. Daily Activities (Open & Coming Soon) */}
        <Link
          href="/student/daily-activities"
          className="group flex flex-col justify-between rounded-2xl border border-[#E4E2DA] bg-white p-5 shadow-[0_2px_12px_rgba(12,63,48,0.05)] hover:border-[#C8A64B]/60 transition-colors"
        >
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F4EF] text-[#525C57] group-hover:bg-[#FBF3DC] group-hover:text-[#7D6117] transition-colors">
                <Flame className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center rounded-full bg-[#FBF3DC] border border-[#E8D59C] px-2.5 py-0.5 text-[11px] font-semibold text-[#7D6117]">
                {t("common.comingSoon")}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[#1F2A26]">
              {t("student.pillarDailyTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#525C57]">
              {t("student.pillarDailyDesc")}
            </p>
          </div>

          <div className="mt-5">
            <span className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#F5F4EF] px-4 text-sm font-semibold text-[#525C57] group-hover:bg-[#EFECE3] transition-colors">
              {t("common.comingSoon")}
            </span>
          </div>
        </Link>
      </section>

      {/* Mock Section — Exclusively Teacher/Admin Assigned Exams */}
      <section id="mock-section" className="space-y-4 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-bold text-[#1F2A26]">
            {primaryGroup
              ? t("student.assignedMocksHeading", { group: primaryGroup })
              : t("student.assignedMocksDefaultHeading")}
          </h2>
          <span className="text-xs font-medium text-[#525C57]">
            {t("student.assignedCount", { count: sortedMocks.length })}
          </span>
        </div>

        {sortedMocks.length === 0 ? (
          <div className="rounded-2xl border border-[#E4E2DA] bg-white p-8 text-center shadow-xs">
            <p className="text-sm font-medium text-[#1F2A26]">
              {t("student.noAssignedMocks")}
            </p>
            <p className="mt-1.5 text-xs text-[#525C57]">
              {t("student.practiceHint")}
            </p>
            <Link
              href="/student/practice"
              className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0C3F30] px-4 text-xs font-semibold text-white hover:bg-[#093226] transition-colors"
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
                      .map((m) =>
                        m.charAt(0).toUpperCase() + m.slice(1)
                      )
                      .join(" • ")
                  : t(`modules.${item.test.module}`);

              return (
                <div
                  key={item.assignment.id}
                  className={cn(
                    "relative overflow-hidden rounded-2xl border bg-white p-5 shadow-[0_2px_12px_rgba(12,63,48,0.05)] transition-colors",
                    isInProgress || canStart
                      ? "border-[#E4E2DA] border-l-4 border-l-[#C8A64B]"
                      : "border-[#E4E2DA]"
                  )}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-[#1F2A26] truncate">
                          {item.test.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center rounded-full bg-[#DCEAE0] px-2.5 py-0.5 font-semibold text-[#0C3F30]">
                          {moduleLabelText}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F4EF] px-2.5 py-0.5 font-medium text-[#525C57]">
                          <Clock className="h-3 w-3" />
                          {durationMin} {t("common.minutes")}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F4EF] px-2.5 py-0.5 font-medium text-[#525C57]">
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
                              ? t("status.archived")
                              : t(`status.${item.windowStatus}`)}
                      </Badge>

                      {isInProgress && item.inProgressAttempt ? (
                        <Link
                          href={`/student/exam/${item.inProgressAttempt.id}`}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#C8A64B] px-5 text-sm font-semibold text-[#1F2A26] hover:bg-[#B6943C] transition-colors whitespace-nowrap"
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
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#E4E2DA] bg-[#F5F4EF] px-4 text-sm font-semibold text-[#0C3F30] hover:bg-[#EAE7DD] transition-colors whitespace-nowrap"
                        >
                          {t("nav.results")}
                        </Link>
                      ) : null}

                      <Link
                        href={`/student/tests/${item.assignment.id}`}
                        className="inline-flex h-10 items-center justify-center rounded-xl border border-[#E4E2DA] bg-white px-4 text-sm font-medium text-[#1F2A26] hover:bg-[#F5F4EF] transition-colors whitespace-nowrap"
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

        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#525C57]">
          <span>{t("student.practiceHint")}</span>
          <Link
            href="/student/practice"
            className="inline-flex items-center gap-1 font-semibold text-[#0C3F30] hover:underline"
          >
            {t("student.pillarPracticeTitle")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
