import Link from "next/link";
import { inArray } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { Calendar, Clock } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { db } from "@/server/db";
import { fullMockComponents } from "@/server/db/schema";
import {
  finalizeExpiredForStudent,
  getStudentAssignments,
} from "@/server/exam/engine";
import { formatDateTime, cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StartTestButton } from "@/components/student/StartTestButton";

export const dynamic = "force-dynamic";

const MODULE_FILTERS = [
  "all",
  "full_mock",
  "listening",
  "reading",
  "writing",
  "speaking",
] as const;

type ModuleFilter = (typeof MODULE_FILTERS)[number];

export default async function StudentTestsPage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string }>;
}) {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();
  const params = await searchParams;
  const activeModule: ModuleFilter = MODULE_FILTERS.includes(
    params.module as ModuleFilter
  )
    ? (params.module as ModuleFilter)
    : "all";

  await finalizeExpiredForStudent(user.id);
  const allAssignments = await getStudentAssignments(user.id);

  const fullMockTestIds = Array.from(
    new Set(
      allAssignments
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

  const assignments =
    activeModule === "all"
      ? allAssignments
      : allAssignments.filter((a) => a.test.module === activeModule);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2A26]">{t("nav.myTests")}</h1>
        <p className="text-sm text-[#5A625E] mt-1">{t("student.assignedTests")}</p>
      </div>

      {/* Module Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {MODULE_FILTERS.map((mod) => {
          const isActive = activeModule === mod;
          const href = mod === "all" ? "/student/tests" : `/student/tests?module=${mod}`;
          const label = mod === "all" ? t("common.all") : t(`modules.${mod}`);
          return (
            <Link
              key={mod}
              href={href}
              className={cn(
                "inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap",
                isActive
                  ? "border-[#0C3F30] bg-[#0C3F30] text-white shadow-xs"
                  : "border-[#E4E2DA] bg-white text-[#1F2A26] hover:bg-[#F5F4EF]"
              )}
            >
              {label}
            </Link>
          );
        })}
      </div>

      {assignments.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-[#5A625E]">
            {t("student.noAssignedTests")}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assignments.map((item) => {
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

            return (
              <Card key={item.assignment.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <Badge variant="sage">{t(`modules.${item.test.module}`)}</Badge>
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
                  <CardTitle>{item.test.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {item.test.description && (
                    <p className="text-xs text-[#5A625E]">{item.test.description}</p>
                  )}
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
                        {formatDateTime(item.assignment.opensAt, locale)} —{" "}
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
                      <StartTestButton
                        assignmentId={item.assignment.id}
                        label={t("student.startTest")}
                        className="flex-1 h-10"
                      />
                    ) : item.latestAttempt ? (
                      <Link
                        href={`/student/results/${item.latestAttempt.id}`}
                        className="inline-flex h-10 flex-1 items-center justify-center rounded-[10px] border border-[#E4E2DA] bg-[#F5F4EF] px-4 text-sm font-medium text-[#0C3F30] hover:bg-[#EAE7DD] transition-colors whitespace-nowrap"
                      >
                        {t("nav.results")}
                      </Link>
                    ) : null}
                    <Link
                      href={`/student/tests/${item.assignment.id}`}
                      className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E4E2DA] px-4 text-sm font-medium text-[#1F2A26] hover:bg-[#F5F4EF] transition-colors whitespace-nowrap"
                    >
                      {t("student.viewDetails")}
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
