import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { LoginCard } from "@/components/auth/LoginCard";

export const dynamic = "force-dynamic";

export default async function StudentLoginPage() {
  const user = await getCurrentUser();
  if (user?.role === "student") {
    redirect("/student");
  }
  return <LoginCard portal="student" activateHref="/student/activate" />;
}
