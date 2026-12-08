import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getAdminStudentsList } from "@/server/admin/queries";
import { StudentManager } from "@/components/admin/StudentManager";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  await requirePortalRole("admin");
  const t = await getTranslations();
  const data = await getAdminStudentsList();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2A26]">{t("nav.students")}</h1>
      </div>
      <StudentManager students={data.students} groups={data.groups} />
    </div>
  );
}
