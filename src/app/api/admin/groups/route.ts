import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import { groupStudents, groupTeachers, groups } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { notifyTeachersOfGroupAssignment } from "@/server/admin/users";
import { logActivity } from "@/server/audit";

const createGroupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  level: z.string().trim().min(1).max(60).default("IELTS"),
  teacherIds: z.array(z.string().min(1)).optional(),
  studentIds: z.array(z.string().min(1)).optional(),
});

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = createGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid group payload" },
      { status: 400 }
    );
  }

  const now = Date.now();
  const groupId = crypto.randomUUID();
  await db.insert(groups).values({
    id: groupId,
    name: parsed.data.name,
    level: parsed.data.level,
    status: "active",
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  });

  const teacherIds = Array.from(new Set(parsed.data.teacherIds ?? []));
  if (teacherIds.length > 0) {
    await db
      .insert(groupTeachers)
      .values(
        teacherIds.map((tid) => ({
          groupId,
          teacherId: tid,
          role: "owner" as const,
          assignedAt: now,
        }))
      )
      .onConflictDoNothing();
    await notifyTeachersOfGroupAssignment(teacherIds, parsed.data.name, groupId, now);
  }

  const studentIds = Array.from(new Set(parsed.data.studentIds ?? []));
  if (studentIds.length > 0) {
    await db
      .insert(groupStudents)
      .values(studentIds.map((sid) => ({ groupId, studentId: sid, joinedAt: now })))
      .onConflictDoNothing();
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: actor.id,
    actorRole: actor.role,
    action: "admin.create_group",
    targetType: "group",
    targetId: groupId,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { name: parsed.data.name },
    now,
  });

  return NextResponse.json({ ok: true, id: groupId });
}
