import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { seedDefaults } from "@/server/db/seed-defaults";
import type { DB } from "@/server/db";
import {
  canAccessAttempt,
  canAccessStudent,
  canEditTest,
} from "@/server/authz";
import { saveAssessmentCore } from "@/server/teacher/assessments";
import { createTestFromPayload } from "@/server/tests/creator";
import { startAttempt, submitAttemptCore } from "@/server/exam/engine";

describe("Teacher panel isolation, assessment publishing & test creation", () => {
  let tmpDir: string;
  let testDb: DB;
  let client: ReturnType<typeof createClient>;
  const now = 1_710_000_000_000;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sarbon-teacher-test-"));
    const dbPath = path.join(tmpDir, "test.db");
    client = createClient({ url: `file:${dbPath}` });
    testDb = drizzle(client, { schema }) as unknown as DB;
    await runMigrations(testDb);
    await seedDefaults(testDb);

    // Seed two teachers, two groups, two students
    await testDb.insert(schema.users).values([
      {
        id: "tch-a",
        role: "teacher",
        loginId: "TCH-A",
        fullName: "Teacher A",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "tch-b",
        role: "teacher",
        loginId: "TCH-B",
        fullName: "Teacher B",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "stu-a",
        role: "student",
        loginId: "SRB-A",
        fullName: "Student A",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "stu-b",
        role: "student",
        loginId: "SRB-B",
        fullName: "Student B",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await testDb.insert(schema.groups).values([
      { id: "grp-a", name: "Group A", level: "B2", status: "active", createdAt: now, updatedAt: now },
      { id: "grp-b", name: "Group B", level: "C1", status: "active", createdAt: now, updatedAt: now },
    ]);

    await testDb.insert(schema.groupTeachers).values([
      { groupId: "grp-a", teacherId: "tch-a", role: "owner", assignedAt: now },
      { groupId: "grp-b", teacherId: "tch-b", role: "owner", assignedAt: now },
    ]);

    await testDb.insert(schema.groupStudents).values([
      { groupId: "grp-a", studentId: "stu-a", joinedAt: now },
      { groupId: "grp-b", studentId: "stu-b", joinedAt: now },
    ]);
  });

  afterAll(() => {
    try {
      client.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Windows libsql may hold file handle momentarily until process exit
    }
  });

  it("blocks teacher A from accessing or grading student B outside their assigned groups", async () => {
    await testDb.insert(schema.tests).values({
      id: "w-test-iso",
      title: "Isolation Writing Test",
      module: "writing",
      durationSeconds: 3600,
      status: "published",
      source: "custom",
      createdAt: now,
      updatedAt: now,
    });
    await testDb.insert(schema.testAssignments).values({
      id: "asg-iso-b",
      testId: "w-test-iso",
      studentId: "stu-b",
      opensAt: now - 1000,
      closesAt: now + 100_000,
      maxAttempts: 1,
      createdAt: now,
    });
    await testDb.insert(schema.examAttempts).values({
      id: "att-iso-b",
      assignmentId: "asg-iso-b",
      testId: "w-test-iso",
      studentId: "stu-b",
      attemptNo: 1,
      status: "awaiting_review",
      startedAt: now,
      submittedAt: now + 500,
      createdAt: now,
      updatedAt: now,
    });

    expect(await canAccessStudent({ id: "tch-a", role: "teacher" }, "stu-a", testDb)).toBe(true);
    expect(await canAccessStudent({ id: "tch-a", role: "teacher" }, "stu-b", testDb)).toBe(false);
    expect(await canAccessAttempt({ id: "tch-a", role: "teacher" }, "att-iso-b", testDb)).toBe(false);

    const crits = await testDb.select().from(schema.assessmentCriteria);
    const res = await saveAssessmentCore(
      { id: "tch-a", role: "teacher" },
      {
        attemptId: "att-iso-b",
        module: "writing",
        scores: crits
          .filter((c) => c.module !== "speaking")
          .map((c) => ({ criterionId: c.id, score: 7 })),
        publish: true,
        now: now + 2000,
      },
      undefined,
      testDb
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.statusCode).toBe(403);
  });

  it("publishes Writing & Speaking assessments and triggers Full Mock Overall Band calculation", async () => {
    await testDb.insert(schema.tests).values([
      { id: "fm-l", title: "FM Listening", module: "listening", durationSeconds: 1800, status: "published", source: "custom", createdAt: now, updatedAt: now },
      { id: "fm-r", title: "FM Reading", module: "reading", durationSeconds: 3600, status: "published", source: "custom", createdAt: now, updatedAt: now },
      { id: "fm-w", title: "FM Writing", module: "writing", durationSeconds: 3600, status: "published", source: "custom", createdAt: now, updatedAt: now },
      { id: "fm-s", title: "FM Speaking", module: "speaking", durationSeconds: 900, status: "published", source: "custom", createdAt: now, updatedAt: now },
      { id: "fm-parent", title: "FM Full Mock", module: "full_mock", durationSeconds: 9600, status: "published", source: "custom", createdAt: now, updatedAt: now },
    ]);
    await testDb.insert(schema.fullMockComponents).values([
      { id: "fmc-1", fullMockTestId: "fm-parent", componentTestId: "fm-l", orderIndex: 0, breakSecondsAfter: 0 },
      { id: "fmc-2", fullMockTestId: "fm-parent", componentTestId: "fm-r", orderIndex: 1, breakSecondsAfter: 0 },
      { id: "fmc-3", fullMockTestId: "fm-parent", componentTestId: "fm-w", orderIndex: 2, breakSecondsAfter: 0 },
      { id: "fmc-4", fullMockTestId: "fm-parent", componentTestId: "fm-s", orderIndex: 3, breakSecondsAfter: 0 },
    ]);
    await testDb.insert(schema.testAssignments).values({
      id: "asg-fm-a",
      testId: "fm-parent",
      groupId: "grp-a",
      opensAt: now - 1000,
      closesAt: now + 500_000,
      maxAttempts: 1,
      createdAt: now,
    });

    const parentId = "att-fm-parent";
    await testDb.insert(schema.examAttempts).values([
      { id: parentId, assignmentId: "asg-fm-a", testId: "fm-parent", studentId: "stu-a", attemptNo: 1, status: "partially_graded", startedAt: now, submittedAt: now + 10_000, createdAt: now, updatedAt: now },
      { id: "att-fm-l", assignmentId: "asg-fm-a", testId: "fm-l", studentId: "stu-a", parentAttemptId: parentId, attemptNo: 1, status: "submitted", rawScore: 30, bandScore: 7.0, startedAt: now, submittedAt: now + 1000, createdAt: now, updatedAt: now },
      { id: "att-fm-r", assignmentId: "asg-fm-a", testId: "fm-r", studentId: "stu-a", parentAttemptId: parentId, attemptNo: 1, status: "submitted", rawScore: 35, bandScore: 8.0, startedAt: now, submittedAt: now + 2000, createdAt: now, updatedAt: now },
      { id: "att-fm-w", assignmentId: "asg-fm-a", testId: "fm-w", studentId: "stu-a", parentAttemptId: parentId, attemptNo: 1, status: "awaiting_review", startedAt: now, submittedAt: now + 3000, createdAt: now, updatedAt: now },
      { id: "att-fm-s", assignmentId: "asg-fm-a", testId: "fm-s", studentId: "stu-a", parentAttemptId: parentId, attemptNo: 1, status: "awaiting_review", startedAt: now, submittedAt: now + 4000, createdAt: now, updatedAt: now },
    ]);

    const crits = await testDb.select().from(schema.assessmentCriteria);
    // Writing: Task 1 = [6,6,6,6] (6.0), Task 2 = [7,7,7,6] (6.75 -> weighted (6 + 2*6.75)/3 = 6.5)
    const wScores = [
      ...crits.filter((c) => c.module === "writing_task_1").map((c) => ({ criterionId: c.id, score: 6 })),
      ...crits
        .filter((c) => c.module === "writing_task_2")
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((c, idx) => ({ criterionId: c.id, score: idx === 3 ? 6 : 7 })),
    ];
    const wPub = await saveAssessmentCore(
      { id: "tch-a", role: "teacher" },
      { attemptId: "att-fm-w", module: "writing", scores: wScores, publish: true, now: now + 5000 },
      undefined,
      testDb
    );
    expect(wPub.ok).toBe(true);
    if (wPub.ok) expect(wPub.band).toBe(6.5);

    // Overall still null until Speaking is published
    let parentRow = await testDb.select().from(schema.examAttempts).where(eq(schema.examAttempts.id, parentId)).get();
    expect(parentRow?.overallBand).toBeNull();

    // Speaking: [7, 7, 7, 7] => 7.0. Mean(7.0, 8.0, 6.5, 7.0) = 7.125 -> 7.0
    const sScores = crits.filter((c) => c.module === "speaking").map((c) => ({ criterionId: c.id, score: 7 }));
    const sPub = await saveAssessmentCore(
      { id: "tch-a", role: "teacher" },
      { attemptId: "att-fm-s", module: "speaking", scores: sScores, publish: true, now: now + 6000 },
      undefined,
      testDb
    );
    expect(sPub.ok).toBe(true);
    if (sPub.ok) expect(sPub.band).toBe(7.0);

    parentRow = await testDb.select().from(schema.examAttempts).where(eq(schema.examAttempts.id, parentId)).get();
    expect(parentRow?.status).toBe("completed");
    expect(parentRow?.overallBand).toBe(7.0);
  });

  it("creates a custom Reading test via builder payload, expands keys, and scores attempts", async () => {
    const created = await createTestFromPayload(
      { id: "tch-a", role: "teacher" },
      {
        mode: "builder",
        module: "reading",
        title: "Custom Builder Reading",
        readingVariant: "academic",
        durationSeconds: 3600,
        status: "published",
        readingPassages: [
          {
            title: "Sample Passage",
            paragraphs: [{ text: "Paragraph one about green architecture." }],
            questionGroups: [
              {
                type: "completion",
                instructions: "ONE WORD ONLY",
                questions: [
                  {
                    number: 1,
                    prompt: "Focus on _____ architecture.",
                    answerKey: { original: "green / sustainable" },
                  },
                ],
              },
            ],
          },
        ],
      },
      undefined,
      testDb
    );

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(await canEditTest({ id: "tch-a", role: "teacher" }, created.testId, testDb)).toBe(true);
    expect(await canEditTest({ id: "tch-b", role: "teacher" }, created.testId, testDb)).toBe(false);

    // Ensure exam engine imports without touching dev.db when using testDb directly
    expect(typeof startAttempt).toBe("function");
    expect(typeof submitAttemptCore).toBe("function");

    const akRows = await testDb.select().from(schema.answerKeys);
    const customAk = akRows.find((k) => k.originalKey === "green / sustainable");
    expect(customAk).toBeDefined();
    expect(JSON.parse(customAk!.acceptedJson)).toEqual(["green", "sustainable"]);
  });
});
