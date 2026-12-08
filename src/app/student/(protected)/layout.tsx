import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, isNull, sql } from "drizzle-orm";
import { GATE_COOKIE, verifyGateToken } from "@/server/auth";
import { requirePortalRole } from "@/server/authz";
import { db } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { getSetting } from "@/server/settings";
import { StudentShell } from "@/components/layouts/StudentShell";

export const dynamic = "force-dynamic";

export default async function StudentProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePortalRole("student");

  const gateEnabled = await getSetting("access_gate_enabled");
  if (gateEnabled) {
    const cookieStore = await cookies();
    const gateToken = cookieStore.get(GATE_COOKIE)?.value;
    if (!verifyGateToken(gateToken)) {
      redirect("/access");
    }
  }

  const unreadRow = await db
    .select({ count: sql<number>`count(*)` })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)))
    .get();

  return (
    <StudentShell user={user} unreadNotifications={unreadRow?.count ?? 0}>
      {children}
    </StudentShell>
  );
}
