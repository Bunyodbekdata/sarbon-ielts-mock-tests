import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getAllSettings } from "@/server/settings";
import { getAdminDashboardData } from "@/server/admin/queries";
import { PlatformSettingsForm } from "@/components/admin/PlatformSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requirePortalRole("admin");
  const t = await getTranslations();
  const [settings, dash] = await Promise.all([
    getAllSettings(),
    getAdminDashboardData(),
  ]);

  const { access_gate_code_hash, ...safeSettings } = settings;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2A26]">
          {t("nav.settings")}
        </h1>
      </div>
      <PlatformSettingsForm
        initial={{
          ...safeSettings,
          hasAccessGateCode: Boolean(access_gate_code_hash),
        }}
        hasDemoData={dash.hasDemoData}
      />
    </div>
  );
}
