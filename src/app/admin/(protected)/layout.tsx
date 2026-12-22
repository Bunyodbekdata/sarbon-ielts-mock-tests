import React from "react";
import { eq } from "drizzle-orm";
import { requirePortalRole } from "@/server/authz";
import { db } from "@/server/db";
import { registrationRequests } from "@/server/db/schema";
import { StaffShell } from "@/components/layouts/StaffShell";

export const dynamic = "force-dynamic";

export default async function AdminProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePortalRole("admin");
  const pendingReqs = await db
    .select({ id: registrationRequests.id })
    .from(registrationRequests)
    .where(eq(registrationRequests.status, "pending"));

  return (
    <StaffShell
      role="admin"
      user={user}
      pendingRequestsCount={pendingReqs.length}
    >
      {children}
    </StaffShell>
  );
}
