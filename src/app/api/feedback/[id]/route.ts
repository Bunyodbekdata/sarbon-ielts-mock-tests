import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { AuthError, canAccessStudent, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import { examAttempts, teacherFeedback, tests } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { createNotification } from "@/server/notifications";
import { logActivity } from "@/server/audit";

const patchFeedbackSchema = z.object({
  body: z.string().trim().min(1).max(4000).optional(),
  published: z.boolean().optional(),
});

async function loadScopedFeedback(
  actor: { id: string; role: "teacher" | "admin" },
  id: string
) {
  const row = await db
    .select()
    .from(teacherFeedback)
    .where(eq(teacherFeedback.id, id))
    .get();
  if (!row) return { error: "Not found", status: 404 as const };
  if (actor.role !== "admin") {
    const canStudent = await canAccessStudent(actor, row.studentId);
    if (!canStudent || row.teacherId !== actor.id) {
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
  const scoped = await loadScopedFeedback(
    { id: user.id, role: user.role as "teacher" | "admin" },
    id
  );
  if ("error" in scoped) {
    return NextResponse.json({ error: scoped.error }, { status: scoped.status });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = patchFeedbackSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const now = Date.now();
  const nextPublished = parsed.data.published ?? scoped.row.published;
  await db
    .update(teacherFeedback)
    .set({
      body: parsed.data.body ?? scoped.row.body,
      published: nextPublished,
      updatedAt: now,
    })
    .where(eq(teacherFeedback.id, id));

  if (!scoped.row.published && nextPublished) {
    const att = await db
      .select({
        id: examAttempts.id,
        testId: examAttempts.testId,
        parentAttemptId: examAttempts.parentAttemptId,
      })
      .from(examAttempts)
      .where(eq(examAttempts.id, scoped.row.attemptId))
      .get();
    const test = att
      ? await db
          .select({ title: tests.title })
          .from(tests)
          .where(eq(tests.id, att.testId))
          .get()
      : null;
    await createNotification({
      userId: scoped.row.studentId,
      type: "feedback_available",
      titleKey: "notifications.feedback_available",
      params: { testTitle: test?.title ?? scoped.row.module },
      link: `/student/results/${att?.parentAttemptId ?? scoped.row.attemptId}`,
      dedupeKey: `feedback_${id}`,
      now,
    });
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "feedback.update",
    targetType: "teacher_feedback",
    targetId: id,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { published: nextPublished },
    now,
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
  const scoped = await loadScopedFeedback(
    { id: user.id, role: user.role as "teacher" | "admin" },
    id
  );
  if ("error" in scoped) {
    return NextResponse.json({ error: scoped.error }, { status: scoped.status });
  }

  await db.delete(teacherFeedback).where(eq(teacherFeedback.id, id));
  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "feedback.delete",
    targetType: "teacher_feedback",
    targetId: id,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return NextResponse.json({ ok: true });
}
