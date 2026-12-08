import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  AuthError,
  canAccessGroup,
  canAccessStudent,
  requireRole,
} from "@/server/authz";
import { db } from "@/server/db";
import { examAttempts, testAssignments } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { logActivity } from "@/server/audit";

const patchAssignmentSchema = z.object({
  opensAt: z.number().int().positive().optional(),
  closesAt: z.number().int().positive().optional(),
  maxAttempts: z.number().int().min(1).max(20).optional(),
  durationOverrideSeconds: z.number().int().min(60).max(14400).nullable().optional(),
});

async function loadScopedAssignment(
  actor: { id: string; role: "teacher" | "admin" },
  id: string
) {
  const row = await db
    .select()
    .from(testAssignments)
    .where(eq(testAssignments.id, id))
    .get();
  if (!row) return { error: "Not found", status: 404 as const };

  if (actor.role !== "admin") {
    if (row.groupId && !(await canAccessGroup(actor, row.groupId))) {
      return { error: "Forbidden", status: 403 as const };
    }
    if (row.studentId && !(await canAccessStudent(actor, row.studentId))) {
      return { error: "Forbidden", status: 403 as const };
    }
  }
  return { row };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let user;
  try {
    user = await requireRole(["teacher", "admin"]);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const scoped = await loadScopedAssignment(
    { id: user.id, role: user.role as "teacher" | "admin" },
    id
  );
  if ("error" in scoped) {
    return NextResponse.json({ error: scoped.error }, { status: scoped.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = patchAssignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid assignment update" }, { status: 400 });
  }

  const nextOpens = parsed.data.opensAt ?? scoped.row.opensAt;
  const nextCloses = parsed.data.closesAt ?? scoped.row.closesAt;
  if (nextCloses <= nextOpens) {
    return NextResponse.json(
      { error: "Closing date must be after opening date." },
      { status: 400 }
    );
  }

  let nextSettings = scoped.row.settingsJson;
  if (parsed.data.durationOverrideSeconds !== undefined) {
    nextSettings = JSON.stringify(
      parsed.data.durationOverrideSeconds
        ? { durationOverrideSeconds: parsed.data.durationOverrideSeconds }
        : {}
    );
  }

  await db
    .update(testAssignments)
    .set({
      opensAt: nextOpens,
      closesAt: nextCloses,
      maxAttempts: parsed.data.maxAttempts ?? scoped.row.maxAttempts,
      settingsJson: nextSettings,
    })
    .where(eq(testAssignments.id, id));

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "assignment.update",
    targetType: "test_assignment",
    targetId: id,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let user;
  try {
    user = await requireRole(["teacher", "admin"]);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const scoped = await loadScopedAssignment(
    { id: user.id, role: user.role as "teacher" | "admin" },
    id
  );
  if ("error" in scoped) {
    return NextResponse.json({ error: scoped.error }, { status: scoped.status });
  }

  const existingAttempt = await db
    .select({ id: examAttempts.id })
    .from(examAttempts)
    .where(eq(examAttempts.assignmentId, id))
    .get();
  if (existingAttempt) {
    return NextResponse.json(
      { error: "Cannot delete assignment that already has student attempts." },
      { status: 409 }
    );
  }

  await db.delete(testAssignments).where(eq(testAssignments.id, id));
  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "assignment.delete",
    targetType: "test_assignment",
    targetId: id,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return NextResponse.json({ ok: true });
}
