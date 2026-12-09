import { getLocale, getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getAdminLogsData } from "@/server/admin/queries";
import { formatDateTime } from "@/lib/utils";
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

export default async function AdminLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; portal?: string }>;
}) {
  await requirePortalRole("admin");
  const t = await getTranslations();
  const locale = await getLocale();
  const sp = await searchParams;
  const data = await getAdminLogsData(sp);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#1F2A26]">{t("nav.logs")}</h1>
      </div>

      <Card>
        <CardContent className="p-4">
          <form method="GET" className="flex flex-wrap gap-3">
            <Input
              name="action"
              defaultValue={sp.action ?? ""}
              placeholder="Filter activity action..."
              className="w-64"
            />
            <Select name="portal" defaultValue={sp.portal ?? "all"} className="w-48">
              <option value="all">All Login Portals</option>
              <option value="student">Student</option>
              <option value="teacher">Teacher</option>
              <option value="admin">Admin</option>
            </Select>
            <Button type="submit" size="sm">
              {t("common.filter")}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.activityLogs")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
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
              {data.activityLogs.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
                    {formatDateTime(l.createdAt, locale)}
                  </TableCell>
                  <TableCell className="text-sm font-medium">{l.actorLabel}</TableCell>
                  <TableCell>
                    <Badge variant="sage" className="font-mono">
                      {l.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs font-mono text-[#5A625E]">
                    {l.targetType ? `${l.targetType}:${l.targetId?.slice(0, 8) ?? ""}` : "—"}
                  </TableCell>
                  <TableCell className="text-xs font-mono text-[#5A625E] tabular-nums">
                    {l.ip ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.loginHistory")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.date")}</TableHead>
                <TableHead>Login ID</TableHead>
                <TableHead>Portal</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>{t("admin.ipAddress")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.loginAttempts.map((la) => (
                <TableRow key={la.id}>
                  <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
                    {formatDateTime(la.createdAt, locale)}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{la.loginId}</TableCell>
                  <TableCell>
                    <Badge variant="muted">{la.portal}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={la.success ? "sage" : "danger"}>
                      {la.success ? "Success" : la.reason || "Failed"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs font-mono text-[#5A625E] tabular-nums">
                    {la.ip}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
