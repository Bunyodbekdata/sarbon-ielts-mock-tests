import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { AuthError, canEditTest, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import { examAttempts, tests } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { getTestDetailForStaff } from "@/server/teacher/queries";
import { logActivity } from "@/server/audit";

const patchTestSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  durationSeconds: z.number().int().min(60).max(14400).optional(),
  readingVariant: z.enum(["academic", "general_training"]).nullable().optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ testId: string }> }
) {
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

  const { testId } = await context.params;
  const detail = await getTestDetailForStaff(user, testId);
  if (!detail) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, ...detail });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ testId: string }> }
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

  const { testId } = await context.params;
  if (!(await canEditTest(user, testId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const existing = await db
    .select()
    .from(tests)
    .where(eq(tests.id, testId))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = patchTestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid test update payload" }, { status: 400 });
  }

  const now = Date.now();
  const nextStatus = parsed.data.status ?? existing.status;
  await db
    .update(tests)
    .set({
      title: parsed.data.title ?? existing.title,
      description:
        parsed.data.description !== undefined
          ? parsed.data.description
          : existing.description,
      durationSeconds: parsed.data.durationSeconds ?? existing.durationSeconds,
      readingVariant:
        parsed.data.readingVariant !== undefined
          ? parsed.data.readingVariant
          : existing.readingVariant,
      status: nextStatus,
      publishedAt:
        nextStatus === "published" && !existing.publishedAt
          ? now
          : existing.publishedAt,
      updatedAt: now,
    })
    .where(eq(tests.id, testId));

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "test.update",
    targetType: "test",
    targetId: testId,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: parsed.data,
    now,
  });

  return NextResponse.json({ ok: true, status: nextStatus });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ testId: string }> }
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

  const { testId } = await context.params;
  if (!(await canEditTest(user, testId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const existing = await db
    .select()
    .from(tests)
    .where(eq(tests.id, testId))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (user.role === "teacher" && existing.status !== "draft") {
    return NextResponse.json(
      { error: "Teachers can only delete their own draft tests." },
      { status: 403 }
    );
  }

  const existingAttempt = await db
    .select({ id: examAttempts.id })
    .from(examAttempts)
    .where(eq(examAttempts.testId, testId))
    .get();
  if (existingAttempt) {
    return NextResponse.json(
      { error: "Cannot delete test with existing examination attempts. Archive it instead." },
      { status: 409 }
    );
  }

  await db.delete(tests).where(eq(tests.id, testId));
  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "test.delete",
    targetType: "test",
    targetId: testId,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return NextResponse.json({ ok: true });
}
