import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { LoginCard } from "@/components/auth/LoginCard";

export const dynamic = "force-dynamic";

export default async function TeacherLoginPage() {
  const user = await getCurrentUser();
  if (user?.role === "teacher") {
    redirect("/teacher");
  }
  return <LoginCard portal="teacher" activateHref="/teacher/activate" />;
}
