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
        <h1 className="text-2xl font-bold text-[#1F2A26] tracking-tight">
          {t("nav.groups")}
        </h1>
      </div>

      {groups.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-[#5A625E]">
            {t("common.noData")}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((grp) => (
            <Card key={grp.id}>
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-lg bg-[#DCEAE0] text-[#0C3F30] flex items-center justify-center">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base">{grp.name}</CardTitle>
                    <p className="text-xs text-[#5A625E]">{grp.level}</p>
                  </div>
                </div>
                <Badge variant={grp.status === "active" ? "sage" : "muted"}>
                  {grp.role === "owner"
                    ? "Lead Teacher"
                    : grp.role === "co_teacher"
                      ? "Co-Teacher"
                      : grp.role.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F5F4EF] p-3">
                  <div>
                    <div className="text-[11px] uppercase text-[#5A625E]">
                      {t("teacher.studentCount")}
                    </div>
                    <div className="text-lg font-bold text-[#1F2A26]">
                      {grp.studentCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase text-[#5A625E]">
                      {t("teacher.overallAverage")}
                    </div>
                    <div className="text-lg font-bold text-[#0C3F30]">
                      {formatBand(grp.averageBand)}
                    </div>
                  </div>
                </div>
                <Link
                  href={`/teacher/groups/${grp.id}`}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#0C3F30] px-4 py-2 text-sm font-medium text-white hover:bg-[#093226]"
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
