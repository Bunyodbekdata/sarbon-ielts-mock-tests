import { getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getStudentContext } from "@/server/student/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { PasswordChangeForm } from "@/components/student/ProfileForms";

export const dynamic = "force-dynamic";

export default async function StudentProfilePage() {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const ctx = await getStudentContext(user.id);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-[#1F2A26]">
        {t("student.profileTitle")}
      </h1>

      <Card>
        <CardHeader>
          <CardTitle>{user.fullName}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-xs text-[#6B7570]">{t("auth.loginIdLabel")}</div>
            <div className="font-mono font-semibold mt-0.5">{user.loginId}</div>
          </div>
          <div>
            <div className="text-xs text-[#6B7570]">
              {t("student.targetBandLabel")}
            </div>
            <div className="font-semibold mt-0.5">
              {ctx.targetBand.toFixed(1)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6B7570]">{t("student.groupLabel")}</div>
            <div className="font-medium mt-0.5">
              {ctx.groups.map((g) => g.name).join(", ") || "—"}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6B7570]">{t("student.teacherLabel")}</div>
            <div className="font-medium mt-0.5">
              {ctx.teachers.map((tc) => tc.fullName).join(", ") || "—"}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("student.preferredLanguage")}</CardTitle>
        </CardHeader>
        <CardContent>
          <LanguageSelector variant="light" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("student.changePassword")}</CardTitle>
        </CardHeader>
        <CardContent>
          <PasswordChangeForm />
        </CardContent>
      </Card>
    </div>
  );
}
