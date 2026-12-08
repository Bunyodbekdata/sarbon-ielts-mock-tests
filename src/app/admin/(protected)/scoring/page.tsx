import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getAdminScoringTables } from "@/server/admin/queries";
import { BandTableEditor } from "@/components/admin/BandTableEditor";

export const dynamic = "force-dynamic";

export default async function AdminScoringPage() {
  await requirePortalRole("admin");
  const t = await getTranslations();
  const tables = await getAdminScoringTables();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2A26]">
          {t("admin.bandTableEditor")}
        </h1>
      </div>
      <BandTableEditor tables={tables} />
    </div>
  );
}
