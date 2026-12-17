import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardCheck, Download } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getAdminAllResults } from "@/server/admin/queries";
import { formatBand, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminResultsPage({
  searchParams,
}: {
  searchParams: Promise<{
    module?: string;
    status?: string;
    groupId?: string;
    search?: string;
  }>;
}) {
  await requirePortalRole("admin");
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;
  const data = await getAdminAllResults(sp);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
          {t("nav.results")}
        </h1>
        <Link
          href="/api/admin/exports?type=results&format=xlsx"
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[4px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          {t("common.exportXlsx")}
        </Link>
      </div>

      <Card>
        <CardContent className="p-4">
          <form method="GET" className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <Input
              name="search"
              defaultValue={sp.search ?? ""}
              placeholder={t("common.search")}
              className="sm:col-span-2"
            />
            <Select name="module" defaultValue={sp.module ?? "all"}>
              <option value="all">{t("common.all")} Modules</option>
              <option value="listening">{t("modules.listening")}</option>
              <option value="reading">{t("modules.reading")}</option>
              <option value="writing">{t("modules.writing")}</option>
              <option value="speaking">{t("modules.speaking")}</option>
              <option value="full_mock">{t("modules.full_mock")}</option>
            </Select>
            <Select name="groupId" defaultValue={sp.groupId ?? ""}>
              <option value="">{t("common.all")} Groups</option>
              {data.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
            <div className="flex gap-2">
              <Select name="status" defaultValue={sp.status ?? "all"}>
                <option value="all">{t("common.all")}</option>
                <option value="completed">{t("status.completed")}</option>
                <option value="submitted">{t("status.submitted")}</option>
                <option value="auto_submitted">{t("status.auto_submitted")}</option>
                <option value="partially_graded">{t("status.partially_graded")}</option>
                <option value="awaiting_review">{t("status.awaiting_review")}</option>
              </Select>
              <Button type="submit" size="sm" className="h-10 px-4">
                {t("common.filter")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-extrabold">
            {t("nav.results")} ({data.results.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.results.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
              {t("common.noData")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nav.students")}</TableHead>
                  <TableHead>{t("student.groupLabel")}</TableHead>
                  <TableHead>{t("student.testName")}</TableHead>
                  <TableHead>Band / Raw</TableHead>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.results.map((r) => (
                  <TableRow key={r.attemptId}>
                    <TableCell>
                      <div className="font-bold text-[var(--text-ink)]">
                        {r.studentName}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] font-mono">
                        {r.studentLoginId}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-muted)]">
                      {r.groupNames.join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-bold text-[var(--text-ink)]">
                        {r.testTitle}
                      </div>
                      <Badge variant="muted" className="mt-0.5">
                        {t(`modules.${r.module}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-extrabold text-[var(--soft-accent-ink)] tabular-nums whitespace-nowrap">
                      {formatBand(r.bandScore)}
                      {r.rawScore !== null && (
                        <span className="ml-1 text-xs font-medium text-[var(--text-muted)]">
                          ({r.rawScore}/40)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatDateTime(r.submittedAt, locale)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          r.status === "completed" || r.status === "submitted"
                            ? "sage"
                            : "gold"
                        }
                      >
                        {t(`status.${r.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                        <a
                          href={`/api/results/${r.attemptId}/pdf`}
                          className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-2.5 text-xs font-bold text-[var(--text-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" />
                          PDF
                        </a>
                        <Link
                          href={`/admin/results/${r.attemptId}`}
                          className="inline-flex h-8 items-center gap-1 rounded-xl bg-[var(--brand-primary)] border border-[var(--brand-primary-lip)] border-b-[3px] px-3 text-xs font-bold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] active:translate-y-[1px] transition-all"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                          {t("common.view")}
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
