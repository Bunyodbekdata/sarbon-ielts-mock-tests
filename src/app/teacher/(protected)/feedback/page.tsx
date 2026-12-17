import { getLocale, getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getTeacherFeedbackPageData } from "@/server/teacher/queries";
import { FeedbackManager } from "@/components/teacher/FeedbackManager";

export const dynamic = "force-dynamic";

export default async function TeacherFeedbackPage() {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const data = await getTeacherFeedbackPageData(user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
          {t("nav.feedback")}
        </h1>
      </div>

      <FeedbackManager
        recentAttempts={data.recentAttempts}
        feedbackList={data.feedbackList}
        locale={locale}
      />
    </div>
  );
}
