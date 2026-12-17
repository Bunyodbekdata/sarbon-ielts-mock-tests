import { getLocale, getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { getTeacherAssignmentsData } from "@/server/teacher/queries";
import { AssignmentManager } from "@/components/teacher/AssignmentManager";

export const dynamic = "force-dynamic";

function toLocalDatetimeValue(ms: number) {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default async function TeacherAssignmentsPage() {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const locale = await getLocale();

  const data = await getTeacherAssignmentsData(user);
  const nowMs = data.nowMs;
  const defaultOpensLocal = toLocalDatetimeValue(nowMs);
  const defaultClosesLocal = toLocalDatetimeValue(nowMs + 14 * 86_400_000);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-ink)]">
          {t("nav.assignments")}
        </h1>
      </div>

      <AssignmentManager
        tests={data.tests}
        groups={data.groups}
        students={data.students}
        assignments={data.assignments}
        defaultOpensLocal={defaultOpensLocal}
        defaultClosesLocal={defaultClosesLocal}
        nowMs={nowMs}
        locale={locale}
      />
    </div>
  );
}
