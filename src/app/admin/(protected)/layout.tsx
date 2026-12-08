import React from "react";
import { requirePortalRole } from "@/server/authz";
import { StaffShell } from "@/components/layouts/StaffShell";

export const dynamic = "force-dynamic";

export default async function AdminProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePortalRole("admin");

  return (
    <StaffShell role="admin" user={user}>
      {children}
    </StaffShell>
  );
}
