import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import {
  examAttempts,
  groupStudents,
  groupTeachers,
  sessions,
  studentProfiles,
  teacherProfiles,
  users,
} from "@/server/db/schema";
import { hashPassword, issueActivationCode } from "@/server/auth";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { logActivity } from "@/server/audit";

const patchUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal("")),
  status: z.enum(["active", "deactivated"]).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  password: z.string().trim().min(4).max(128).optional().or(z.literal("")),
  targetBand: z.number().min(0).max(9).optional(),
  canUploadTests: z.boolean().optional(),
  groupIds: z.array(z.string().min(1)).optional(),
  unlock: z.boolean().optional(),
  issueCode: z.enum(["activation", "password_reset"]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> }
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

  const { userId } = await context.params;
  const target = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.role === "admin" && target.id === actor.id && request) {
    // Allow viewing/no-op, disallow self deactivation below
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid user update" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.status === "deactivated" && target.id === actor.id) {
    return NextResponse.json(
      { error: "Cannot deactivate your own administrator account." },
      { status: 400 }
    );
  }

  const now = Date.now();
  const updates: Partial<typeof users.$inferInsert> = { updatedAt: now };
  if (d.fullName !== undefined) updates.fullName = d.fullName;
  if (d.email !== undefined) updates.email = d.email ? d.email : null;
  if (d.status !== undefined) updates.status = d.status;
  if (d.unlock) {
    updates.failedLoginCount = 0;
    updates.lockedUntil = null;
  }
  if (d.password && d.password.trim().length >= 4) {
    updates.passwordHash = await hashPassword(d.password.trim());
    if (target.status === "pending_activation" && d.status === undefined) {
      updates.status = "active";
    }
    updates.failedLoginCount = 0;
    updates.lockedUntil = null;
  }

  await db.update(users).set(updates).where(eq(users.id, userId));

  if (d.status === "deactivated") {
    await db.delete(sessions).where(eq(sessions.userId, userId));
  }

  if (target.role === "student" && (d.targetBand !== undefined || d.phone !== undefined)) {
    const prof = await db
      .select()
      .from(studentProfiles)
      .where(eq(studentProfiles.userId, userId))
      .get();
    if (prof) {
      await db
        .update(studentProfiles)
        .set({
          targetBand: d.targetBand ?? prof.targetBand,
          phone: d.phone !== undefined ? d.phone : prof.phone,
        })
        .where(eq(studentProfiles.userId, userId));
    } else {
      await db.insert(studentProfiles).values({
        userId,
        targetBand: d.targetBand ?? 7.0,
        phone: d.phone ?? null,
      });
    }
  }

  if (target.role === "teacher" && (d.canUploadTests !== undefined || d.phone !== undefined)) {
    const prof = await db
      .select()
      .from(teacherProfiles)
      .where(eq(teacherProfiles.userId, userId))
      .get();
    if (prof) {
      await db
        .update(teacherProfiles)
        .set({
          canUploadTests: d.canUploadTests ?? prof.canUploadTests,
          phone: d.phone !== undefined ? d.phone : prof.phone,
        })
        .where(eq(teacherProfiles.userId, userId));
    } else {
      await db.insert(teacherProfiles).values({
        userId,
        canUploadTests: d.canUploadTests ?? true,
        phone: d.phone ?? null,
      });
    }
  }

  if (d.groupIds !== undefined) {
    const gIds = Array.from(new Set(d.groupIds)).filter(Boolean);
    await db.transaction(async (tx) => {
      if (target.role === "student") {
        await tx
          .delete(groupStudents)
          .where(eq(groupStudents.studentId, userId));
        if (gIds.length > 0) {
          await tx
            .insert(groupStudents)
            .values(
              gIds.map((gid) => ({ groupId: gid, studentId: userId, joinedAt: now }))
            )
            .onConflictDoNothing();
        }
      } else if (target.role === "teacher") {
        await tx
          .delete(groupTeachers)
          .where(eq(groupTeachers.teacherId, userId));
        if (gIds.length > 0) {
          await tx
            .insert(groupTeachers)
            .values(
              gIds.map((gid) => ({
                groupId: gid,
                teacherId: userId,
                role: "owner" as const,
                assignedAt: now,
              }))
            )
            .onConflictDoNothing();
        }
      }
    });
  }

  let issuedCode: { code: string; expiresAt: number } | null = null;
  if (d.issueCode) {
    issuedCode = await issueActivationCode(
      userId,
      d.issueCode,
      actor.id,
      db,
      now
    );
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: actor.id,
    actorRole: actor.role,
    action: "admin.update_user",
    targetType: "user",
    targetId: userId,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: {
      status: d.status,
      unlock: d.unlock,
      issueCode: d.issueCode ?? null,
    },
    now,
  });

  return NextResponse.json({
    ok: true,
    issuedCode: issuedCode?.code ?? null,
    expiresAt: issuedCode?.expiresAt ?? null,
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ userId: string }> }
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

  const { userId } = await context.params;
  if (userId === actor.id) {
    return NextResponse.json(
      { error: "Cannot delete your own account." },
      { status: 400 }
    );
  }

  const existingAttempt = await db
    .select({ id: examAttempts.id })
    .from(examAttempts)
    .where(eq(examAttempts.studentId, userId))
    .get();
  if (existingAttempt) {
    return NextResponse.json(
      { error: "User has examination history. Deactivate instead of deleting." },
      { status: 409 }
    );
  }

  await db.delete(users).where(eq(users.id, userId));
  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: actor.id,
    actorRole: actor.role,
    action: "admin.delete_user",
    targetType: "user",
    targetId: userId,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return NextResponse.json({ ok: true });
}
