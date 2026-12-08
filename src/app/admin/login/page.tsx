import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { LoginCard } from "@/components/auth/LoginCard";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const user = await getCurrentUser();
  if (user?.role === "admin") {
    redirect("/admin");
  }
  return <LoginCard portal="admin" />;
}
