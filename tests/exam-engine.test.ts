import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { seedDefaults } from "@/server/db/seed-defaults";
import { expandAnswerKey } from "@/lib/scoring/normalize";
import {
  finalizeIfExpired,
  recomputeFullMockParent,
  saveAnswersBatch,
  serializeExamState,
  startAttempt,
  submitAttemptCore,
} from "@/server/exam/engine";
import type { DB } from "@/server/db";

describe("Examination engine lifecycle, security & scoring", () => {
  let tmpDir: string;
  let testDb: DB;
  let client: ReturnType<typeof createClient>;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sarbon-engine-test-"));
    const dbPath = path.join(tmpDir, "test.db");
    client = createClient({ url: `file:${dbPath}` });
    testDb = drizzle(client, { schema }) as unknown as DB;
    await runMigrations(testDb);
    await seedDefaults(testDb);

    const now = 1_700_000_000_000;
    await testDb.insert(schema.users).values({
      id: "stu-eng-1",
      role: "student",
      loginId: "SRB-ENG-1",
      fullName: "Engine Student",
      status: "active",
      locale: "en",
      createdAt: now,
      updatedAt: now,
    });

    // Build a 40-question Listening test
    await testDb.insert(schema.tests).values({
      id: "test-l-eng",
      title: "Engine Listening Test",
      module: "listening",
      durationSeconds: 1800,
      status: "published",
      source: "custom",
      createdAt: now,
      updatedAt: now,
    });
    await testDb.insert(schema.testSections).values({
      id: "sec-l-1",
      testId: "test-l-eng",
      orderIndex: 0,
      kind: "listening_part",
      title: "Part 1",
    });
    await testDb.insert(schema.questionGroups).values({
      id: "grp-l-1",
      sectionId: "sec-l-1",
      orderIndex: 0,
      type: "completion",
      instructions: "Complete notes",
    });

    for (let i = 1; i <= 40; i++) {
      const qId = `q-l-${i}`;
      await testDb.insert(schema.questions).values({
        id: qId,
        testId: "test-l-eng",
        sectionId: "sec-l-1",
        groupId: "grp-l-1",
        number: i,
        type: "completion",
        prompt: `Question ${i}`,
      });
      await testDb.insert(schema.answerKeys).values({
        id: `ak-l-${i}`,
        questionId: qId,
        originalKey: i === 1 ? "(the) stream/river" : `ans${i}`,
        acceptedJson: JSON.stringify(
          expandAnswerKey(i === 1 ? "(the) stream/river" : `ans${i}`)
        ),
        matchMode: "text",
      });
    }

    await testDb.insert(schema.testAssignments).values({
      id: "asg-l-eng",
      testId: "test-l-eng",
      studentId: "stu-eng-1",
      opensAt: now - 10_000,
      closesAt: now + 10_000_000,
      maxAttempts: 2,
      createdAt: now,
    });
  });

  afterAll(async () => {
    client.close();
    await new Promise((r) => setTimeout(r, 50));
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {}
  });

  it("strips answer keys in serializeExamState and respects monotonic clientSeq", async () => {
    const t0 = 1_700_000_050_000;
    const started = await startAttempt(
      { assignmentId: "asg-l-eng", studentId: "stu-eng-1", clientSessionId: "tab-1", now: t0 },
      testDb
    );
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    // Idempotent start returns same attempt
    const resumed = await startAttempt(
      { assignmentId: "asg-l-eng", studentId: "stu-eng-1", clientSessionId: "tab-1", now: t0 + 5000 },
      testDb
    );
    expect(resumed.ok && resumed.attemptId === started.attemptId && resumed.resumed).toBe(true);

    // Save newer clientSeq=2, then out-of-order clientSeq=1 must not overwrite
    await saveAnswersBatch(
      started.attemptId,
      "stu-eng-1",
      {
        answers: [{ questionId: "q-l-1", answer: "the river", clientSeq: 2 }],
        now: t0 + 10_000,
      },
      testDb
    );
    await saveAnswersBatch(
      started.attemptId,
      "stu-eng-1",
      {
        answers: [{ questionId: "q-l-1", answer: "wrong-stale", clientSeq: 1 }],
        now: t0 + 11_000,
      },
      testDb
    );

    const state = await serializeExamState(
      started.attemptId,
      "stu-eng-1",
      t0 + 12_000,
      testDb
    );
    expect(state).not.toBeNull();
    const rawJson = JSON.stringify(state);
    expect(rawJson).not.toContain("ans40");
    expect(rawJson).not.toContain("answerKeys");
    if (state && state.mode !== "full_mock") {
      const a1 = state.answers.find((a) => a.questionId === "q-l-1");
      expect(a1?.answer).toBe("the river");
    }

    // Answer 31 questions total (q1='the river' + q2..q31='ans2'..'ans31') -> raw 31 -> Band 7.0
    const batch = [];
    for (let i = 2; i <= 31; i++) {
      batch.push({ questionId: `q-l-${i}`, answer: `ans${i}`, clientSeq: 5 });
    }
    await saveAnswersBatch(
      started.attemptId,
      "stu-eng-1",
      { answers: batch, now: t0 + 20_000 },
      testDb
    );

    // Expiry auto-submits idempotently
    const expiredAttempt = await finalizeIfExpired(
      started.attemptId,
      t0 + 1800 * 1000 + 1000,
      testDb
    );
    expect(expiredAttempt?.status).toBe("auto_submitted");
    expect(expiredAttempt?.rawScore).toBe(31);
    expect(expiredAttempt?.bandScore).toBe(7.0);

    // Duplicate manual submit does not alter scores
    const dupSubmit = await submitAttemptCore(
      started.attemptId,
      { studentId: "stu-eng-1", now: t0 + 1850_000 },
      testDb
    );
    expect(dupSubmit.ok && dupSubmit.alreadySubmitted).toBe(true);
    if (dupSubmit.ok) {
      expect(dupSubmit.attempt.rawScore).toBe(31);
    }
  });

  it("keeps Full Mock overallBand null until Writing and Speaking are published", async () => {
    const now = 1_700_005_000_000;
    await testDb.insert(schema.tests).values([
      {
        id: "fm-r",
        title: "FM Reading",
        module: "reading",
        readingVariant: "academic",
        durationSeconds: 3600,
        status: "published",
        source: "custom",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "fm-w",
        title: "FM Writing",
        module: "writing",
        durationSeconds: 3600,
        status: "published",
        source: "custom",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "fm-s",
        title: "FM Speaking",
        module: "speaking",
        durationSeconds: 900,
        status: "published",
        source: "custom",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "fm-parent",
        title: "Full Mock 1",
        module: "full_mock",
        durationSeconds: 9600,
        status: "published",
        source: "custom",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await testDb.insert(schema.fullMockComponents).values([
      { id: "fmc-1", fullMockTestId: "fm-parent", componentTestId: "test-l-eng", orderIndex: 0, breakSecondsAfter: 0 },
      { id: "fmc-2", fullMockTestId: "fm-parent", componentTestId: "fm-r", orderIndex: 1, breakSecondsAfter: 0 },
      { id: "fmc-3", fullMockTestId: "fm-parent", componentTestId: "fm-w", orderIndex: 2, breakSecondsAfter: 0 },
      { id: "fmc-4", fullMockTestId: "fm-parent", componentTestId: "fm-s", orderIndex: 3, breakSecondsAfter: 0 },
    ]);

    await testDb.insert(schema.testAssignments).values({
      id: "asg-fm",
      testId: "fm-parent",
      studentId: "stu-eng-1",
      opensAt: now - 1000,
      closesAt: now + 10_000_000,
      maxAttempts: 1,
      createdAt: now,
    });

    await testDb.insert(schema.examAttempts).values([
      {
        id: "att-fm-parent",
        assignmentId: "asg-fm",
        testId: "fm-parent",
        studentId: "stu-eng-1",
        attemptNo: 1,
        status: "in_progress",
        startedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "att-fm-l",
        assignmentId: "asg-fm",
        testId: "test-l-eng",
        studentId: "stu-eng-1",
        parentAttemptId: "att-fm-parent",
        attemptNo: 1,
        status: "submitted",
        startedAt: now,
        submittedAt: now + 100,
        rawScore: 30,
        bandScore: 7.0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "att-fm-r",
        assignmentId: "asg-fm",
        testId: "fm-r",
        studentId: "stu-eng-1",
        parentAttemptId: "att-fm-parent",
        attemptNo: 1,
        status: "submitted",
        startedAt: now,
        submittedAt: now + 200,
        rawScore: 30,
        bandScore: 7.0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "att-fm-w",
        assignmentId: "asg-fm",
        testId: "fm-w",
        studentId: "stu-eng-1",
        parentAttemptId: "att-fm-parent",
        attemptNo: 1,
        status: "awaiting_review",
        startedAt: now,
        submittedAt: now + 300,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "att-fm-s",
        assignmentId: "asg-fm",
        testId: "fm-s",
        studentId: "stu-eng-1",
        parentAttemptId: "att-fm-parent",
        attemptNo: 1,
        status: "awaiting_review",
        startedAt: now,
        submittedAt: now + 400,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await recomputeFullMockParent("att-fm-parent", now + 500, testDb);
    const partial = await testDb
      .select()
      .from(schema.examAttempts)
      .where(
        (await import("drizzle-orm")).eq(schema.examAttempts.id, "att-fm-parent")
      )
      .get();
    expect(partial?.status).toBe("partially_graded");
    expect(partial?.overallBand).toBeNull();

    // Now publish Writing (6.5) and Speaking (6.5) -> (7+7+6.5+6.5)/4 = 6.75 -> 7.0
    await testDb.insert(schema.assessmentResults).values([
      {
        id: "ar-w",
        attemptId: "att-fm-w",
        module: "writing",
        status: "published",
        band: 6.5,
        publishedAt: now + 600,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "ar-s",
        attemptId: "att-fm-s",
        module: "speaking",
        status: "published",
        band: 6.5,
        publishedAt: now + 600,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await recomputeFullMockParent("att-fm-parent", now + 700, testDb);
    const done = await testDb
      .select()
      .from(schema.examAttempts)
      .where(
        (await import("drizzle-orm")).eq(schema.examAttempts.id, "att-fm-parent")
      )
      .get();
    expect(done?.status).toBe("completed");
    expect(done?.overallBand).toBe(7.0);
  });

  it("keeps 3-module Full Mock parent in_progress after Component 1 and computes overallBand + notification after L+R+W", async () => {
    const { eq, and } = await import("drizzle-orm");
    const { saveAssessmentCore } = await import("@/server/teacher/assessments");
    const { startNextMockComponent } = await import("@/server/exam/engine");
    const now = 1_700_010_000_000;

    // Create teacher & group for notifications + grading
    await testDb.insert(schema.users).values({
      id: "tch-3m",
      role: "teacher",
      loginId: "TCH-3M",
      fullName: "Teacher 3M",
      status: "active",
      locale: "en",
      createdAt: now,
      updatedAt: now,
    });
    await testDb.insert(schema.groups).values({
      id: "grp-3m",
      name: "Group 3M",
      level: "B2",
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    await testDb.insert(schema.groupTeachers).values({
      groupId: "grp-3m",
      teacherId: "tch-3m",
      role: "owner",
      assignedAt: now,
    });
    await testDb.insert(schema.groupStudents).values({
      groupId: "grp-3m",
      studentId: "stu-eng-1",
      joinedAt: now,
    });

    // 3-module Full Mock (L + R + W, Speaking omitted)
    await testDb.insert(schema.tests).values({
      id: "fm3-parent",
      title: "3-Module Full Mock",
      module: "full_mock",
      durationSeconds: 9000,
      status: "published",
      source: "custom",
      createdAt: now,
      updatedAt: now,
    });
    await testDb.insert(schema.fullMockComponents).values([
      { id: "fm3-c1", fullMockTestId: "fm3-parent", componentTestId: "test-l-eng", orderIndex: 0, breakSecondsAfter: 0 },
      { id: "fm3-c2", fullMockTestId: "fm3-parent", componentTestId: "fm-r", orderIndex: 1, breakSecondsAfter: 0 },
      { id: "fm3-c3", fullMockTestId: "fm3-parent", componentTestId: "fm-w", orderIndex: 2, breakSecondsAfter: 0 },
    ]);
    await testDb.insert(schema.testAssignments).values({
      id: "asg-fm3",
      testId: "fm3-parent",
      studentId: "stu-eng-1",
      opensAt: now - 1000,
      closesAt: now + 10_000_000,
      maxAttempts: 1,
      createdAt: now,
    });

    // Start 3-module Full Mock -> spawns Listening (component 0)
    const started = await startAttempt(
      { assignmentId: "asg-fm3", studentId: "stu-eng-1", now },
      testDb
    );
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    const childrenAfterStart = await testDb
      .select()
      .from(schema.examAttempts)
      .where(eq(schema.examAttempts.parentAttemptId, started.attemptId));
    expect(childrenAfterStart).toHaveLength(1);
    const lChildId = childrenAfterStart[0].id;

    // Submit Component 1 (Listening)
    await submitAttemptCore(lChildId, { studentId: "stu-eng-1", now: now + 1000 }, testDb);

    // Parent MUST stay in_progress (resumable!) after only 1 of 3 components finished
    const parentAfterC1 = await testDb
      .select()
      .from(schema.examAttempts)
      .where(eq(schema.examAttempts.id, started.attemptId))
      .get();
    expect(parentAfterC1?.status).toBe("in_progress");
    expect(parentAfterC1?.overallBand).toBeNull();

    // Calling startAttempt again must resume the existing Full Mock (not fail maxAttempts)
    const resumed = await startAttempt(
      { assignmentId: "asg-fm3", studentId: "stu-eng-1", now: now + 2000 },
      testDb
    );
    expect(resumed.ok && resumed.resumed && resumed.attemptId === started.attemptId).toBe(true);

    // Start & submit Reading (Component 2) even after a 30-min pause (no silent time docking!)
    const startR = await startNextMockComponent(started.attemptId, "stu-eng-1", now + 30 * 60_000, testDb);
    expect(startR.ok).toBe(true);
    if (!startR.ok) return;
    const rChildBeforeSubmit = await testDb
      .select()
      .from(schema.examAttempts)
      .where(eq(schema.examAttempts.id, startR.childAttemptId))
      .get();
    expect(rChildBeforeSubmit?.status).toBe("in_progress");
    await submitAttemptCore(startR.childAttemptId, { studentId: "stu-eng-1", now: now + 31 * 60_000 }, testDb);

    // Manually set L=7.0, R=7.0 for deterministic band math check
    await testDb.update(schema.examAttempts).set({ bandScore: 7.0 }).where(eq(schema.examAttempts.id, lChildId));
    await testDb.update(schema.examAttempts).set({ bandScore: 7.0 }).where(eq(schema.examAttempts.id, startR.childAttemptId));

    // Start & submit Writing (Component 3)
    const startW = await startNextMockComponent(started.attemptId, "stu-eng-1", now + 32 * 60_000, testDb);
    expect(startW.ok).toBe(true);
    if (!startW.ok) return;
    await submitAttemptCore(
      startW.childAttemptId,
      { studentId: "stu-eng-1", now: now + 33 * 60_000, skipPdfGeneration: true },
      testDb
    );

    // Verify teacher notification link uses /teacher/submissions/<id> (NOT /teacher/assess/...)
    const teacherNotifs = await testDb
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, "tch-3m"));
    const wNotif = teacherNotifs.find((n) => n.type === "writing_submitted");
    expect(wNotif?.link).toBe(`/teacher/submissions/${startW.childAttemptId}`);

    // Now all 3 components finished -> parent is partially_graded waiting for Writing grade
    const parentAfterC3 = await testDb
      .select()
      .from(schema.examAttempts)
      .where(eq(schema.examAttempts.id, started.attemptId))
      .get();
    expect(parentAfterC3?.status).toBe("partially_graded");
    expect(parentAfterC3?.overallBand).toBeNull();

    // Teacher publishes Writing band 6.5 -> 3-module overall = roundHalf((7+7+6.5)/3) = 7.0
    const criteria = await testDb.select().from(schema.assessmentCriteria);
    const wCriteria = criteria.filter(
      (c) => c.module === "writing_task_1" || c.module === "writing_task_2"
    );
    const assessRes = await saveAssessmentCore(
      { id: "tch-3m", role: "teacher" },
      {
        attemptId: startW.childAttemptId,
        module: "writing",
        scores: wCriteria.map((c) => ({
          criterionId: c.id,
          score: c.module === "writing_task_1" ? 6.0 : 7.0,
        })),
        publish: true,
        now: now + 34 * 60_000,
      },
      undefined,
      testDb
    );
    expect(assessRes.ok).toBe(true);

    const parentFinal = await testDb
      .select()
      .from(schema.examAttempts)
      .where(eq(schema.examAttempts.id, started.attemptId))
      .get();
    expect(parentFinal?.status).toBe("completed");
    expect(parentFinal?.overallBand).toBe(7.0);

    // Verify overall_published notification fired for student
    const overallNotif = await testDb
      .select()
      .from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.userId, "stu-eng-1"),
          eq(schema.notifications.type, "overall_published")
        )
      )
      .get();
    expect(overallNotif).toBeDefined();
    expect(overallNotif?.link).toBe(`/student/results/${started.attemptId}`);
  });

  it("upserts studentAnswers for all questions in an mcq_multi group and enforces durationOverrideSeconds", async () => {
    const { eq } = await import("drizzle-orm");
    const now = 1_700_020_000_000;

    await testDb.insert(schema.tests).values({
      id: "test-mcq-multi",
      title: "MCQ Multi Test",
      module: "listening",
      durationSeconds: 1800,
      status: "published",
      source: "custom",
      createdAt: now,
      updatedAt: now,
    });
    await testDb.insert(schema.testSections).values({
      id: "sec-mm-1",
      testId: "test-mcq-multi",
      orderIndex: 0,
      kind: "listening_part",
      title: "Part 1",
    });
    await testDb.insert(schema.questionGroups).values({
      id: "grp-mm-1",
      sectionId: "sec-mm-1",
      orderIndex: 0,
      type: "mcq_multi",
      instructions: "Choose TWO letters, A-E.",
    });
    await testDb.insert(schema.questions).values([
      {
        id: "q-mm-1",
        testId: "test-mcq-multi",
        sectionId: "sec-mm-1",
        groupId: "grp-mm-1",
        number: 1,
        type: "mcq_multi",
        prompt: "Choose TWO letters",
      },
      {
        id: "q-mm-2",
        testId: "test-mcq-multi",
        sectionId: "sec-mm-1",
        groupId: "grp-mm-1",
        number: 2,
        type: "mcq_multi",
        prompt: "Choose TWO letters",
      },
    ]);
    await testDb.insert(schema.answerKeys).values([
      {
        id: "ak-mm-1",
        questionId: "q-mm-1",
        originalKey: "B",
        acceptedJson: JSON.stringify(["b"]),
        matchMode: "multi_any_order",
      },
      {
        id: "ak-mm-2",
        questionId: "q-mm-2",
        originalKey: "D",
        acceptedJson: JSON.stringify(["d"]),
        matchMode: "multi_any_order",
      },
    ]);
    await testDb.insert(schema.testAssignments).values({
      id: "asg-mm",
      testId: "test-mcq-multi",
      studentId: "stu-eng-1",
      opensAt: now - 1000,
      closesAt: now + 10_000_000,
      maxAttempts: 1,
      settingsJson: JSON.stringify({ durationOverrideSeconds: 900 }),
      createdAt: now,
    });

    const started = await startAttempt(
      { assignmentId: "asg-mm", studentId: "stu-eng-1", now },
      testDb
    );
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    // Verify durationOverrideSeconds (900s) applied instead of test default (1800s)
    const attRow = await testDb
      .select()
      .from(schema.examAttempts)
      .where(eq(schema.examAttempts.id, started.attemptId))
      .get();
    expect(attRow?.expiresAt).toBe(now + 900 * 1000);

    // Reject cross-test questionId injection
    const badSave = await saveAnswersBatch(
      started.attemptId,
      "stu-eng-1",
      { answers: [{ questionId: "q-l-1", answer: "hack", clientSeq: 1 }], now: now + 500 },
      testDb
    );
    expect(badSave.ok).toBe(false);

    // Save selected array ONLY on q-mm-1 (just like the exam UI does)
    const goodSave = await saveAnswersBatch(
      started.attemptId,
      "stu-eng-1",
      { answers: [{ questionId: "q-mm-1", answer: ["B", "D"], clientSeq: 1 }], now: now + 1000 },
      testDb
    );
    expect(goodSave.ok).toBe(true);

    const sub = await submitAttemptCore(
      started.attemptId,
      { studentId: "stu-eng-1", now: now + 2000 },
      testDb
    );
    expect(sub.ok).toBe(true);
    if (sub.ok) {
      expect(sub.attempt.rawScore).toBe(2);
    }

    // Both q-mm-1 AND q-mm-2 must have studentAnswers rows with isCorrect === true
    const ansRows = await testDb
      .select()
      .from(schema.studentAnswers)
      .where(eq(schema.studentAnswers.attemptId, started.attemptId));
    expect(ansRows).toHaveLength(2);
    const a1 = ansRows.find((a) => a.questionId === "q-mm-1");
    const a2 = ansRows.find((a) => a.questionId === "q-mm-2");
    expect(a1?.isCorrect).toBe(true);
    expect(a2?.isCorrect).toBe(true);
  });
});
