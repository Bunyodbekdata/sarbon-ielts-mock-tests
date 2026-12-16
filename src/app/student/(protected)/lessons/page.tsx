import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, ChevronRight, PlaySquare, Sparkles } from "lucide-react";
import { requirePortalRole } from "@/server/authz";

export const dynamic = "force-dynamic";

export default async function StudentLessonsPage() {
  await requirePortalRole("student");
  const t = await getTranslations();

  return (
    <div className="space-y-6">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs font-medium text-[#525C57]"
      >
        <Link href="/student" className="hover:text-[#0C3F30] transition-colors">
          {t("nav.dashboard")}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-[#525C57]/60" />
        <span className="font-semibold text-[#1F2A26]">
          {t("student.pillarLessonsTitle")}
        </span>
      </nav>

      <div className="rounded-2xl border border-[#E4E2DA] bg-white p-8 sm:p-12 text-center shadow-[0_4px_20px_rgba(12,63,48,0.05)] max-w-2xl mx-auto">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FBF3DC] border border-[#E8D59C] text-[#7D6117]">
          <PlaySquare className="h-8 w-8" />
        </div>

        <div className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#FBF3DC] border border-[#E8D59C] px-3.5 py-1 text-xs font-semibold text-[#7D6117]">
          <Sparkles className="h-3.5 w-3.5" />
          {t("common.comingSoon")}
        </div>

        <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2A26]">
          {t("student.pillarLessonsTitle")}
        </h1>
        <p className="mt-2 text-sm font-medium text-[#0C3F30]">
          {t("student.comingSoonBannerTitle")}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#525C57]">
          {t("student.lessonsPageSubtitle")}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/student"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0C3F30] px-5 text-sm font-semibold text-white hover:bg-[#093226] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("student.backToDashboard")}
          </Link>
          <Link
            href="/student/practice"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-[#E4E2DA] bg-white px-5 text-sm font-semibold text-[#0C3F30] hover:bg-[#F5F4EF] transition-colors"
          >
            {t("student.pillarPracticeTitle")}
          </Link>
        </div>
      </div>
    </div>
  );
}
