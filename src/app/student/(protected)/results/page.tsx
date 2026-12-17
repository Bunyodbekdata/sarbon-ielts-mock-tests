import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FileText, Download, Calendar, Award } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { finalizeExpiredForStudent } from "@/server/exam/engine";
import { getStudentResultsList } from "@/server/student/queries";
import { formatBand, formatDate, cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function StudentResultsPage() {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();
  await finalizeExpiredForStudent(user.id);
  const results = await getStudentResultsList(user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
            {t("nav.results")}
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {t("student.resultsHistorySubtitle")}
          </p>
        </div>
        {results.length > 0 && (
          <span className="inline-flex self-start sm:self-auto items-center gap-1.5 rounded-full bg-[var(--soft-accent-bg)] border-2 border-[var(--soft-accent-border)] px-3 py-1 text-xs font-bold text-[var(--soft-accent-ink)] tabular-nums">
            <Award className="h-3.5 w-3.5" />
            {results.length} {t("student.completedCount")}
          </span>
        )}
      </div>

      {results.length === 0 ? (
        <div className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)] mb-3">
            <Award className="h-6 w-6" />
          </div>
          <p className="text-sm font-bold text-[var(--text-ink)]">
            {t("student.noExamsYet")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {t("student.bandProgressEmpty")}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {results.map((row) => {
            const isComplete =
              row.status === "completed" || row.status === "submitted";

            return (
              <article
                key={row.attemptId}
                className="rounded-2xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-4 sm:p-5 transition-colors hover:border-[var(--brand-primary)]/40"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Title, Practice & Status Pills, Date & Band Chips */}
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-ink)] leading-snug">
                        {row.testTitle}
                      </h2>
                      {row.isPractice && (
                        <Badge variant="sage">
                          {t("student.practiceLabel")}
                        </Badge>
                      )}
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                          isComplete
                            ? "bg-[var(--soft-accent-bg)] border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)]"
                            : "bg-[var(--gold-soft-bg)] border-[var(--gold-soft-border)] text-[var(--gold-soft-ink)]"
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            isComplete
                              ? "bg-[var(--brand-primary)]"
                              : "bg-[var(--brand-cta)]"
                          )}
                        />
                        {t(`status.${row.status}`)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1 text-[var(--text-muted)] font-medium mr-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(row.dateMs, locale)}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-[var(--text-ink)] font-semibold">
                        <span className="text-[var(--text-muted)] font-bold">
                          L
                        </span>
                        {formatBand(row.listeningBand)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-[var(--text-ink)] font-semibold">
                        <span className="text-[var(--text-muted)] font-bold">
                          R
                        </span>
                        {formatBand(row.readingBand)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-[var(--text-ink)] font-semibold">
                        <span className="text-[var(--text-muted)] font-bold">
                          W
                        </span>
                        {row.waitingModules.includes("writing")
                          ? t("common.pending")
                          : formatBand(row.writingBand)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-[var(--text-ink)] font-semibold">
                        <span className="text-[var(--text-muted)] font-bold">
                          S
                        </span>
                        {row.waitingModules.includes("speaking")
                          ? t("common.pending")
                          : formatBand(row.speakingBand)}
                      </span>

                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-topbar)] border border-[var(--brand-primary-lip)] px-3 py-1 font-extrabold text-[var(--brand-topbar-text)]">
                        <span className="text-[var(--brand-cta)]">
                          {t("student.overall")}
                        </span>
                        {row.overallBand !== null
                          ? formatBand(row.overallBand)
                          : t("common.pending")}
                      </span>
                    </div>
                  </div>

                  {/* Right: Tactile Action Buttons */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <Link
                      href={`/student/results/${row.attemptId}`}
                      className="inline-flex h-10 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-4 text-xs font-bold uppercase tracking-wide text-[var(--text-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1.5px] active:border-b-[1.5px] transition-all whitespace-nowrap"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      {t("student.viewDetails")}
                    </Link>
                    <a
                      href={`/api/results/${row.attemptId}/pdf`}
                      className="inline-flex h-10 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[3px] px-4 text-xs font-bold uppercase tracking-wide text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] active:translate-y-[1.5px] active:border-b-[1.5px] transition-all whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      {t("student.resultPdf")}
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
