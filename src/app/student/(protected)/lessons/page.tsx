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
        className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]"
      >
        <Link
          href="/student"
          className="hover:text-[var(--soft-accent-ink)] transition-colors"
        >
          {t("nav.dashboard")}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 opacity-60" />
        <span className="font-bold text-[var(--text-ink)]">
          {t("student.pillarLessonsTitle")}
        </span>
      </nav>

      <div className="rounded-3xl border-2 border-[var(--border-subtle)] border-b-[5px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-8 sm:p-12 text-center max-w-2xl mx-auto">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--gold-soft-bg)] border-2 border-[var(--gold-soft-border)] text-[var(--gold-soft-ink)]">
          <PlaySquare className="h-8 w-8" />
        </div>

        <div className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-soft-bg)] border-2 border-[var(--gold-soft-border)] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--gold-soft-ink)]">
          <Sparkles className="h-3.5 w-3.5" />
          {t("common.comingSoon")}
        </div>

        <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
          {t("student.pillarLessonsTitle")}
        </h1>
        <p className="mt-2 text-sm font-bold text-[var(--soft-accent-ink)]">
          {t("student.comingSoonBannerTitle")}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
          {t("student.lessonsPageSubtitle")}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/student"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[4px] px-5 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("student.backToDashboard")}
          </Link>
          <Link
            href="/student/practice"
            className="inline-flex h-11 items-center justify-center rounded-xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-5 text-xs font-extrabold uppercase tracking-wide text-[var(--soft-accent-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[2px] active:border-b-[2px] transition-all"
          >
            {t("student.pillarPracticeTitle")}
          </Link>
        </div>
      </div>
    </div>
  );
}
