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
  computeProductivityScore,
  getStudentProductivityReport,
  getStudentsStudyAnalytics,
  recordStudyHeartbeatCore,
} from "@/server/study-time";
import { getReadingAttemptReview } from "@/server/student/reading-review";
import { getListeningAttemptReview } from "@/server/student/listening-review";
import { getTeacherAssignmentsData } from "@/server/teacher/queries";
import { serializeExamState, startAttempt } from "@/server/exam/engine";
import { formatStudyDuration } from "@/lib/study-time-format";

describe("Study time tracking & Reading detailed answer review", () => {
  let tmpDir: string;
  let testDb: DB;
  let client: ReturnType<typeof createClient>;
  const now = 1_750_000_000_000;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sarbon-study-review-"));
    const dbPath = path.join(tmpDir, "test.db");
    client = createClient({ url: `file:${dbPath}` });
    testDb = drizzle(client, { schema }) as unknown as DB;
    await runMigrations(testDb);
    await seedDefaults(testDb);

    await testDb.insert(schema.users).values({
      id: "stu-1",
      role: "student",
      loginId: "SRB-2026-0001",
      fullName: "Azizbek Karimov",
      status: "active",
      locale: "uz",
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });

    await testDb.insert(schema.tests).values({
      id: "test-r1",
      title: "Mock 1 — Reading",
      module: "reading",
      readingVariant: "academic",
      durationSeconds: 3600,
      status: "published",
      source: "custom",
      settingsJson: "{}",
      version: 1,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });

    await testDb.insert(schema.testSections).values({
      id: "sec-r1",
      testId: "test-r1",
      orderIndex: 0,
      kind: "reading_passage",
      title: "Passage 1",
      contentJson: "{}",
    });

    await testDb.insert(schema.readingPassages).values({
      id: "pass-r1",
      sectionId: "sec-r1",
      title: "Wood in New Zealand",
      paragraphsJson: JSON.stringify([
        {
          text: "A tradition of wooden houses arose, supported by the recognition that they were less likely to collapse suddenly during earthquakes.",
        },
      ]),
    });

    await testDb.insert(schema.questionGroups).values({
      id: "grp-r1",
      sectionId: "sec-r1",
      orderIndex: 0,
      type: "tfng",
      instructions: "TRUE / FALSE / NOT GIVEN",
      layout: "default",
      contentJson: "{}",
    });

    await testDb.insert(schema.questions).values({
      id: "q-1",
      testId: "test-r1",
      sectionId: "sec-r1",
      groupId: "grp-r1",
      number: 1,
      type: "tfng",
      prompt: "Wooden houses were more dangerous.",
      metadataJson: JSON.stringify({
        explanation: {
          paragraphIndex: 0,
          evidenceQuote: "less likely to collapse suddenly during earthquakes",
          uz: "Matnda ular zilzilada qulash ehtimoli kamroq deyilgan. Javob FALSE.",
          en: "The passage says wooden houses were less likely to collapse. Therefore FALSE.",
        },
      }),
    });

    await testDb.insert(schema.answerKeys).values({
      id: "ak-1",
      questionId: "q-1",
      originalKey: "FALSE",
      acceptedJson: JSON.stringify(["false"]),
      matchMode: "option",
    });

    await testDb.insert(schema.testAssignments).values({
      id: "asg-1",
      testId: "test-r1",
      studentId: "stu-1",
      opensAt: now - 3600_000,
      closesAt: now + 3600_000,
      maxAttempts: 2,
      settingsJson: "{}",
      createdAt: now,
    });
  });

  afterAll(() => {
    try {
      client.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  });

  it("formats study durations cleanly in EN and UZ", () => {
    expect(formatStudyDuration(0, "en")).toBe("0m");
    expect(formatStudyDuration(0, "uz")).toBe("0 daq");
    expect(formatStudyDuration(2700, "en")).toBe("45m");
    expect(formatStudyDuration(5400, "en")).toBe("1h 30m");
    expect(formatStudyDuration(5400, "uz")).toBe("1s 30daq");
  });

  it("records clamped study heartbeats, combines historical exam duration without double-counting, and computes 14d analytics", async () => {
    // Heartbeats today (clamps 500s -> 90s)
    const r1 = await recordStudyHeartbeatCore(
      { studentId: "stu-1", category: "practice", seconds: 30, now },
      testDb
    );
    const r2 = await recordStudyHeartbeatCore(
      { studentId: "stu-1", category: "practice", seconds: 500, now: now + 30_000 },
      testDb
    );
    const r3 = await recordStudyHeartbeatCore(
      { studentId: "stu-1", category: "review", seconds: 60, now: now + 60_000 },
      testDb
    );
    expect(r1.addedSeconds).toBe(30);
    expect(r2.addedSeconds).toBe(90);
    expect(r3.addedSeconds).toBe(60);

    // Historical submitted exam 2 days ago (25 minutes = 1500s)
    const twoDaysAgo = now - 2 * 86_400_000;
    await testDb.insert(schema.examAttempts).values({
      id: "att-hist",
      assignmentId: "asg-1",
      testId: "test-r1",
      studentId: "stu-1",
      attemptNo: 1,
      status: "submitted",
      startedAt: twoDaysAgo - 1500_000,
      submittedAt: twoDaysAgo,
      rawScore: 1,
      bandScore: 6.5,
      isDemo: false,
      createdAt: twoDaysAgo - 1500_000,
      updatedAt: twoDaysAgo,
    });

    const analytics = await getStudentsStudyAnalytics(["stu-1"], testDb, now + 90_000);
    const stu = analytics.get("stu-1");
    expect(stu).toBeDefined();
    if (!stu) return;

    // Today: 30 + 90 (practice) + 60 (review) = 180s
    expect(stu.todaySeconds).toBe(180);
    // 7d: 180s + 1500s (historical exam 2 days ago) = 1680s
    expect(stu.weekSeconds).toBe(1680);
    expect(stu.totalSeconds).toBe(1680);
    expect(stu.byCategory.practice).toBe(120);
    expect(stu.byCategory.review).toBe(60);
    expect(stu.byCategory.mock).toBe(1500);
    expect(stu.completedExams).toBe(1);
    expect(stu.avgExamSeconds).toBe(1500);
    expect(stu.dailySeries14d).toHaveLength(14);
    expect(stu.inactiveDays).toBe(0);
  });

  it("blocks reading review during in_progress attempts and returns full passage + explanation after submission", async () => {
    await testDb.insert(schema.examAttempts).values({
      id: "att-live",
      assignmentId: "asg-1",
      testId: "test-r1",
      studentId: "stu-1",
      attemptNo: 2,
      status: "in_progress",
      startedAt: now,
      submittedAt: null,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });

    // Must return null while in_progress (no answer leakage!)
    const blocked = await getReadingAttemptReview("att-live", "stu-1", testDb);
    expect(blocked).toBeNull();

    // Submit attempt with a wrong student answer ("TRUE")
    await testDb.insert(schema.studentAnswers).values({
      id: "sa-1",
      attemptId: "att-live",
      questionId: "q-1",
      answerJson: JSON.stringify("TRUE"),
      flagged: false,
      clientSeq: 1,
      isCorrect: false,
      updatedAt: now + 5000,
    });
    await testDb
      .update(schema.examAttempts)
      .set({ status: "submitted", submittedAt: now + 5000, rawScore: 0 })
      .where(eq(schema.examAttempts.id, "att-live"));

    const review = await getReadingAttemptReview("att-live", "stu-1", testDb);
    expect(review).not.toBeNull();
    if (!review) return;

    expect(review.hasExplanations).toBe(true);
    expect(review.sections).toHaveLength(1);
    const q1 = review.sections[0].questions[0];
    expect(q1.studentAnswerDisplay).toBe("TRUE");
    expect(q1.correctAnswerDisplay).toBe("FALSE");
    expect(q1.isCorrect).toBe(false);
    expect(q1.explanation?.paragraphIndex).toBe(0);
    expect(q1.explanation?.evidenceQuote).toContain("less likely to collapse");
    expect(q1.explanation?.uz).toContain("FALSE");
    expect(q1.explanation?.en).toContain("FALSE");
  });

  it("excludes Cambridge practice tests from Teacher Assignments dropdown", async () => {
    await testDb.insert(schema.tests).values([
      {
        id: "test-c19-l1",
        title: "Cambridge IELTS 19 Academic — Test 1 Listening",
        module: "listening",
        durationSeconds: 1800,
        status: "published",
        source: "cambridge_19",
        settingsJson: "{}",
        version: 1,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "test-mock-full",
        title: "Mock 4 — Full IELTS Academic",
        module: "full_mock",
        durationSeconds: 9600,
        status: "published",
        source: "custom",
        settingsJson: "{}",
        version: 1,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const data = await getTeacherAssignmentsData(
      { id: "admin-1", role: "admin" },
      testDb
    );
    const ids = data.tests.map((t) => t.id);
    expect(ids).toContain("test-r1");
    expect(ids).toContain("test-mock-full");
    expect(ids).not.toContain("test-c19-l1");
    // Full mock sorted ahead of individual module tests
    expect(data.tests[0].id).toBe("test-mock-full");
  });

  it("sets practiceMode in serializeExamState, strips transcript & explanation during active exam, and locates listening transcript evidence after submit", async () => {
    await testDb.insert(schema.testSections).values({
      id: "sec-c19-l1-p1",
      testId: "test-c19-l1",
      orderIndex: 0,
      kind: "listening_part",
      title: "Part 1",
      contentJson: JSON.stringify({
        transcript: [
          {
            speaker: "SALLY",
            text: "Hello, Hinchingbrooke Country Park. How can I help you today?",
          },
          {
            speaker: "JOHN",
            text: "Hi, I am organising a school trip and wanted to check the workshop options.",
          },
          {
            speaker: "SALLY",
            text: "We offer a very popular wildlife workshop where children search for insects near the stream.",
          },
        ],
      }),
    });

    await testDb.insert(schema.questionGroups).values({
      id: "grp-c19-l1-p1",
      sectionId: "sec-c19-l1-p1",
      orderIndex: 0,
      type: "completion",
      instructions: "ONE WORD ONLY",
      layout: "default",
      contentJson: "{}",
    });

    await testDb.insert(schema.questions).values({
      id: "q-c19-l1-1",
      testId: "test-c19-l1",
      sectionId: "sec-c19-l1-p1",
      groupId: "grp-c19-l1-p1",
      number: 1,
      type: "completion",
      prompt: "Children search for ___ near the stream.",
      metadataJson: JSON.stringify({
        hint: "noun",
        explanation: {
          paragraphIndex: 2,
          evidenceQuote: "search for insects near the stream",
          en: "Sally mentions insects near the stream.",
        },
      }),
    });

    await testDb.insert(schema.answerKeys).values({
      id: "ak-c19-l1-1",
      questionId: "q-c19-l1-1",
      originalKey: "insects",
      acceptedJson: JSON.stringify(["insects"]),
      matchMode: "text",
    });

    await testDb.insert(schema.testAssignments).values({
      id: "asg-practice-l1",
      testId: "test-c19-l1",
      studentId: "stu-1",
      opensAt: now - 3600_000,
      closesAt: now + 3600_000,
      maxAttempts: 99,
      settingsJson: JSON.stringify({ practiceMode: true }),
      createdAt: now,
    });

    const started = await startAttempt(
      {
        assignmentId: "asg-practice-l1",
        studentId: "stu-1",
        clientSessionId: "prac-tab-1",
        now: now + 10_000,
      },
      testDb
    );
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    // 1. Active exam serialization must mark practiceMode=true and NEVER leak transcript or explanation
    const state = await serializeExamState(
      started.attemptId,
      "stu-1",
      now + 11_000,
      testDb
    );
    expect(state).not.toBeNull();
    expect(state?.mode).toBe("listening");
    if (!state || state.mode === "full_mock") return;
    expect(state.practiceMode).toBe(true);

    const payloadJson = JSON.stringify(state);
    expect(payloadJson).not.toContain("search for insects near the stream");
    expect(payloadJson).not.toContain("Sally mentions insects");
    expect(payloadJson).not.toContain("transcript");

    // 2. Listening review must be blocked while in_progress
    const blockedReview = await getListeningAttemptReview(
      started.attemptId,
      "stu-1",
      testDb
    );
    expect(blockedReview).toBeNull();

    // 3. After submit, Listening review exposes transcript, answers, and located evidence
    await testDb.insert(schema.studentAnswers).values({
      id: "sa-c19-1",
      attemptId: started.attemptId,
      questionId: "q-c19-l1-1",
      answerJson: JSON.stringify("birds"),
      flagged: false,
      clientSeq: 1,
      isCorrect: false,
      updatedAt: now + 20_000,
    });
    await testDb
      .update(schema.examAttempts)
      .set({ status: "submitted", submittedAt: now + 20_000, rawScore: 0 })
      .where(eq(schema.examAttempts.id, started.attemptId));

    const review = await getListeningAttemptReview(
      started.attemptId,
      "stu-1",
      testDb
    );
    expect(review).not.toBeNull();
    if (!review) return;
    expect(review.hasTranscript).toBe(true);
    expect(review.parts).toHaveLength(1);
    expect(review.parts[0].transcript).toHaveLength(3);
    expect(review.parts[0].transcript[2].speaker).toBe("SALLY");
    const q1 = review.parts[0].questions[0];
    expect(q1.studentAnswerDisplay).toBe("birds");
    expect(q1.correctAnswerDisplay).toBe("insects");
    expect(q1.isCorrect).toBe(false);
    expect(q1.explanation?.paragraphIndex).toBe(2);
    expect(q1.explanation?.evidenceQuote).toContain("insects");
  });

  it("distinguishes high-focus active study from passive idle screen time and builds part-by-part productivity report", async () => {
    // Pure productivity scoring math checks
    const productive = computeProductivityScore({
      totalSeconds: 7200,
      activeSeconds: 6120,
      idleSeconds: 1080,
      questionsAnswered: 72,
      writingWords: 250,
      reviewActions: 10,
    });
    expect(productive.score).toBeGreaterThanOrEqual(85);
    expect(productive.status).toBe("high");
    expect(productive.lowOutputWarning).toBe(false);

    const idleFake = computeProductivityScore({
      totalSeconds: 7200,
      activeSeconds: 600,
      idleSeconds: 6600,
      questionsAnswered: 3,
      writingWords: 0,
      reviewActions: 0,
    });
    expect(idleFake.score).toBeLessThan(25);
    expect(idleFake.status).toBe("low");
    expect(idleFake.lowOutputWarning).toBe(true);

    // Record consecutive active Practice Listening heartbeats (should merge into 1 session)
    const tBase = now + 200_000;
    await recordStudyHeartbeatCore(
      {
        studentId: "stu-1",
        category: "practice",
        module: "listening",
        testTitle: "Cambridge IELTS 19 Academic — Test 1 Listening",
        sectionId: "sec-c19-l1-p1",
        sectionTitle: "Part 1",
        seconds: 30,
        activeSeconds: 30,
        idleSeconds: 0,
        actionsCount: 4,
        now: tBase,
      },
      testDb
    );
    await recordStudyHeartbeatCore(
      {
        studentId: "stu-1",
        category: "practice",
        module: "listening",
        testTitle: "Cambridge IELTS 19 Academic — Test 1 Listening",
        sectionId: "sec-c19-l1-p1",
        sectionTitle: "Part 1",
        seconds: 30,
        activeSeconds: 30,
        idleSeconds: 0,
        actionsCount: 3,
        now: tBase + 30_000,
      },
      testDb
    );
    // Record passive Dashboard idle browsing
    await recordStudyHeartbeatCore(
      {
        studentId: "stu-1",
        category: "general",
        seconds: 60,
        activeSeconds: 0,
        idleSeconds: 60,
        actionsCount: 0,
        now: tBase + 90_000,
      },
      testDb
    );

    const report = await getStudentProductivityReport("stu-1", testDb, tBase + 100_000);
    expect(report.today.totalSeconds).toBeGreaterThanOrEqual(120);
    expect(report.today.activeSeconds).toBeGreaterThanOrEqual(60);
    expect(report.today.idleSeconds).toBeGreaterThanOrEqual(60);
    expect(report.today.questionsAnswered).toBeGreaterThanOrEqual(2);

    // Merged Part 1 practice session should appear in timeline with 60s & 7 actions
    const p1Session = report.timelineToday.find(
      (s) => s.sectionLabel === "Part 1" && s.module === "listening"
    );
    expect(p1Session).toBeDefined();
    expect(p1Session?.durationSeconds).toBe(60);
    expect(p1Session?.actionsCount).toBe(7);
    expect(p1Session?.activeRatioPct).toBe(100);

    // Idle general session flagged as low activity
    const idleSession = report.timelineToday.find((s) => s.category === "general");
    expect(idleSession).toBeDefined();
    expect(idleSession?.isLowActivity).toBe(true);

    // IELTS Part Breakdown contains Listening Part 1 & Dashboard/Idle
    const partKeys = report.partsToday.map((p) => p.key);
    expect(partKeys).toContain("listening-p1");
    expect(partKeys).toContain("idle-general");
  });
});
