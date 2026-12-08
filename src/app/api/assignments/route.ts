import crypto from "node:crypto";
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
import { groupStudents, groups, testAssignments, tests } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { getTeacherAssignmentsData } from "@/server/teacher/queries";
import { createNotification } from "@/server/notifications";
import { logActivity } from "@/server/audit";

const createAssignmentSchema = z
  .object({
    testId: z.string().min(1),
    groupId: z.string().min(1).nullable().optional(),
    studentId: z.string().min(1).nullable().optional(),
    opensAt: z.number().int().positive(),
    closesAt: z.number().int().positive(),
    maxAttempts: z.number().int().min(1).max(20).default(1),
    durationOverrideSeconds: z.number().int().min(60).max(14400).nullable().optional(),
  })
  .refine(
    (d) => (Boolean(d.groupId) ? 1 : 0) + (Boolean(d.studentId) ? 1 : 0) === 1,
    { message: "Specify either groupId or studentId (not both)." }
  )
  .refine((d) => d.closesAt > d.opensAt, {
    message: "Closing date must be after opening date.",
  });

export async function GET() {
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

  const data = await getTeacherAssignmentsData(user);
  return NextResponse.json({ ok: true, ...data });
}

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = createAssignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid assignment payload" },
      { status: 400 }
    );
  }

  const { testId, groupId, studentId, opensAt, closesAt, maxAttempts, durationOverrideSeconds } =
    parsed.data;

  const test = await db.select().from(tests).where(eq(tests.id, testId)).get();
  if (!test || test.status !== "published") {
    return NextResponse.json(
      { error: "Only published tests can be assigned." },
      { status: 400 }
    );
  }

  if (groupId && !(await canAccessGroup(user, groupId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (studentId && !(await canAccessStudent(user, studentId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const now = Date.now();
  const id = crypto.randomUUID();
  await db.insert(testAssignments).values({
    id,
    testId,
    groupId: groupId ?? null,
    studentId: studentId ?? null,
    opensAt,
    closesAt,
    maxAttempts,
    settingsJson: JSON.stringify(
      durationOverrideSeconds ? { durationOverrideSeconds } : {}
    ),
    assignedBy: user.id,
    createdAt: now,
  });

  if (groupId) {
    const grp = await db
      .select({ name: groups.name })
      .from(groups)
      .where(eq(groups.id, groupId))
      .get();
    const members = await db
      .select({ studentId: groupStudents.studentId })
      .from(groupStudents)
      .where(eq(groupStudents.groupId, groupId));
    for (const m of members) {
      await createNotification({
        userId: m.studentId,
        type: "test_assigned",
        titleKey: "notifications.test_assigned",
        params: { testTitle: test.title, groupName: grp?.name ?? "" },
        link: `/student/tests/${id}`,
        dedupeKey: `asg_${id}_${m.studentId}`,
        now,
      });
    }
  } else if (studentId) {
    await createNotification({
      userId: studentId,
      type: "test_assigned",
      titleKey: "notifications.test_assigned",
      params: { testTitle: test.title },
      link: `/student/tests/${id}`,
      dedupeKey: `asg_${id}_${studentId}`,
      now,
    });
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "assignment.create",
    targetType: "test_assignment",
    targetId: id,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { testId, groupId: groupId ?? null, studentId: studentId ?? null },
    now,
  });

  return NextResponse.json({ ok: true, id });
}
