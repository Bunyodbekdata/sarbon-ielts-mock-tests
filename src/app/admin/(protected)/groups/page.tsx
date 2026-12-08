import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getAdminGroupsData } from "@/server/admin/queries";
import { GroupManager } from "@/components/admin/GroupManager";

export const dynamic = "force-dynamic";

export default async function AdminGroupsPage() {
  await requirePortalRole("admin");
  const t = await getTranslations();
  const data = await getAdminGroupsData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2A26]">{t("nav.allGroups")}</h1>
      </div>
      <GroupManager
        groups={data.groups}
        allTeachers={data.allTeachers}
        allStudents={data.allStudents}
      />
    </div>
  );
}
