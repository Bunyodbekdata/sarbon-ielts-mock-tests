import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getAdminGroupsData } from "@/server/admin/queries";
import { ExportCenter } from "@/components/admin/ExportCenter";

export const dynamic = "force-dynamic";

export default async function AdminExportsPage() {
  await requirePortalRole("admin");
  const t = await getTranslations();
  const data = await getAdminGroupsData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2A26]">{t("nav.exports")}</h1>
      </div>
      <ExportCenter
        groups={data.groups.map((g) => ({ id: g.id, name: g.name }))}
      />
    </div>
  );
}
