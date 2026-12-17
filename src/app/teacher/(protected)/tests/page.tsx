import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { BookOpen, CalendarClock, ClipboardCheck, Eye, Plus } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherTestsList } from "@/server/teacher/queries";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TestStatusActions } from "@/components/teacher/TestStatusActions";

export const dynamic = "force-dynamic";

function formatSourceLabel(source: string): string {
  const s = source.trim().toLowerCase();
  if (s === "cambridge_19" || s === "cambridge-19") return "Cambridge 19";
  if (s === "sarbon") return "Sarbon";
  if (s === "custom") return "Full Mock / Custom";
  return source
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function sortCambridgeTests<T extends { title: string; module: string }>(items: T[]): T[] {
  const modOrder: Record<string, number> = {
    listening: 1,
    reading: 2,
    writing: 3,
    speaking: 4,
    full_mock: 0,
  };
  const extractTestNum = (title: string) => {
    const m = /Test\s+(\d+)/i.exec(title);
    return m ? Number.parseInt(m[1], 10) : 99;
  };
  return [...items].sort((a, b) => {
    const numDiff = extractTestNum(a.title) - extractTestNum(b.title);
    if (numDiff !== 0) return numDiff;
    return (modOrder[a.module] ?? 9) - (modOrder[b.module] ?? 9);
  });
}

export default async function TeacherTestsPage() {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();
  const testsList = await getTeacherTestsList(user);

  const fullMockGroup = testsList.filter(
    (item) =>
      item.module === "full_mock" ||
      item.title.toLowerCase().startsWith("mock ")
  );
  const cambridgeGroup = sortCambridgeTests(
    testsList.filter((item) => {
      const s = item.source.trim().toLowerCase();
      return s === "cambridge_19" || s === "cambridge-19";
    })
  );
  const otherGroup = testsList.filter(
    (item) => !fullMockGroup.includes(item) && !cambridgeGroup.includes(item)
  );

  const sections = [
    {
      key: "mocks",
      title: t("teacher.sectionFullMocks"),
      icon: ClipboardCheck,
      items: fullMockGroup,
    },
    {
      key: "cambridge",
      title: t("teacher.sectionCambridgeLibrary"),
      icon: BookOpen,
      items: cambridgeGroup,
    },
    ...(otherGroup.length > 0
      ? [
          {
            key: "other",
            title: t("teacher.sectionOtherTests"),
            icon: BookOpen,
            items: otherGroup,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
            {t("nav.tests")}
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {t("nav.testBank")} ({testsList.length})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/teacher/assignments"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-[var(--border-subtle)] border-b-[4px] border-b-[var(--border-lip)] bg-[var(--bg-card)] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--text-ink)] hover:bg-[var(--bg-paper)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
          >
            <CalendarClock className="h-4 w-4" />
            {t("teacher.assignTest")}
          </Link>
          <Link
            href="/teacher/tests/new"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-cta)] border border-[var(--brand-cta-lip)] border-b-[4px] px-4 text-xs font-extrabold uppercase tracking-wide text-[var(--brand-cta-ink)] hover:bg-[var(--brand-cta-hover)] active:translate-y-[2px] active:border-b-[2px] transition-all whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {t("teacher.uploadNewTest")}
          </Link>
        </div>
      </div>

      {sections.map((sec) => {
        const Icon = sec.icon;
        return (
          <Card key={sec.key}>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] border border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)]">
                  <Icon className="h-4 w-4" />
                </span>
                <CardTitle className="font-extrabold">
                  {sec.title} ({sec.items.length})
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              {sec.items.length === 0 ? (
                <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
                  {t("common.noData")}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("student.testName")}</TableHead>
                      <TableHead>Module</TableHead>
                      <TableHead>{t("student.duration")}</TableHead>
                      <TableHead>{t("common.status")}</TableHead>
                      <TableHead>{t("common.date")}</TableHead>
                      <TableHead className="text-right">{t("common.actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sec.items.map((item) => {
                      const isOwner = item.createdBy === user.id;
                      return (
                        <TableRow key={item.id}>
                          <TableCell>
                            <div className="font-bold text-[var(--text-ink)]">
                              {item.title}
                            </div>
                            <div className="mt-1">
                              <Badge variant="muted">
                                {formatSourceLabel(item.source)}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={item.module === "full_mock" ? "gold" : "sage"}>
                              {t(`modules.${item.module}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                            {Math.round(item.durationSeconds / 60)} {t("common.minutes")}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                item.status === "published"
                                  ? "sage"
                                  : item.status === "draft"
                                    ? "gold"
                                    : "muted"
                              }
                            >
                              {t(`status.${item.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                            {formatDate(item.updatedAt, locale)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center justify-end gap-3 whitespace-nowrap">
                              <Link
                                href={`/teacher/tests/${item.id}`}
                                className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)] bg-[var(--bg-paper)] px-3 text-xs font-bold text-[var(--soft-accent-ink)] hover:bg-[var(--bg-canvas)] active:translate-y-[1px] transition-all"
                              >
                                <Eye className="h-3.5 w-3.5 shrink-0" />
                                {t("common.view")}
                              </Link>
                              {isOwner && (
                                <TestStatusActions
                                  testId={item.id}
                                  status={item.status}
                                  canEdit={isOwner}
                                  attemptCount={1}
                                />
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
