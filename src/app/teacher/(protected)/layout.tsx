import React from "react";
import { and, eq, isNull, sql } from "drizzle-orm";
import { requirePortalRole } from "@/server/authz";
import { db } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { StaffShell } from "@/components/layouts/StaffShell";

export const dynamic = "force-dynamic";

export default async function TeacherProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePortalRole("teacher");

  const unreadRow = await db
    .select({ count: sql<number>`count(*)` })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)))
    .get();

  return (
    <StaffShell
      role="teacher"
      user={user}
      unreadNotifications={unreadRow?.count ?? 0}
    >
      {children}
    </StaffShell>
  );
}
