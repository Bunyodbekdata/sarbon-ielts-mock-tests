import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/server/db";
import { groupStudents, testAssignments, tests } from "@/server/db/schema";
import { createNotification } from "@/server/notifications";
import { parseAssignmentSettings } from "@/server/exam/engine";

function authorizeCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  if (!auth) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(auth, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  const in24h = now + 24 * 3600_000;

  const upcoming = await db
    .select({
      assignmentId: testAssignments.id,
      groupId: testAssignments.groupId,
      studentId: testAssignments.studentId,
      settingsJson: testAssignments.settingsJson,
      testTitle: tests.title,
    })
    .from(testAssignments)
    .innerJoin(tests, eq(testAssignments.testId, tests.id))
    .where(
      and(
        eq(tests.status, "published"),
        gte(testAssignments.closesAt, now),
        lte(testAssignments.closesAt, in24h)
      )
    );

  let sent = 0;
  for (const row of upcoming) {
    if (parseAssignmentSettings(row.settingsJson).practiceMode) continue;
    const targetStudents: string[] = [];
    if (row.studentId) {
      targetStudents.push(row.studentId);
    } else if (row.groupId) {
      const members = await db
        .select({ studentId: groupStudents.studentId })
        .from(groupStudents)
        .where(eq(groupStudents.groupId, row.groupId));
      targetStudents.push(...members.map((m) => m.studentId));
    }
    const uniqueTargets = Array.from(new Set(targetStudents));
    if (uniqueTargets.length === 0) continue;

    for (const sid of uniqueTargets) {
      await createNotification({
        userId: sid,
        type: "deadline_approaching",
        titleKey: "notifications.deadline_approaching",
        params: { testTitle: row.testTitle },
        link: `/student/tests/${row.assignmentId}`,
        dedupeKey: `deadline_${row.assignmentId}_${sid}`,
        now,
      });
      sent++;
    }
  }

  return NextResponse.json({ ok: true, checked: upcoming.length, notifications: sent });
}
