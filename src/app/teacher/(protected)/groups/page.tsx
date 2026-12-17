import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Layers } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherGroupsList } from "@/server/teacher/queries";
import { formatBand } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function TeacherGroupsPage() {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const groups = await getTeacherGroupsList(user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
          {t("nav.groups")}
        </h1>
      </div>

      {groups.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-[var(--text-muted)]">
            {t("common.noData")}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((grp) => (
            <Card key={grp.id}>
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)] flex items-center justify-center shrink-0">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <CardTitle className="text-base font-extrabold truncate">
                      {grp.name}
                    </CardTitle>
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      {grp.level}
                    </p>
                  </div>
                </div>
                <Badge variant={grp.status === "active" ? "sage" : "muted"}>
                  {grp.role === "owner"
                    ? "Lead Teacher"
                    : grp.role === "co_teacher"
                      ? "Co-Teacher"
                      : grp.role
                          .replace(/[_-]+/g, " ")
                          .replace(/\b\w/g, (c) => c.toUpperCase())}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3.5">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-[var(--text-muted)]">
                      {t("teacher.studentCount")}
                    </div>
                    <div className="text-xl font-extrabold text-[var(--text-ink)] tabular-nums mt-0.5">
                      {grp.studentCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase text-[var(--text-muted)]">
                      {t("teacher.overallAverage")}
                    </div>
                    <div className="text-xl font-extrabold text-[var(--soft-accent-ink)] tabular-nums mt-0.5">
                      {formatBand(grp.averageBand)}
                    </div>
                  </div>
                </div>
                <Link
                  href={`/teacher/groups/${grp.id}`}
                  className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[4px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all"
                >
                  {t("teacher.groupDetail")} <ArrowRight className="h-4 w-4" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
