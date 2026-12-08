import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTeacherTestsList } from "@/server/teacher/queries";
import { TestBuilderForm } from "@/components/teacher/TestBuilderForm";

export const dynamic = "force-dynamic";

export default async function TeacherNewTestPage() {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const testsList = await getTeacherTestsList(user);

  const publishedTests = testsList
    .filter((item) => item.status === "published" && item.module !== "full_mock")
    .map((item) => ({
      id: item.id,
      title: item.title,
      module: item.module,
    }));

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/teacher/tests"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7570] hover:text-[#0C3F30] mb-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.tests")}
        </Link>
        <h1 className="text-2xl font-bold text-[#1F2A26]">
          {t("teacher.testBuilder")}
        </h1>
      </div>

      <TestBuilderForm publishedTests={publishedTests} />
    </div>
  );
}
