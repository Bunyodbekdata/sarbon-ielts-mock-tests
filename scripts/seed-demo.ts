import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../src/server/db";
import {
  answerKeys,
  assessmentCriteria,
  assessmentResults,
  assessmentScores,
  examAttempts,
  groupStudents,
  groupTeachers,
  groups,
  questions,
  studentProfiles,
  teacherFeedback,
  teacherProfiles,
  testAssignments,
  testSections,
  tests,
  users,
} from "../src/server/db/schema";
import { hashPassword } from "../src/server/auth";
import { seedDefaults } from "../src/server/db/seed-defaults";
import {
  saveAnswersBatch,
  startAttempt,
  submitAttemptCore,
} from "../src/server/exam/engine";
import { calculateWritingBand } from "../src/lib/scoring/bands";
import { createNotification } from "../src/server/notifications";

async function upsertDemoUser(input: {
  id: string;
  role: "admin" | "teacher" | "student";
  loginId: string;
  fullName: string;
  passwordHash: string;
  locale?: "en" | "uz";
  now: number;
}) {
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.loginId, input.loginId))
    .get();
  if (existing) {
    await db
      .update(users)
      .set({
        fullName: input.fullName,
        passwordHash: input.passwordHash,
        status: "active",
        isDemo: true,
        updatedAt: input.now,
      })
      .where(eq(users.id, existing.id));
    return existing.id;
  }
  await db.insert(users).values({
    id: input.id,
    role: input.role,
    loginId: input.loginId,
    fullName: input.fullName,
    passwordHash: input.passwordHash,
    status: "active",
    locale: input.locale ?? "en",
    isDemo: true,
    createdAt: input.now,
    updatedAt: input.now,
  });
  return input.id;
}

