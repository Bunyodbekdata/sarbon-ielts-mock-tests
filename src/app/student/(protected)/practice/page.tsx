import { requirePortalRole } from "@/server/authz";
import { finalizeExpiredForStudent } from "@/server/exam/engine";
import { getStudentPracticeCatalog } from "@/server/student/queries";
import { PracticeLibraryClient } from "@/components/student/PracticeLibraryClient";

export const dynamic = "force-dynamic";

export default async function StudentPracticePage() {
  const user = await requirePortalRole("student");
  await finalizeExpiredForStudent(user.id);
  const catalog = await getStudentPracticeCatalog(user.id);

  return <PracticeLibraryClient catalog={catalog} />;
}
