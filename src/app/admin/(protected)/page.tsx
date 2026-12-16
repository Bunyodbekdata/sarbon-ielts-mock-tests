import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Layers,
  Users,
} from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getAdminDashboardData } from "@/server/admin/queries";
import { cn, formatDateTime } from "@/lib/utils";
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

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const user = await requirePortalRole("admin");
  const t = await getTranslations();
  const locale = await getLocale();
  const data = await getAdminDashboardData();

  const kpis = [
    {
      label: t("admin.totalStudents"),
      value: String(data.stats.totalStudents),
      href: "/admin/students",
      icon: GraduationCap,
      accentGold: false,
    },
    {
      label: t("admin.totalTeachers"),
      value: String(data.stats.totalTeachers),
      href: "/admin/teachers",
      icon: Users,
      accentGold: false,
    },
    {
      label: t("admin.totalGroups"),
      value: String(data.stats.totalGroups),
      href: "/admin/groups",
      icon: Layers,
      accentGold: false,
    },
    {
      label: t("admin.totalTests"),
      value: String(data.stats.totalTests),
      href: "/admin/tests",
      icon: BookOpen,
      accentGold: false,
    },
    {
      label: t("admin.testsThisWeek"),
      value: String(data.stats.testsThisWeek),
      href: "/admin/results",
      icon: ClipboardCheck,
      accentGold: false,
    },
    {
      label: t("admin.pendingAssessments"),
      value: String(data.stats.pendingAssessments),
      href: "/admin/results?status=awaiting_review",
      icon: Clock,
      accentGold: data.stats.pendingAssessments > 0,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2A26] tracking-tight">
            {t("nav.dashboard")} — {user.fullName}
          </h1>
          <p className="text-sm text-[#5A625E] mt-0.5 font-mono">{user.loginId}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/students"
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-[#0C3F30] px-4 text-sm font-medium text-white hover:bg-[#093226] whitespace-nowrap"
          >
            {t("admin.createStudent")}
          </Link>
          <Link
            href="/admin/exports"
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#E4E2DA] bg-white px-4 text-sm font-medium text-[#1F2A26] hover:bg-[#F5F4EF] whitespace-nowrap"
          >
            {t("nav.exports")}
          </Link>
        </div>
      </div>

      {data.hasDemoData && (
        <Card className="border-[#C8A64B] bg-[#FBF3DC]/35">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-[#1F2A26]">
              <AlertCircle className="h-4 w-4 text-[#C8A64B] shrink-0" />
              <span>{t("admin.demoBanner")}</span>
            </div>
            <Link
              href="/admin/settings"
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#0C3F30] hover:underline"
            >
              {t("nav.settings")} →
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} href={kpi.href} className="group block">
              <Card className="h-full transition-all duration-200 hover:border-[#0C3F30]/40 hover:-translate-y-0.5 hover:shadow-md">
                <CardHeader className="pb-2 flex flex-row items-start justify-between gap-3">
                  <CardTitle className="text-xs font-semibold text-[#5A625E] uppercase tracking-wider leading-snug">
                    {kpi.label}
                  </CardTitle>
                  <div
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                      kpi.accentGold
                        ? "bg-[#FBF3DC] text-[#7D6117]"
                        : "bg-[#DCEAE0]/60 text-[#0C3F30]"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent className="flex items-end justify-between gap-2">
                  <div className="text-2xl font-bold text-[#0C3F30] tabular-nums">
                    {kpi.value}
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#5A625E] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0C3F30]" />
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>{t("admin.recentActivity")}</CardTitle>
          <Link
            href="/admin/logs"
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-xs font-semibold text-[#0C3F30] hover:underline"
          >
            {t("nav.logs")} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {data.recentLogs.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[#5A625E]">{t("common.noData")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead>{t("admin.actor")}</TableHead>
                  <TableHead>{t("admin.action")}</TableHead>
                  <TableHead>{t("admin.target")}</TableHead>
                  <TableHead>{t("admin.ipAddress")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
                      {formatDateTime(log.createdAt, locale)}
                    </TableCell>
                    <TableCell className="text-sm font-medium">{log.actorName}</TableCell>
                    <TableCell>
                      <Badge variant="sage" className="font-mono">
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[#5A625E]">
                      {log.targetType ? (
                        <span className="inline-flex max-w-[180px] items-center gap-1.5">
                          <Badge variant="muted" className="font-mono shrink-0">
                            {log.targetType}
                          </Badge>
                          <span
                            className="truncate font-mono"
                            title={log.targetId ?? ""}
                          >
                            {log.targetId?.slice(0, 8) ?? ""}
                          </span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-[#5A625E] tabular-nums whitespace-nowrap">
                      {log.ip ?? "—"}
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