async function main() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_DEMO_SEED !== "1"
  ) {
    console.error(
      "Refusing to run demo seed in production without ALLOW_DEMO_SEED=1."
    );
    process.exit(1);
  }

  const now = Date.now();
  await seedDefaults(db);

  const demoPassword = process.env.DEMO_PASSWORD || "SarbonDemo2026!";
  const pwHash = await hashPassword(demoPassword);

  await upsertDemoUser({
    id: "demo-admin-1",
    role: "admin",
    loginId: "admin.demo",
    fullName: "Demo Super Admin",
    passwordHash: pwHash,
    now,
  });

  const teacherId = await upsertDemoUser({
    id: "demo-teacher-1",
    role: "teacher",
    loginId: "TCH-DEMO-01",
    fullName: "Dilnoza Karimova",
    passwordHash: pwHash,
    now,
  });
  await db
    .insert(teacherProfiles)
    .values({ userId: teacherId, phone: "+998 90 123 45 67", canUploadTests: true })
    .onConflictDoNothing();

  const stu1Id = await upsertDemoUser({
    id: "demo-student-1",
    role: "student",
    loginId: "SRB-DEMO-0001",
    fullName: "Aziza Rustamova",
    passwordHash: pwHash,
    now,
  });
  await db
    .insert(studentProfiles)
    .values({ userId: stu1Id, targetBand: 7.0, phone: "+998 90 555 01 01" })
    .onConflictDoNothing();

  const stu2Id = await upsertDemoUser({
    id: "demo-student-2",
    role: "student",
    loginId: "SRB-DEMO-0002",
    fullName: "Jasur Toshmatov",
    passwordHash: pwHash,
    now,
  });
  await db
    .insert(studentProfiles)
    .values({ userId: stu2Id, targetBand: 6.5, phone: "+998 90 555 02 02" })
    .onConflictDoNothing();

  const groupId = "demo-group-b2";
  const existingGroup = await db
    .select()
    .from(groups)
    .where(eq(groups.id, groupId))
    .get();
  if (!existingGroup) {
    await db.insert(groups).values({
      id: groupId,
      name: "DEMO – IELTS Intensive B2",
      level: "B2 / Band 6.5+",
      status: "active",
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
  }
  await db
    .insert(groupTeachers)
    .values({ groupId, teacherId, role: "owner", assignedAt: now })
    .onConflictDoNothing();
  await db
    .insert(groupStudents)
    .values([
      { groupId, studentId: stu1Id, joinedAt: now },
      { groupId, studentId: stu2Id, joinedAt: now },
    ])
    .onConflictDoNothing();

  // Assign Cambridge 19 Test 1 modules + Full Mock to the demo group
  const targetRefs = [
    "cambridge-19-t1-listening",
    "cambridge-19-t1-reading",
    "cambridge-19-t1-writing",
    "cambridge-19-t1-speaking",
    "cambridge-19-t1-full-mock",
  ];

  const importedTestCount = await db
    .select({ id: tests.id })
    .from(tests)
    .where(eq(tests.source, "cambridge_19"));
  if (importedTestCount.length === 0) {
    console.warn(
      "\n⚠ No Cambridge 19 tests found in the database.\n" +
        "  The demo users/groups were created, but no tests could be assigned.\n" +
        "  Run `npm run import:cambridge19` first (the content package is not part\n" +
        "  of the repository because it is licensed material), then re-run this script.\n"
    );
  }

  const opensAt = now - 7 * 86_400_000;
  const closesAt = now + 30 * 86_400_000;

  for (const ref of targetRefs) {
    const t = await db
      .select()
      .from(tests)
      .where(eq(tests.sourceRef, ref))
      .get();
    if (!t) continue;

    const existingAsg = await db
      .select()
      .from(testAssignments)
      .where(
        and(
          eq(testAssignments.testId, t.id),
          eq(testAssignments.groupId, groupId)
        )
      )
      .get();

    if (!existingAsg) {
      await db.insert(testAssignments).values({
        id: `demo-asg-${ref}`,
        testId: t.id,
        groupId,
        opensAt,
        closesAt,
        maxAttempts: 2,
        assignedBy: teacherId,
        createdAt: now,
      });
      await createNotification({
        userId: stu1Id,
        type: "test_assigned",
        titleKey: "notifications.test_assigned",
        params: { testTitle: t.title },
        link: `/student/tests/demo-asg-${ref}`,
        dedupeKey: `demo_asg_notif_${ref}_${stu1Id}`,
        now,
      });
    }
  }

  // Create real engine-scored historical attempts using Cambridge 19 Test 2 (if imported)
  const histRefs = [
    { ref: "cambridge-19-t2-listening", correctTarget: 31, dayOffset: 5 },
    { ref: "cambridge-19-t2-reading", correctTarget: 33, dayOffset: 4 },
    { ref: "cambridge-19-t2-writing", correctTarget: 0, dayOffset: 3 },
  ];

  for (const item of histRefs) {
    const t = await db
      .select()
      .from(tests)
      .where(eq(tests.sourceRef, item.ref))
      .get();
    if (!t) continue;

    const asgId = `demo-hist-asg-${item.ref}`;
    const existingAsg = await db
      .select()
      .from(testAssignments)
      .where(eq(testAssignments.id, asgId))
      .get();
    if (existingAsg) continue;

    const histTime = now - item.dayOffset * 86_400_000;
    await db.insert(testAssignments).values({
      id: asgId,
      testId: t.id,
      studentId: stu1Id,
      opensAt: histTime - 3600_000,
      closesAt: now + 30 * 86_400_000,
      maxAttempts: 1,
      assignedBy: teacherId,
      createdAt: histTime,
    });

    const started = await startAttempt({
      assignmentId: asgId,
      studentId: stu1Id,
      clientSessionId: "demo-seed",
      now: histTime,
    });
    if (!started.ok) continue;

    await db
      .update(examAttempts)
      .set({ isDemo: true })
      .where(eq(examAttempts.id, started.attemptId));

    if (t.module === "listening" || t.module === "reading") {
      const qRows = await db
        .select()
        .from(questions)
        .where(eq(questions.testId, t.id));
      const ansBatch = [];
      for (let i = 0; i < Math.min(item.correctTarget, qRows.length); i++) {
        const ak = await db
          .select()
          .from(answerKeys)
          .where(eq(answerKeys.questionId, qRows[i].id))
          .get();
        const accepted = ak ? (JSON.parse(ak.acceptedJson) as string[]) : [];
        if (accepted[0]) {
          ansBatch.push({
            questionId: qRows[i].id,
            answer: accepted[0],
            clientSeq: 1,
          });
        }
      }
      await saveAnswersBatch(started.attemptId, stu1Id, {
        answers: ansBatch,
        now: histTime + 1200_000,
      });
      await submitAttemptCore(started.attemptId, {
        studentId: stu1Id,
        reason: "student_submit",
        now: histTime + 1500_000,
      });
    } else if (t.module === "writing") {
      const secs = await db
        .select()
        .from(testSections)
        .where(eq(testSections.testId, t.id));
      await saveAnswersBatch(started.attemptId, stu1Id, {
        writingTasks: secs.map((s, idx) => ({
          sectionId: s.id,
          taskNumber: idx + 1,
          responseText:
            idx === 0
              ? "The two maps illustrate the layout of Porth Harbour in 2000 compared with its present-day arrangement. Overall, the harbour has become more oriented toward tourism and public leisure facilities, with expanded parking and a new hotel replacing the disused castle."
              : "A shorter working week with a longer weekend is an idea increasingly discussed across modern economies. I largely agree that reducing weekly working hours can boost productivity, improve mental wellbeing, and strengthen family life when implemented carefully.",
        })),
        now: histTime + 1800_000,
      });
      await submitAttemptCore(started.attemptId, {
        studentId: stu1Id,
        reason: "student_submit",
        now: histTime + 2000_000,
      });

      // Publish teacher assessment computed via real calculateWritingBand
      const wBand = calculateWritingBand([7, 6, 7, 6], [7, 7, 7, 6], {
        task2Weight: 2,
        rounding: "nearest_half_up",
      });
      const ar = await db
        .select()
        .from(assessmentResults)
        .where(eq(assessmentResults.attemptId, started.attemptId))
        .get();
      if (ar) {
        await db
          .update(assessmentResults)
          .set({
            assessorId: teacherId,
            status: "published",
            task1Band: wBand.task1Band,
            task2Band: wBand.task2Band,
            band: wBand.band,
            comments:
              "Clear overview in Task 1 and well-structured argument in Task 2. Expand complex sentence variety to push Grammatical Range to Band 7.0+.",
            strengths: "Accurate map comparisons and clear paragraphing.",
            improvements: "Develop Task 1 body paragraphs to reach 150+ words comfortably.",
            publishedAt: histTime + 3600_000,
            updatedAt: histTime + 3600_000,
          })
          .where(eq(assessmentResults.id, ar.id));

        await db
          .update(examAttempts)
          .set({ status: "completed", updatedAt: histTime + 3600_000 })
          .where(eq(examAttempts.id, started.attemptId));

        const crits = await db.select().from(assessmentCriteria);
        const t1Scores = [7, 6, 7, 6];
        const t2Scores = [7, 7, 7, 6];
        const t1Crits = crits
          .filter((c) => c.module === "writing_task_1")
          .sort((a, b) => a.orderIndex - b.orderIndex);
        const t2Crits = crits
          .filter((c) => c.module === "writing_task_2")
          .sort((a, b) => a.orderIndex - b.orderIndex);
        for (let i = 0; i < t1Crits.length; i++) {
          await db
            .insert(assessmentScores)
            .values({
              id: crypto.randomUUID(),
              assessmentId: ar.id,
              criterionId: t1Crits[i].id,
              score: t1Scores[i] ?? 6,
            })
            .onConflictDoNothing();
        }
        for (let i = 0; i < t2Crits.length; i++) {
          await db
            .insert(assessmentScores)
            .values({
              id: crypto.randomUUID(),
              assessmentId: ar.id,
              criterionId: t2Crits[i].id,
              score: t2Scores[i] ?? 7,
            })
            .onConflictDoNothing();
        }

        await db.insert(teacherFeedback).values({
          id: crypto.randomUUID(),
          attemptId: started.attemptId,
          studentId: stu1Id,
          teacherId,
          module: "writing",
          body: "Strong analytical structure. Focus on reaching word-count minimums cleanly.",
          published: true,
          createdAt: histTime + 3600_000,
          updatedAt: histTime + 3600_000,
        });
      }
    }
  }

  console.log("Demo data seeded successfully (DEMO – IELTS Intensive B2).");
  process.exit(0);
}

main().catch((err) => {
  console.error("Demo seed failed:", err);
  process.exit(1);
});
