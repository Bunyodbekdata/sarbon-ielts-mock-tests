import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getPublicRegistrationOptions } from "@/server/registration";
import { LoginCard } from "@/components/auth/LoginCard";

export const dynamic = "force-dynamic";

export default async function StudentLoginPage() {
  const user = await getCurrentUser();
  if (user?.role === "student") {
    redirect("/student");
  }
  const registrationOptions = await getPublicRegistrationOptions();
  return (
    <LoginCard
      portal="student"
      activateHref="/student/activate"
      registrationOptions={registrationOptions}
    />
  );
}
