import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardCheck, Download } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import {
  getTeacherGroupsList,
  getTeacherSubmissionsList,
} from "@/server/teacher/queries";
import { cn, formatBand, formatDateTime } from "@/lib/utils";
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

export default async function TeacherSubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    module?: string;
    status?: string;
    groupId?: string;
    search?: string;
  }>;
}) {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;

  const [groups, rows] = await Promise.all([
    getTeacherGroupsList(user.id),
    getTeacherSubmissionsList(user.id, sp),
  ]);

  const activeStatus = sp.status ?? "all";
  const statusTabs = [
    { key: "all", label: t("common.all"), href: "/teacher/submissions" },
    {
      key: "awaiting_review",
      label: t("status.awaiting_review"),
      href: "/teacher/submissions?status=awaiting_review",
    },
    {
      key: "published",
      label: t("teacher.published"),
      href: "/teacher/submissions?status=published",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
            {t("nav.submissions")}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statusTabs.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              className={cn(
                "inline-flex h-9 items-center rounded-xl px-3.5 text-xs font-bold border-2 border-b-[3px] active:translate-y-[1px] transition-all whitespace-nowrap",
                activeStatus === tab.key
                  ? "bg-[var(--brand-primary)] border-[var(--brand-primary-lip)] text-[var(--brand-primary-text)]"
                  : "bg-[var(--bg-card)] border-[var(--border-subtle)] border-b-[var(--border-lip)] text-[var(--text-ink)] hover:bg-[var(--bg-paper)]"
              )}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Filters */}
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
              <option value="writing">{t("modules.writing")}</option>
              <option value="speaking">{t("modules.speaking")}</option>
              <option value="listening">{t("modules.listening")}</option>
              <option value="reading">{t("modules.reading")}</option>
              <option value="full_mock">{t("modules.full_mock")}</option>
            </Select>
            <Select name="status" defaultValue={sp.status ?? "all"}>
              <option value="all">{t("common.all")} Status</option>
              <option value="awaiting_review">{t("status.awaiting_review")}</option>
              <option value="published">{t("teacher.published")}</option>
            </Select>
            <div className="flex gap-2">
              <Select name="groupId" defaultValue={sp.groupId ?? ""}>
                <option value="">{t("common.all")} Groups</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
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
            {t("nav.submissions")} ({rows.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {rows.length === 0 ? (
            <p className="px-6 py-8 text-sm text-[var(--text-muted)] text-center">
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
                {rows.map((row) => (
                  <TableRow key={row.attemptId}>
                    <TableCell>
                      <Link
                        href={`/teacher/students/${row.studentId}`}
                        className="font-bold text-[var(--text-ink)] hover:text-[var(--soft-accent-ink)] hover:underline"
                      >
                        {row.studentName}
                      </Link>
                      <div className="text-xs text-[var(--text-muted)] font-mono">
                        {row.studentLoginId}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs font-medium text-[var(--text-muted)]">
                      {row.groupNames.join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      <div className="font-bold text-sm text-[var(--text-ink)]">
                        {row.testTitle}
                      </div>
                      <Badge variant="muted" className="mt-0.5">
                        {t(`modules.${row.module}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-extrabold text-[var(--soft-accent-ink)] tabular-nums whitespace-nowrap">
                      {row.bandScore !== null ? formatBand(row.bandScore) : "—"}
                      {row.rawScore !== null && (
                        <span className="ml-1 text-xs font-medium text-[var(--text-muted)]">
                          ({row.rawScore}/40)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatDateTime(row.submittedAt, locale)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.needsReview ? "gold" : "sage"}>
                        {row.needsReview
                          ? t("status.awaiting_review")
                          : t(`status.${row.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                        {row.pdfFileId && (
                          <a
                            href={`/api/files/${row.pdfFileId}?download=1`}
                            className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-2.5 text-xs font-bold text-[var(--text-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </a>
                        )}
                        <Link
                          href={`/teacher/submissions/${row.attemptId}`}
                          className={cn(
                            "inline-flex h-8 items-center gap-1 rounded-xl border border-b-[3px] px-3 text-xs font-extrabold active:translate-y-[1px] transition-all",
                            row.needsReview
                              ? "bg-[var(--brand-cta)] border-[var(--brand-cta-lip)] text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)]"
                              : "bg-[var(--brand-primary)] border-[var(--brand-primary-lip)] text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)]"
                          )}
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          {row.module === "writing" || row.module === "speaking"
                            ? t("teacher.assessSubmission")
                            : t("common.view")}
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
