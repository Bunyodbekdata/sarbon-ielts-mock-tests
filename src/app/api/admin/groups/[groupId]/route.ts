import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import {
  groupStudents,
  groupTeachers,
  groups,
  testAssignments,
} from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { notifyTeachersOfGroupAssignment } from "@/server/admin/users";
import { logActivity } from "@/server/audit";

const patchGroupSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  level: z.string().trim().min(1).max(60).optional(),
  status: z.enum(["active", "archived"]).optional(),
  teacherIds: z.array(z.string().min(1)).optional(),
  studentIds: z.array(z.string().min(1)).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string }> }
) {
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

  const { groupId } = await context.params;
  const existing = await db
    .select()
    .from(groups)
    .where(eq(groups.id, groupId))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Group not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = patchGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid group update" }, { status: 400 });
  }

  const now = Date.now();
  const nextName = parsed.data.name ?? existing.name;
  let newlyAddedTeachers: string[] = [];

  await db.transaction(async (tx) => {
    await tx
      .update(groups)
      .set({
        name: nextName,
        level: parsed.data.level ?? existing.level,
        status: parsed.data.status ?? existing.status,
        updatedAt: now,
      })
      .where(eq(groups.id, groupId));

    if (parsed.data.teacherIds !== undefined) {
      const prevTeachers = await tx
        .select({ teacherId: groupTeachers.teacherId })
        .from(groupTeachers)
        .where(eq(groupTeachers.groupId, groupId));
      const prevSet = new Set(prevTeachers.map((p) => p.teacherId));

      const nextIds = Array.from(new Set(parsed.data.teacherIds));
      await tx.delete(groupTeachers).where(eq(groupTeachers.groupId, groupId));
      if (nextIds.length > 0) {
        await tx
          .insert(groupTeachers)
          .values(
            nextIds.map((tid) => ({
              groupId,
              teacherId: tid,
              role: "owner" as const,
              assignedAt: now,
            }))
          )
          .onConflictDoNothing();
        newlyAddedTeachers = nextIds.filter((id) => !prevSet.has(id));
      }
    }

    if (parsed.data.studentIds !== undefined) {
      const nextIds = Array.from(new Set(parsed.data.studentIds));
      await tx.delete(groupStudents).where(eq(groupStudents.groupId, groupId));
      if (nextIds.length > 0) {
        await tx
          .insert(groupStudents)
          .values(
            nextIds.map((sid) => ({ groupId, studentId: sid, joinedAt: now }))
          )
          .onConflictDoNothing();
      }
    }
  });

  if (newlyAddedTeachers.length > 0) {
    await notifyTeachersOfGroupAssignment(
      newlyAddedTeachers,
      nextName,
      groupId,
      now
    );
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: actor.id,
    actorRole: actor.role,
    action: "admin.update_group",
    targetType: "group",
    targetId: groupId,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { name: nextName },
    now,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ groupId: string }> }
) {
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

  const { groupId } = await context.params;
  const hasAsg = await db
    .select({ id: testAssignments.id })
    .from(testAssignments)
    .where(eq(testAssignments.groupId, groupId))
    .get();
  if (hasAsg) {
    return NextResponse.json(
      { error: "Group has test assignments. Archive it instead of deleting." },
      { status: 409 }
    );
  }

  await db.delete(groups).where(eq(groups.id, groupId));
  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: actor.id,
    actorRole: actor.role,
    action: "admin.delete_group",
    targetType: "group",
    targetId: groupId,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return NextResponse.json({ ok: true });
}
