import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getAdminTeachersList } from "@/server/admin/queries";
import { TeacherManager } from "@/components/admin/TeacherManager";

export const dynamic = "force-dynamic";

export default async function AdminTeachersPage() {
  await requirePortalRole("admin");
  const t = await getTranslations();
  const data = await getAdminTeachersList();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2A26]">{t("nav.teachers")}</h1>
      </div>
      <TeacherManager teachers={data.teachers} groups={data.groups} />
    </div>
  );
}
