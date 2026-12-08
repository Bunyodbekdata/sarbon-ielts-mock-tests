import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { AuthError, canAccessAttempt, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import { examAttempts, teacherFeedback, tests } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { createNotification } from "@/server/notifications";
import { logActivity } from "@/server/audit";

const createFeedbackSchema = z.object({
  attemptId: z.string().min(1),
  body: z.string().trim().min(1).max(4000),
  published: z.boolean().default(true),
});

export async function POST(request: Request) {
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = createFeedbackSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid feedback data" }, { status: 400 });
  }

  const { attemptId, body, published } = parsed.data;
  if (!(await canAccessAttempt(user, attemptId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const attempt = await db
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, attemptId))
    .get();
  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  const test = await db
    .select({ id: tests.id, title: tests.title, module: tests.module })
    .from(tests)
    .where(eq(tests.id, attempt.testId))
    .get();
  if (!test) {
    return NextResponse.json({ error: "Test not found" }, { status: 404 });
  }

  const now = Date.now();
  const id = crypto.randomUUID();
  await db.insert(teacherFeedback).values({
    id,
    attemptId: attempt.id,
    studentId: attempt.studentId,
    teacherId: user.id,
    module: test.module,
    body,
    published,
    createdAt: now,
    updatedAt: now,
  });

  if (published) {
    await createNotification({
      userId: attempt.studentId,
      type: "feedback_available",
      titleKey: "notifications.feedback_available",
      params: { testTitle: test.title },
      link: `/student/results/${attempt.parentAttemptId ?? attempt.id}`,
      dedupeKey: `feedback_${id}`,
      now,
    });
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "feedback.create",
    targetType: "teacher_feedback",
    targetId: id,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { attemptId, published },
    now,
  });

  return NextResponse.json({ ok: true, id });
}
