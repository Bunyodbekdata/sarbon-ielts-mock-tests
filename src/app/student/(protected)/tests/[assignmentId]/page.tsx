import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import {
  finalizeExpiredForStudent,
  getStudentAssignments,
} from "@/server/exam/engine";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StartTestButton } from "@/components/student/StartTestButton";

export const dynamic = "force-dynamic";

export default async function StudentAssignmentDetailPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();
  const { assignmentId } = await params;

  await finalizeExpiredForStudent(user.id);
  const assignments = await getStudentAssignments(user.id);
  const item = assignments.find((a) => a.assignment.id === assignmentId);

  if (!item) {
    notFound();
  }

  const durationMin = Math.round(item.test.durationSeconds / 60);
  const isInProgress = Boolean(item.inProgressAttempt);
  const isCompleted =
    !isInProgress && item.attemptCount >= item.assignment.maxAttempts;
  const canStart =
    isInProgress ||
    (item.windowStatus === "available" &&
      item.attemptCount < item.assignment.maxAttempts);

  const variantLabel =
    item.test.readingVariant === "general_training"
      ? "General Training"
      : item.test.readingVariant === "academic"
        ? "Academic"
        : item.test.readingVariant;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <Link
        href="/student/tests"
        className="inline-flex text-sm font-medium text-[#0C3F30] hover:underline"
      >
        ← {t("common.back")}
      </Link>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="sage">{t(`modules.${item.test.module}`)}</Badge>
            {variantLabel && <Badge variant="muted">{variantLabel}</Badge>}
          </div>
          <CardTitle className="text-xl">{item.test.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {item.test.description && (
            <p className="text-sm text-[#6B7570]">{item.test.description}</p>
          )}

          <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#F5F4EF] p-4 text-sm">
            <div>
              <div className="text-xs text-[#6B7570]">{t("student.duration")}</div>
              <div className="font-semibold text-[#1F2A26] tabular-nums">
                {durationMin} {t("common.minutes")}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7570]">{t("common.status")}</div>
              <div className="font-semibold text-[#1F2A26]">
                {isInProgress
                  ? t("status.in_progress")
                  : isCompleted
                    ? t("status.completed")
                    : t(
                        `status.${item.windowStatus === "closed" ? "archived" : item.windowStatus}`
                      )}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7570]">{t("student.opensAt")}</div>
              <div className="font-medium">
                {formatDateTime(item.assignment.opensAt, locale)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7570]">{t("student.closesAt")}</div>
              <div className="font-medium">
                {formatDateTime(item.assignment.closesAt, locale)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E2DA] p-4 text-xs text-[#6B7570] space-y-1.5">
            {item.test.module === "listening" && (
              <p className="font-medium text-[#1F2A26]">
                {t("exam.listeningWarning")}
              </p>
            )}
            <p>{t("exam.securityNotice")}</p>
          </div>

          <div className="flex items-center gap-3">
            {isInProgress && item.inProgressAttempt ? (
              <Link
                href={`/student/exam/${item.inProgressAttempt.id}`}
                className="inline-flex items-center justify-center rounded-[10px] bg-[#C8A64B] px-5 py-2.5 text-sm font-semibold text-[#1F2A26]"
              >
                {t("student.resumeTest")}
              </Link>
            ) : canStart ? (
              <StartTestButton
                assignmentId={item.assignment.id}
                label={t("student.startTest")}
              />
            ) : item.latestAttempt ? (
              <Link
                href={`/student/results/${item.latestAttempt.id}`}
                className="inline-flex items-center justify-center rounded-[10px] bg-[#0C3F30] px-5 py-2.5 text-sm font-medium text-white"
              >
                {t("student.viewDetails")}
              </Link>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
