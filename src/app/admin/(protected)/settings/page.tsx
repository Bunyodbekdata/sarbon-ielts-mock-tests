import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Palette } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getAllSettings } from "@/server/settings";
import { getAdminDashboardData } from "@/server/admin/queries";
import {
  DEFAULT_THEME,
  THEME_COOKIE_NAME,
  isValidSarbonTheme,
} from "@/lib/theme";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ThemePicker } from "@/components/student/ThemePicker";
import { PlatformSettingsForm } from "@/components/admin/PlatformSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requirePortalRole("admin");
  const [t, cookieStore, settings, dash] = await Promise.all([
    getTranslations(),
    cookies(),
    getAllSettings(),
    getAdminDashboardData(),
  ]);

  const rawTheme = cookieStore.get(THEME_COOKIE_NAME)?.value;
  const activeTheme = isValidSarbonTheme(rawTheme) ? rawTheme : DEFAULT_THEME;
  const { access_gate_code_hash, ...safeSettings } = settings;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--text-ink)]">
          {t("nav.settings")}
        </h1>
      </div>

      {/* Eye-Comfort Color Theme Selector */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--soft-accent-bg)] text-[var(--soft-accent-ink)]">
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>{t("student.themeSectionTitle")}</CardTitle>
              <CardDescription>{t("student.themeSectionSubtitle")}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ThemePicker initialTheme={activeTheme} />
        </CardContent>
      </Card>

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
