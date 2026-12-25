import "server-only";
import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, lte } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import {
  answerKeys,
  assessmentResults,
  audioRecordings,
  attemptAnnotations,
  attemptEvents,
  bandTableRows,
  bandTables,
  examAttempts,
  files,
  fullMockComponents,
  groupStudents,
  groupTeachers,
  groups,
  questionGroups,
  questionOptions,
  questions,
  readingPassages,
  speakingSubmissions,
  studentAnswers,
  testAssignments,
  testSections,
  tests,
  users,
  writingSubmissions,
} from "@/server/db/schema";
import {
  checkObjectiveAnswer,
  scoreMcqMultiGroup,
} from "@/lib/scoring/normalize";
import { calculateOverallBand, lookupBand } from "@/lib/scoring/bands";
import { getStorage } from "@/server/storage";
import { generateWritingPdfBuffer } from "@/server/pdf/WritingPdf";
import { notifyStudentTeachers } from "@/server/notifications";
import { getSetting } from "@/server/settings";
import { formatDateTime } from "@/lib/utils";

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function parseAssignmentSettings(raw: string | null | undefined): {
  durationOverrideSeconds?: number;
  enforceComponentDeadline?: boolean;
  nextComponentGraceSeconds?: number;
  disableListeningTimer?: boolean;
  disableTimer?: boolean;
  practiceMode?: boolean;
} {
  const parsed = safeJsonParse<Record<string, unknown>>(raw || "{}", {});
  const dur =
    typeof parsed.durationOverrideSeconds === "number" &&
    Number.isFinite(parsed.durationOverrideSeconds) &&
    parsed.durationOverrideSeconds >= 60
      ? Math.floor(parsed.durationOverrideSeconds)
      : undefined;
  const enforce = parsed.enforceComponentDeadline === true;
  const grace =
    typeof parsed.nextComponentGraceSeconds === "number" &&
    Number.isFinite(parsed.nextComponentGraceSeconds) &&
    parsed.nextComponentGraceSeconds > 0
      ? Math.floor(parsed.nextComponentGraceSeconds)
      : undefined;
  return {
    durationOverrideSeconds: dur,
    enforceComponentDeadline: enforce,
    nextComponentGraceSeconds: grace,
    disableListeningTimer: parsed.disableListeningTimer === true,
    disableTimer: parsed.disableTimer === true,
    practiceMode: parsed.practiceMode === true,
  };
}

export function isPracticeLibraryTest(test: {
  module: string;
  status: string;
  sourceRef: string | null;
}): boolean {
  if (test.status !== "published" || test.module === "full_mock") return false;
  const ref = (test.sourceRef ?? "").toLowerCase();
  if (ref.startsWith("cambridge-")) return true;
  if (ref.startsWith("sarbon-") && !ref.startsWith("sarbon-custom-mock")) {
    return true;
  }
  return false;
}

export async function getStudentAssignments(
  studentId: string,
  now = Date.now(),
  dbInstance: DB = db
) {
  const stuGroups = await dbInstance
    .select({ groupId: groupStudents.groupId })
    .from(groupStudents)
    .where(eq(groupStudents.studentId, studentId));
  const groupIds = stuGroups.map((g) => g.groupId);

  const directRows = await dbInstance
    .select()
    .from(testAssignments)
    .where(eq(testAssignments.studentId, studentId));

  const groupRows =
    groupIds.length > 0
      ? await dbInstance
          .select()
          .from(testAssignments)
          .where(inArray(testAssignments.groupId, groupIds))
      : [];

  const allAssignments = [...directRows, ...groupRows];
  if (allAssignments.length === 0) return [];

  const testIds = Array.from(new Set(allAssignments.map((a) => a.testId)));
  const testRows = await dbInstance
    .select()
    .from(tests)
    .where(and(inArray(tests.id, testIds), eq(tests.status, "published")));
  const testMap = new Map(testRows.map((t) => [t.id, t]));

  const attemptRows = await dbInstance
    .select()
    .from(examAttempts)
    .where(
      and(
        eq(examAttempts.studentId, studentId),
        isNull(examAttempts.parentAttemptId)
      )
    )
    .orderBy(desc(examAttempts.createdAt));

  const qCountRows = await dbInstance
    .select({ testId: questions.testId })
    .from(questions)
    .where(inArray(questions.testId, testIds));
  const qCounts = new Map<string, number>();
  for (const q of qCountRows) {
    qCounts.set(q.testId, (qCounts.get(q.testId) ?? 0) + 1);
  }

  const secRows = await dbInstance
    .select({ testId: testSections.testId })
    .from(testSections)
    .where(inArray(testSections.testId, testIds));
  const secCounts = new Map<string, number>();
  for (const s of secRows) {
    secCounts.set(s.testId, (secCounts.get(s.testId) ?? 0) + 1);
  }

  const mockCompRows = await dbInstance
    .select({ fullMockTestId: fullMockComponents.fullMockTestId })
    .from(fullMockComponents)
    .where(inArray(fullMockComponents.fullMockTestId, testIds));
  const mockCompCounts = new Map<string, number>();
  for (const mc of mockCompRows) {
    mockCompCounts.set(
      mc.fullMockTestId,
      (mockCompCounts.get(mc.fullMockTestId) ?? 0) + 1
    );
  }

  return allAssignments
    .map((asg) => {
      const test = testMap.get(asg.testId);
      if (!test) return null;

      const asgSettings = parseAssignmentSettings(asg.settingsJson);
      if (asgSettings.practiceMode) return null;
      const effectiveDurationSeconds =
        asgSettings.durationOverrideSeconds ?? test.durationSeconds;
      const effectiveTest =
        effectiveDurationSeconds !== test.durationSeconds
          ? { ...test, durationSeconds: effectiveDurationSeconds }
          : test;

      const matchingAttempts = attemptRows.filter(
        (att) => att.assignmentId === asg.id && att.testId === test.id
      );
      const inProgress = matchingAttempts.find(
        (att) => att.status === "in_progress"
      );
      const latest = matchingAttempts[0] ?? null;
      const windowStatus: "scheduled" | "available" | "closed" =
        now < asg.opensAt
          ? "scheduled"
          : now > asg.closesAt
            ? "closed"
            : "available";

      const componentCount = mockCompCounts.get(test.id) ?? 0;
      const rawSecCount = secCounts.get(test.id) ?? 0;

      return {
        assignment: asg,
        test: effectiveTest,
        questionCount: qCounts.get(test.id) ?? 0,
        sectionCount:
          test.module === "full_mock" && rawSecCount === 0
            ? componentCount
            : rawSecCount,
        moduleCount: componentCount,
        componentCount,
        windowStatus,
        inProgressAttempt: inProgress ?? null,
        latestAttempt: latest,
        attemptCount: matchingAttempts.length,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.assignment.closesAt - b.assignment.closesAt);
}

export async function startPracticeAttempt(
  input: {
    testId: string;
    studentId: string;
    clientSessionId?: string | null;
    now?: number;
  },
  dbInstance: DB = db
): Promise<
  | { ok: true; attemptId: string; resumed: boolean }
  | { ok: false; error: string; statusCode: number }
> {
  const now = input.now ?? Date.now();
  const test = await dbInstance
    .select()
    .from(tests)
    .where(eq(tests.id, input.testId))
    .get();

  if (!test || !isPracticeLibraryTest(test)) {
    return {
      ok: false,
      error: "Practice test is not available",
      statusCode: 404,
    };
  }

  const existingAssignments = await dbInstance
    .select()
    .from(testAssignments)
    .where(
      and(
        eq(testAssignments.testId, test.id),
        eq(testAssignments.studentId, input.studentId)
      )
    );

  let practiceAssignment = existingAssignments.find(
    (a) => parseAssignmentSettings(a.settingsJson).practiceMode === true
  );

  const oneYearMs = 365 * 24 * 60 * 60 * 1000;
  if (practiceAssignment) {
    if (practiceAssignment.closesAt < now + 24 * 60 * 60 * 1000) {
      await dbInstance
        .update(testAssignments)
        .set({ closesAt: now + oneYearMs })
        .where(eq(testAssignments.id, practiceAssignment.id));
    }
  } else {
    const newId = crypto.randomUUID();
    await dbInstance.insert(testAssignments).values({
      id: newId,
      testId: test.id,
      groupId: null,
      studentId: input.studentId,
      opensAt: now - 60_000,
      closesAt: now + oneYearMs,
      maxAttempts: 99,
      settingsJson: JSON.stringify({ practiceMode: true }),
      assignedBy: null,
      createdAt: now,
    });
    practiceAssignment = await dbInstance
      .select()
      .from(testAssignments)
      .where(eq(testAssignments.id, newId))
      .get();
  }

  if (!practiceAssignment) {
    return { ok: false, error: "Could not initialize practice session", statusCode: 500 };
  }

  return startAttempt(
    {
      assignmentId: practiceAssignment.id,
      studentId: input.studentId,
      clientSessionId: input.clientSessionId,
      now,
    },
    dbInstance
  );
}

export async function startAttempt(
  input: {
    assignmentId: string;
    studentId: string;
    clientSessionId?: string | null;
    now?: number;
  },
  dbInstance: DB = db
): Promise<
  | { ok: true; attemptId: string; resumed: boolean }
  | { ok: false; error: string; statusCode: number }
> {
  const now = input.now ?? Date.now();

  const asg = await dbInstance
    .select()
    .from(testAssignments)
    .where(eq(testAssignments.id, input.assignmentId))
    .get();

  if (!asg) {
    return { ok: false, error: "Assignment not found", statusCode: 404 };
  }

  // Verify student belongs to assignment
  if (asg.studentId) {
    if (asg.studentId !== input.studentId) {
      return { ok: false, error: "Forbidden", statusCode: 403 };
    }
  } else if (asg.groupId) {
    const member = await dbInstance
      .select({ groupId: groupStudents.groupId })
      .from(groupStudents)
      .where(
        and(
          eq(groupStudents.groupId, asg.groupId),
          eq(groupStudents.studentId, input.studentId)
        )
      )
      .get();
    if (!member) {
      return { ok: false, error: "Forbidden", statusCode: 403 };
    }
  }

  const test = await dbInstance
    .select()
    .from(tests)
    .where(eq(tests.id, asg.testId))
    .get();
  if (!test || test.status !== "published") {
    return { ok: false, error: "Test is not available", statusCode: 400 };
  }

  // Check existing attempts for this assignment
  const existing = await dbInstance
    .select()
    .from(examAttempts)
    .where(
      and(
        eq(examAttempts.assignmentId, asg.id),
        eq(examAttempts.testId, test.id),
        eq(examAttempts.studentId, input.studentId),
        isNull(examAttempts.parentAttemptId)
      )
    )
    .orderBy(desc(examAttempts.attemptNo));

  const active = existing.find((a) => a.status === "in_progress");
  if (active) {
    const checked = await finalizeIfExpired(active.id, now, dbInstance);
    if (checked && checked.status === "in_progress") {
      return { ok: true, attemptId: active.id, resumed: true };
    }
  }

  if (now < asg.opensAt) {
    return { ok: false, error: "Examination is not open yet", statusCode: 400 };
  }
  if (now > asg.closesAt) {
    return { ok: false, error: "Examination window has closed", statusCode: 400 };
  }

  const updatedExisting = await dbInstance
    .select()
    .from(examAttempts)
    .where(
      and(
        eq(examAttempts.assignmentId, asg.id),
        eq(examAttempts.testId, test.id),
        eq(examAttempts.studentId, input.studentId),
        isNull(examAttempts.parentAttemptId)
      )
    );

  if (updatedExisting.length >= asg.maxAttempts) {
    return {
      ok: false,
      error: "Maximum attempts reached for this examination",
      statusCode: 400,
    };
  }

  const attemptNo = updatedExisting.length + 1;
  const attemptId = crypto.randomUUID();

  if (test.module === "full_mock") {
    const components = await dbInstance
      .select()
      .from(fullMockComponents)
      .where(eq(fullMockComponents.fullMockTestId, test.id))
      .orderBy(asc(fullMockComponents.orderIndex));

    if (components.length === 0) {
      return {
        ok: false,
        error: "Full mock has no configured components",
        statusCode: 400,
      };
    }

    await dbInstance.insert(examAttempts).values({
      id: attemptId,
      assignmentId: asg.id,
      testId: test.id,
      studentId: input.studentId,
      parentAttemptId: null,
      attemptNo,
      currentComponentIndex: 0,
      nextComponentDeadline: null,
      status: "in_progress",
      startedAt: now,
      expiresAt: null,
      clientSessionId: input.clientSessionId ?? null,
      isDemo: test.isDemo,
      createdAt: now,
      updatedAt: now,
    });

    // Automatically spawn component 0
    await createChildAttempt(
      attemptId,
      asg.id,
      input.studentId,
      components[0].componentTestId,
      attemptNo,
      input.clientSessionId ?? null,
      now,
      dbInstance
    );

    return { ok: true, attemptId, resumed: false };
  }

  const asgSettings = parseAssignmentSettings(asg.settingsJson);
  const timerDisabled =
    asgSettings.disableTimer ||
    (test.module === "listening" && asgSettings.disableListeningTimer);
  const effectiveDurationSeconds =
    asgSettings.durationOverrideSeconds ?? test.durationSeconds;
  const expiresAt = timerDisabled
    ? null
    : now + effectiveDurationSeconds * 1000;
  await dbInstance.insert(examAttempts).values({
    id: attemptId,
    assignmentId: asg.id,
    testId: test.id,
    studentId: input.studentId,
    parentAttemptId: null,
    attemptNo,
    status: "in_progress",
    startedAt: now,
    expiresAt,
    clientSessionId: input.clientSessionId ?? null,
    isDemo: test.isDemo,
    createdAt: now,
    updatedAt: now,
  });

  await initModuleSubmissions(attemptId, test.id, test.module, now, dbInstance);

  return { ok: true, attemptId, resumed: false };
}

async function initModuleSubmissions(
  attemptId: string,
  testId: string,
  module: string,
  now: number,
  dbInstance: DB
) {
  if (module === "writing") {
    const sections = await dbInstance
      .select()
      .from(testSections)
      .where(eq(testSections.testId, testId))
      .orderBy(asc(testSections.orderIndex));
    for (let i = 0; i < sections.length; i++) {
      await dbInstance
        .insert(writingSubmissions)
        .values({
          id: crypto.randomUUID(),
          attemptId,
          sectionId: sections[i].id,
          taskNumber: i + 1,
          responseText: "",
          wordCount: 0,
          updatedAt: now,
        })
        .onConflictDoNothing();
    }
  } else if (module === "speaking") {
    await dbInstance
      .insert(speakingSubmissions)
      .values({
        id: crypto.randomUUID(),
        attemptId,
        status: "recording",
      })
      .onConflictDoNothing();
  }
}

async function createChildAttempt(
  parentAttemptId: string,
  assignmentId: string,
  studentId: string,
  componentTestId: string,
  attemptNo: number,
  clientSessionId: string | null,
  startedAt: number,
  dbInstance: DB
) {
  const compTest = await dbInstance
    .select()
    .from(tests)
    .where(eq(tests.id, componentTestId))
    .get();
  if (!compTest) throw new Error("Missing component test");

  const asgRow = await dbInstance
    .select({ settingsJson: testAssignments.settingsJson })
    .from(testAssignments)
    .where(eq(testAssignments.id, assignmentId))
    .get();
  const asgSettings = parseAssignmentSettings(asgRow?.settingsJson);
  const timerDisabled =
    asgSettings.disableTimer ||
    (compTest.module === "listening" && asgSettings.disableListeningTimer);

  const childId = crypto.randomUUID();
  const expiresAt = timerDisabled
    ? null
    : startedAt + compTest.durationSeconds * 1000;

  await dbInstance.insert(examAttempts).values({
    id: childId,
    assignmentId,
    testId: compTest.id,
    studentId,
    parentAttemptId,
    attemptNo,
    status: "in_progress",
    startedAt,
    expiresAt,
    clientSessionId,
    isDemo: compTest.isDemo,
    createdAt: startedAt,
    updatedAt: startedAt,
  });

  await initModuleSubmissions(
    childId,
    compTest.id,
    compTest.module,
    startedAt,
    dbInstance
  );

  return childId;
}

export async function startNextMockComponent(
  parentAttemptId: string,
  studentId: string,
  now = Date.now(),
  dbInstance: DB = db
): Promise<
  | { ok: true; childAttemptId: string }
  | { ok: false; error: string; statusCode: number }
> {
  const parent = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, parentAttemptId))
    .get();

  if (!parent || parent.studentId !== studentId) {
    return { ok: false, error: "Not found", statusCode: 404 };
  }

  const components = await dbInstance
    .select()
    .from(fullMockComponents)
    .where(eq(fullMockComponents.fullMockTestId, parent.testId))
    .orderBy(asc(fullMockComponents.orderIndex));

  const children = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.parentAttemptId, parent.id))
    .orderBy(asc(examAttempts.createdAt));

  // Ensure any in-progress child is checked for expiry first
  for (const ch of children) {
    if (ch.status === "in_progress") {
      await finalizeIfExpired(ch.id, now, dbInstance);
    }
  }

  const refreshedChildren = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.parentAttemptId, parent.id))
    .orderBy(asc(examAttempts.createdAt));

  const activeChild = refreshedChildren.find((c) => c.status === "in_progress");
  if (activeChild) {
    return { ok: true, childAttemptId: activeChild.id };
  }

  const startedTestIds = new Set(refreshedChildren.map((c) => c.testId));
  const nextIdx = components.findIndex(
    (c) => !startedTestIds.has(c.componentTestId)
  );
  if (nextIdx === -1 || nextIdx >= components.length) {
    return { ok: false, error: "All mock components are completed", statusCode: 400 };
  }

  // Enforce break duration from previous component
  const prevComp = nextIdx > 0 ? components[nextIdx - 1] : undefined;
  const prevAttempt = prevComp
    ? refreshedChildren.find((c) => c.testId === prevComp.componentTestId)
    : undefined;
  if (prevComp && prevComp.breakSecondsAfter > 0 && prevAttempt?.submittedAt) {
    const breakEndsAt =
      prevAttempt.submittedAt + prevComp.breakSecondsAfter * 1000;
    if (now < breakEndsAt) {
      return {
        ok: false,
        error: "Break period has not finished yet",
        statusCode: 400,
      };
    }
  }

  // Only enforce a backdated deadline if explicitly configured on the assignment
  const asg = await dbInstance
    .select({ settingsJson: testAssignments.settingsJson })
    .from(testAssignments)
    .where(eq(testAssignments.id, parent.assignmentId))
    .get();
  const asgSettings = parseAssignmentSettings(asg?.settingsJson);
  const enforceDeadline = Boolean(asgSettings.enforceComponentDeadline);

  const effectiveStart =
    enforceDeadline &&
    parent.nextComponentDeadline &&
    now > parent.nextComponentDeadline
      ? parent.nextComponentDeadline
      : now;

  const childId = await createChildAttempt(
    parent.id,
    parent.assignmentId,
    studentId,
    components[nextIdx].componentTestId,
    parent.attemptNo,
    parent.clientSessionId,
    effectiveStart,
    dbInstance
  );

  await dbInstance
    .update(examAttempts)
    .set({
      currentComponentIndex: nextIdx,
      nextComponentDeadline: null,
      updatedAt: now,
    })
    .where(eq(examAttempts.id, parent.id));

  if (enforceDeadline) {
    await finalizeIfExpired(childId, now, dbInstance);
  }

  return { ok: true, childAttemptId: childId };
}

export async function finalizeIfExpired(
  attemptId: string,
  now = Date.now(),
  dbInstance: DB = db
) {
  const attempt = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, attemptId))
    .get();
  if (!attempt) return null;

  if (attempt.status === "in_progress" && attempt.expiresAt && now >= attempt.expiresAt) {
    await submitAttemptCore(
      attempt.id,
      { reason: "timeout", auto: true, now },
      dbInstance
    );
    return dbInstance
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attemptId))
      .get();
  }

  // Also check active children if this is a full mock parent
  const test = await dbInstance
    .select({ module: tests.module })
    .from(tests)
    .where(eq(tests.id, attempt.testId))
    .get();
  if (test?.module === "full_mock") {
    const children = await dbInstance
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.parentAttemptId, attempt.id));
    for (const ch of children) {
      if (ch.status === "in_progress" && ch.expiresAt && now >= ch.expiresAt) {
        await submitAttemptCore(
          ch.id,
          { reason: "timeout", auto: true, now },
          dbInstance
        );
      }
    }
  }

  return attempt;
}

export async function finalizeExpiredForStudent(
  studentId: string,
  now = Date.now(),
  dbInstance: DB = db
) {
  const expired = await dbInstance
    .select({ id: examAttempts.id })
    .from(examAttempts)
    .where(
      and(
        eq(examAttempts.studentId, studentId),
        eq(examAttempts.status, "in_progress"),
        lte(examAttempts.expiresAt, now)
      )
    );
  for (const row of expired) {
    try {
      await finalizeIfExpired(row.id, now, dbInstance);
    } catch (err) {
      console.error("[exam] failed to finalize expired attempt", row.id, err);
    }
  }
}

export async function finalizeAllExpired(
  now = Date.now(),
  dbInstance: DB = db
): Promise<number> {
  const expired = await dbInstance
    .select({ id: examAttempts.id })
    .from(examAttempts)
    .where(
      and(
        eq(examAttempts.status, "in_progress"),
        lte(examAttempts.expiresAt, now)
      )
    );
  let processed = 0;
  for (const row of expired) {
    try {
      await finalizeIfExpired(row.id, now, dbInstance);
      processed += 1;
    } catch (err) {
      // One broken attempt must not abort the whole sweep.
      console.error("[exam] failed to finalize expired attempt", row.id, err);
    }
  }
  return processed;
}

export async function serializeExamState(
  attemptId: string,
  studentId: string,
  now = Date.now(),
  dbInstance: DB = db
) {
  let attempt = await finalizeIfExpired(attemptId, now, dbInstance);
  if (!attempt || attempt.studentId !== studentId) {
    return null;
  }

  const test = await dbInstance
    .select()
    .from(tests)
    .where(eq(tests.id, attempt.testId))
    .get();
  if (!test) return null;

  const student = await dbInstance
    .select({ id: users.id, fullName: users.fullName, loginId: users.loginId })
    .from(users)
    .where(eq(users.id, studentId))
    .get();

  // Handle Full Mock Hub
  if (test.module === "full_mock") {
    const components = await dbInstance
      .select()
      .from(fullMockComponents)
      .where(eq(fullMockComponents.fullMockTestId, test.id))
      .orderBy(asc(fullMockComponents.orderIndex));

    const compTests =
      components.length > 0
        ? await dbInstance
            .select()
            .from(tests)
            .where(
              inArray(
                tests.id,
                components.map((c) => c.componentTestId)
              )
            )
        : [];
    const compTestMap = new Map(compTests.map((t) => [t.id, t]));

    const children = await dbInstance
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.parentAttemptId, attempt.id));
    const childMap = new Map(children.map((c) => [c.testId, c]));

    const childIds = children.map((c) => c.id);
    const publishedAssessments =
      childIds.length > 0
        ? await dbInstance
            .select()
            .from(assessmentResults)
            .where(
              and(
                inArray(assessmentResults.attemptId, childIds),
                eq(assessmentResults.status, "published")
              )
            )
        : [];
    const pubMap = new Map(
      publishedAssessments.map((a) => [a.attemptId, a])
    );

    attempt =
      (await dbInstance
        .select()
        .from(examAttempts)
        .where(eq(examAttempts.id, attemptId))
        .get()) ?? attempt;

    return {
      mode: "full_mock" as const,
      serverNow: now,
      student: student ?? null,
      attempt,
      test: {
        ...test,
        module: "full_mock" as const,
      },
      components: components.map((c) => {
        const ct = compTestMap.get(c.componentTestId);
        const child = childMap.get(c.componentTestId) ?? null;
        const pub = child ? pubMap.get(child.id) : null;
        return {
          orderIndex: c.orderIndex,
          breakSecondsAfter: c.breakSecondsAfter,
          test: ct ?? null,
          attempt: child,
          publishedBand: pub?.band ?? null,
        };
      }),
    };
  }

  const sections = await dbInstance
    .select()
    .from(testSections)
    .where(eq(testSections.testId, test.id))
    .orderBy(asc(testSections.orderIndex));

  const sectionIds = sections.map((s) => s.id);
  const passages =
    sectionIds.length > 0
      ? await dbInstance
          .select()
          .from(readingPassages)
          .where(inArray(readingPassages.sectionId, sectionIds))
      : [];

  const groupsRows =
    sectionIds.length > 0
      ? await dbInstance
          .select()
          .from(questionGroups)
          .where(inArray(questionGroups.sectionId, sectionIds))
          .orderBy(asc(questionGroups.orderIndex))
      : [];

  // Intentionally NEVER select answerKeys here!
  const questionRows = await dbInstance
    .select({
      id: questions.id,
      sectionId: questions.sectionId,
      groupId: questions.groupId,
      number: questions.number,
      type: questions.type,
      prompt: questions.prompt,
      metadataJson: questions.metadataJson,
    })
    .from(questions)
    .where(eq(questions.testId, test.id))
    .orderBy(asc(questions.number));

  const qIds = questionRows.map((q) => q.id);
  const gIds = groupsRows.map((g) => g.id);

  const optionsRows =
    qIds.length > 0 || gIds.length > 0
      ? await dbInstance
          .select()
          .from(questionOptions)
          .orderBy(asc(questionOptions.orderIndex))
      : [];
  const relevantOptions = optionsRows.filter(
    (o) =>
      (o.questionId && qIds.includes(o.questionId)) ||
      (o.groupId && gIds.includes(o.groupId))
  );

  const answersRows = await dbInstance
    .select({
      questionId: studentAnswers.questionId,
      answerJson: studentAnswers.answerJson,
      flagged: studentAnswers.flagged,
      clientSeq: studentAnswers.clientSeq,
    })
    .from(studentAnswers)
    .where(eq(studentAnswers.attemptId, attempt.id));

  const annotationRows = await dbInstance
    .select()
    .from(attemptAnnotations)
    .where(eq(attemptAnnotations.attemptId, attempt.id));

  const writingRows =
    test.module === "writing"
      ? await dbInstance
          .select()
          .from(writingSubmissions)
          .where(eq(writingSubmissions.attemptId, attempt.id))
          .orderBy(asc(writingSubmissions.taskNumber))
      : [];

  let speakingSlots: Array<{
    sectionId: string;
    questionIndex: number;
    fileId: string;
    durationMs: number | null;
    uploadStatus: string;
  }> = [];

  if (test.module === "speaking") {
    const spSub = await dbInstance
      .select()
      .from(speakingSubmissions)
      .where(eq(speakingSubmissions.attemptId, attempt.id))
      .get();
    if (spSub) {
      speakingSlots = await dbInstance
        .select({
          sectionId: audioRecordings.sectionId,
          questionIndex: audioRecordings.questionIndex,
          fileId: audioRecordings.fileId,
          durationMs: audioRecordings.durationMs,
          uploadStatus: audioRecordings.uploadStatus,
        })
        .from(audioRecordings)
        .where(eq(audioRecordings.submissionId, spSub.id));
    }
  }

  // Log resume event if in_progress and already has saved work
  if (
    attempt.status === "in_progress" &&
    (answersRows.length > 0 ||
      writingRows.some((w) => w.responseText.trim().length > 0) ||
      speakingSlots.length > 0)
  ) {
    await dbInstance.insert(attemptEvents).values({
      id: crypto.randomUUID(),
      attemptId: attempt.id,
      type: "resume",
      metaJson: JSON.stringify({ answersCount: answersRows.length }),
      createdAt: now,
    });
  }

  const audioElapsedMs = attempt.audioStartedAt
    ? Math.max(0, now - attempt.audioStartedAt)
    : null;

  const assignmentRow = attempt.assignmentId
    ? await dbInstance
        .select({ settingsJson: testAssignments.settingsJson })
        .from(testAssignments)
        .where(eq(testAssignments.id, attempt.assignmentId))
        .get()
    : undefined;
  const isPracticeMode =
    parseAssignmentSettings(assignmentRow?.settingsJson).practiceMode === true;

  const stripSecretExplanation = (rawMeta: string | null | undefined): string => {
    if (!rawMeta || rawMeta === "{}") return "{}";
    try {
      const parsed = JSON.parse(rawMeta) as Record<string, unknown>;
      if ("explanation" in parsed) {
        delete parsed.explanation;
        return JSON.stringify(parsed);
      }
      return rawMeta;
    } catch {
      return "{}";
    }
  };

  const stripSectionTranscript = (rawContent: string | null | undefined): string => {
    if (!rawContent || rawContent === "{}") return "{}";
    try {
      const parsed = JSON.parse(rawContent) as Record<string, unknown>;
      if ("transcript" in parsed) {
        delete parsed.transcript;
        return JSON.stringify(parsed);
      }
      return rawContent;
    } catch {
      return "{}";
    }
  };

  return {
    mode: test.module as "listening" | "reading" | "writing" | "speaking",
    serverNow: now,
    audioElapsedMs,
    practiceMode: isPracticeMode,
    student: student ?? null,
    attempt: {
      id: attempt.id,
      testId: attempt.testId,
      parentAttemptId: attempt.parentAttemptId,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt,
      audioStartedAt: attempt.audioStartedAt,
      rawScore: attempt.status === "in_progress" ? null : attempt.rawScore,
      bandScore: attempt.status === "in_progress" ? null : attempt.bandScore,
    },
    test: {
      id: test.id,
      title: test.title,
      module: test.module,
      readingVariant: test.readingVariant,
      description: test.description,
      durationSeconds:
        attempt.expiresAt && attempt.startedAt
          ? Math.max(60, Math.round((attempt.expiresAt - attempt.startedAt) / 1000))
          : test.durationSeconds,
      settingsJson: test.settingsJson,
    },
    sections: sections.map((sec) => {
      const passage = passages.find((p) => p.sectionId === sec.id) ?? null;
      const groupsForSec = groupsRows
        .filter((g) => g.sectionId === sec.id)
        .map((g) => ({
          ...g,
          options: relevantOptions.filter((o) => o.groupId === g.id),
          questions: questionRows
            .filter((q) => q.groupId === g.id)
            .map((q) => ({
              ...q,
              metadataJson: stripSecretExplanation(q.metadataJson),
              options: relevantOptions.filter((o) => o.questionId === q.id),
            })),
        }));
      return {
        ...sec,
        contentJson: stripSectionTranscript(sec.contentJson),
        passage,
        questionGroups: groupsForSec,
      };
    }),
    answers: answersRows.map((a) => ({
      questionId: a.questionId,
      answer: safeJsonParse(a.answerJson, null),
      flagged: a.flagged,
      clientSeq: a.clientSeq,
    })),
    annotations: annotationRows.map((an) => ({
      sectionId: an.sectionId,
      highlights: safeJsonParse(an.highlightsJson, []),
      notes: safeJsonParse(an.notesJson, []),
    })),
    writingSubmissions: writingRows,
    speakingRecordings: speakingSlots,
  };
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function saveAnswersBatch(
  attemptId: string,
  studentId: string,
  payload: {
    clientSessionId?: string | null;
    answers?: Array<{
      questionId: string;
      answer?: unknown;
      flagged?: boolean;
      clientSeq: number;
    }>;
    writingTasks?: Array<{
      sectionId: string;
      taskNumber: number;
      responseText: string;
    }>;
    annotations?: Array<{
      sectionId: string;
      highlights: unknown[];
      notes: unknown[];
    }>;
    now?: number;
  },
  dbInstance: DB = db
): Promise<
  | { ok: true; savedAt: number }
  | { ok: false; error: string; statusCode: number }
> {
  const now = payload.now ?? Date.now();
  const attempt = await finalizeIfExpired(attemptId, now, dbInstance);

  if (!attempt || attempt.studentId !== studentId) {
    return { ok: false, error: "Not found", statusCode: 404 };
  }
  if (attempt.status !== "in_progress") {
    return { ok: false, error: "Attempt already submitted", statusCode: 409 };
  }
  if (attempt.expiresAt && now > attempt.expiresAt + 5000) {
    return { ok: false, error: "Attempt expired", statusCode: 409 };
  }

  if (
    payload.clientSessionId &&
    attempt.clientSessionId &&
    payload.clientSessionId !== attempt.clientSessionId
  ) {
    await dbInstance.insert(attemptEvents).values({
      id: crypto.randomUUID(),
      attemptId: attempt.id,
      type: "device_change",
      metaJson: JSON.stringify({
        prev: attempt.clientSessionId,
        next: payload.clientSessionId,
      }),
      createdAt: now,
    });
    await dbInstance
      .update(examAttempts)
      .set({ clientSessionId: payload.clientSessionId, updatedAt: now })
      .where(eq(examAttempts.id, attempt.id));
  } else if (payload.clientSessionId && !attempt.clientSessionId) {
    await dbInstance
      .update(examAttempts)
      .set({ clientSessionId: payload.clientSessionId, updatedAt: now })
      .where(eq(examAttempts.id, attempt.id));
  }

  if (payload.answers && payload.answers.length > 0) {
    const validQRows = await dbInstance
      .select({ id: questions.id })
      .from(questions)
      .where(eq(questions.testId, attempt.testId));
    const validQuestionIds = new Set(validQRows.map((q) => q.id));

    for (const item of payload.answers) {
      if (!validQuestionIds.has(item.questionId)) {
        return {
          ok: false,
          error: "Invalid questionId for this exam attempt",
          statusCode: 400,
        };
      }
    }
  }

  if (
    (payload.writingTasks && payload.writingTasks.length > 0) ||
    (payload.annotations && payload.annotations.length > 0)
  ) {
    const validSecRows = await dbInstance
      .select({ id: testSections.id })
      .from(testSections)
      .where(eq(testSections.testId, attempt.testId));
    const validSectionIds = new Set(validSecRows.map((s) => s.id));

    for (const wt of payload.writingTasks ?? []) {
      if (!validSectionIds.has(wt.sectionId)) {
        return {
          ok: false,
          error: "Invalid sectionId for this exam attempt",
          statusCode: 400,
        };
      }
    }
    for (const an of payload.annotations ?? []) {
      if (!validSectionIds.has(an.sectionId)) {
        return {
          ok: false,
          error: "Invalid sectionId for this exam attempt",
          statusCode: 400,
        };
      }
    }
  }

  if (payload.answers && payload.answers.length > 0) {
    for (const item of payload.answers) {
      const existing = await dbInstance
        .select()
        .from(studentAnswers)
        .where(
          and(
            eq(studentAnswers.attemptId, attempt.id),
            eq(studentAnswers.questionId, item.questionId)
          )
        )
        .get();

      if (existing && item.clientSeq <= existing.clientSeq) {
        continue; // Monotonic client_seq guard
      }

      if (existing) {
        await dbInstance
          .update(studentAnswers)
          .set({
            answerJson: JSON.stringify(item.answer ?? null),
            flagged: item.flagged ?? existing.flagged,
            clientSeq: item.clientSeq,
            updatedAt: now,
          })
          .where(eq(studentAnswers.id, existing.id));
      } else {
        await dbInstance.insert(studentAnswers).values({
          id: crypto.randomUUID(),
          attemptId: attempt.id,
          questionId: item.questionId,
          answerJson: JSON.stringify(item.answer ?? null),
          flagged: item.flagged ?? false,
          clientSeq: item.clientSeq,
          isCorrect: null,
          updatedAt: now,
        });
      }
    }
  }

  if (payload.writingTasks && payload.writingTasks.length > 0) {
    for (const wt of payload.writingTasks) {
      const wc = countWords(wt.responseText);
      const existing = await dbInstance
        .select()
        .from(writingSubmissions)
        .where(
          and(
            eq(writingSubmissions.attemptId, attempt.id),
            eq(writingSubmissions.taskNumber, wt.taskNumber)
          )
        )
        .get();

      if (existing) {
        await dbInstance
          .update(writingSubmissions)
          .set({
            responseText: wt.responseText,
            wordCount: wc,
            updatedAt: now,
          })
          .where(eq(writingSubmissions.id, existing.id));
      } else {
        await dbInstance.insert(writingSubmissions).values({
          id: crypto.randomUUID(),
          attemptId: attempt.id,
          sectionId: wt.sectionId,
          taskNumber: wt.taskNumber,
          responseText: wt.responseText,
          wordCount: wc,
          updatedAt: now,
        });
      }
    }
  }

  if (payload.annotations && payload.annotations.length > 0) {
    for (const an of payload.annotations) {
      const existing = await dbInstance
        .select()
        .from(attemptAnnotations)
        .where(
          and(
            eq(attemptAnnotations.attemptId, attempt.id),
            eq(attemptAnnotations.sectionId, an.sectionId)
          )
        )
        .get();
      if (existing) {
        await dbInstance
          .update(attemptAnnotations)
          .set({
            highlightsJson: JSON.stringify(an.highlights),
            notesJson: JSON.stringify(an.notes),
            updatedAt: now,
          })
          .where(eq(attemptAnnotations.id, existing.id));
      } else {
        await dbInstance.insert(attemptAnnotations).values({
          id: crypto.randomUUID(),
          attemptId: attempt.id,
          sectionId: an.sectionId,
          highlightsJson: JSON.stringify(an.highlights),
          notesJson: JSON.stringify(an.notes),
          updatedAt: now,
        });
      }
    }
  }

  return { ok: true, savedAt: now };
}

export async function submitAttemptCore(
  attemptId: string,
  opts: {
    studentId?: string;
    reason?: string;
    auto?: boolean;
    now?: number;
    skipPdfGeneration?: boolean;
  } = {},
  dbInstance: DB = db
): Promise<
  | {
      ok: true;
      attempt: typeof examAttempts.$inferSelect;
      alreadySubmitted: boolean;
    }
  | { ok: false; error: string; statusCode: number }
> {
  const now = opts.now ?? Date.now();
  const attempt = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, attemptId))
    .get();

  if (!attempt) {
    return { ok: false, error: "Not found", statusCode: 404 };
  }
  if (opts.studentId && attempt.studentId !== opts.studentId) {
    return { ok: false, error: "Forbidden", statusCode: 403 };
  }
  if (attempt.status !== "in_progress") {
    // Grading runs after the status compare-and-set, so a failure there (PDF
    // render, transient DB error) leaves a submitted attempt without a score.
    // Repair that on the next submit call instead of returning a dead attempt.
    if (
      attempt.rawScore === null &&
      (attempt.status === "submitted" || attempt.status === "auto_submitted")
    ) {
      const retryTest = await dbInstance
        .select()
        .from(tests)
        .where(eq(tests.id, attempt.testId))
        .get();
      if (
        retryTest &&
        (retryTest.module === "listening" || retryTest.module === "reading")
      ) {
        await gradeObjectiveAttempt(attempt.id, retryTest, now, dbInstance).catch(
          (err) => {
            console.error("[exam] regrade failed", attempt.id, err);
          }
        );
        const repaired = await dbInstance
          .select()
          .from(examAttempts)
          .where(eq(examAttempts.id, attempt.id))
          .get();
        return { ok: true, attempt: repaired ?? attempt, alreadySubmitted: true };
      }
    }
    return { ok: true, attempt, alreadySubmitted: true };
  }

  const test = await dbInstance
    .select()
    .from(tests)
    .where(eq(tests.id, attempt.testId))
    .get();
  if (!test) {
    return { ok: false, error: "Test not found", statusCode: 404 };
  }

  const nextStatus =
    test.module === "writing" || test.module === "speaking"
      ? "awaiting_review"
      : opts.auto
        ? "auto_submitted"
        : "submitted";

  // Atomic compare-and-set to prevent duplicate submissions
  const cas = await dbInstance
    .update(examAttempts)
    .set({
      status: nextStatus,
      submittedAt: now,
      submitReason: opts.reason || (opts.auto ? "timeout" : "student_submit"),
      updatedAt: now,
    })
    .where(
      and(
        eq(examAttempts.id, attempt.id),
        eq(examAttempts.status, "in_progress")
      )
    )
    .returning();

  if (cas.length === 0) {
    const existing = await dbInstance
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attempt.id))
      .get();
    return { ok: true, attempt: existing!, alreadySubmitted: true };
  }

  try {
    if (test.module === "listening" || test.module === "reading") {
      await gradeObjectiveAttempt(attempt.id, test, now, dbInstance);
    } else if (test.module === "writing") {
      await finalizeWritingAttempt(
        attempt.id,
        attempt.studentId,
        test,
        now,
        Boolean(opts.skipPdfGeneration),
        dbInstance
      );
    } else if (test.module === "speaking") {
      await finalizeSpeakingAttempt(
        attempt.id,
        attempt.studentId,
        test,
        now,
        dbInstance
      );
    }

    if (attempt.parentAttemptId) {
      await recomputeFullMockParent(attempt.parentAttemptId, now, dbInstance);
    }
  } catch (err) {
    // The submission itself is committed; never fail the request because a
    // downstream grading/PDF step threw. The attempt can be re-graded later.
    console.error("[exam] post-submit processing failed", attempt.id, err);
  }

  const finalRow = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, attempt.id))
    .get();

  return { ok: true, attempt: finalRow!, alreadySubmitted: false };
}

async function gradeObjectiveAttempt(
  attemptId: string,
  test: typeof tests.$inferSelect,
  now: number,
  dbInstance: DB
) {
  const qRows = await dbInstance
    .select()
    .from(questions)
    .where(eq(questions.testId, test.id))
    .orderBy(asc(questions.number));

  const qIds = qRows.map((q) => q.id);
  const gIds = Array.from(new Set(qRows.map((q) => q.groupId)));

  const groupRows =
    gIds.length > 0
      ? await dbInstance
          .select()
          .from(questionGroups)
          .where(inArray(questionGroups.id, gIds))
      : [];
  const groupMap = new Map(groupRows.map((g) => [g.id, g]));

  const keyRows =
    qIds.length > 0
      ? await dbInstance
          .select()
          .from(answerKeys)
          .where(inArray(answerKeys.questionId, qIds))
      : [];
  const keyMap = new Map(keyRows.map((k) => [k.questionId, k]));

  const ansRows = await dbInstance
    .select()
    .from(studentAnswers)
    .where(eq(studentAnswers.attemptId, attemptId));
  const ansMap = new Map(ansRows.map((a) => [a.questionId, a]));

  let rawScore = 0;

  // Group mcq_multi questions together
  const processedGroupIds = new Set<string>();

  for (const q of qRows) {
    const grp = groupMap.get(q.groupId);
    if (grp?.type === "mcq_multi") {
      if (processedGroupIds.has(grp.id)) continue;
      processedGroupIds.add(grp.id);

      const groupQs = qRows.filter((item) => item.groupId === grp.id);
      const correctSet = groupQs.flatMap((gq) => {
        const k = keyMap.get(gq.id);
        return k ? safeJsonParse<string[]>(k.acceptedJson, []) : [];
      });

      // Collect selected letters from the group (either array on first question or individual answers)
      const selected: string[] = [];
      for (const gq of groupQs) {
        const ans = ansMap.get(gq.id);
        if (!ans) continue;
        const parsed = safeJsonParse<unknown>(ans.answerJson, null);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === "string") selected.push(item);
          }
        } else if (typeof parsed === "string" && parsed.trim()) {
          selected.push(parsed);
        }
      }

      const { score, perQuestionCorrect } = scoreMcqMultiGroup(
        selected,
        correctSet,
        groupQs.length
      );
      rawScore += score;

      // Deduplicate selected display values preserving order
      const seenNorm = new Set<string>();
      const uniqueSelectedDisplay: string[] = [];
      for (const s of selected) {
        const trimmed = s.trim();
        const key = trimmed.toLowerCase();
        if (trimmed && !seenNorm.has(key)) {
          seenNorm.add(key);
          uniqueSelectedDisplay.push(trimmed);
        }
      }

      for (let i = 0; i < groupQs.length; i++) {
        const gq = groupQs[i];
        const existingAns = ansMap.get(gq.id);
        const correct = perQuestionCorrect[i] ?? false;
        if (existingAns) {
          const parsedExisting = safeJsonParse<unknown>(existingAns.answerJson, null);
          const isEmpty =
            parsedExisting === null ||
            parsedExisting === "" ||
            (Array.isArray(parsedExisting) && parsedExisting.length === 0);
          await dbInstance
            .update(studentAnswers)
            .set({
              isCorrect: correct,
              ...(isEmpty && uniqueSelectedDisplay.length > 0
                ? { answerJson: JSON.stringify(uniqueSelectedDisplay) }
                : {}),
              updatedAt: now,
            })
            .where(eq(studentAnswers.id, existingAns.id));
        } else {
          await dbInstance.insert(studentAnswers).values({
            id: crypto.randomUUID(),
            attemptId,
            questionId: gq.id,
            answerJson: JSON.stringify(
              uniqueSelectedDisplay.length > 0 ? uniqueSelectedDisplay : null
            ),
            flagged: false,
            clientSeq: 0,
            isCorrect: correct,
            updatedAt: now,
          });
        }
      }
      continue;
    }

    const key = keyMap.get(q.id);
    const ans = ansMap.get(q.id);
    const parsedAns = ans ? safeJsonParse<unknown>(ans.answerJson, null) : null;
    const accepted = key ? safeJsonParse<string[]>(key.acceptedJson, []) : [];
    const correct = key
      ? checkObjectiveAnswer(parsedAns, {
          accepted,
          matchMode: key.matchMode,
        })
      : false;

    if (correct) rawScore++;
    if (ans) {
      await dbInstance
        .update(studentAnswers)
        .set({ isCorrect: correct })
        .where(eq(studentAnswers.id, ans.id));
    }
  }

  // Band table resolution
  const tableModule =
    test.module === "listening"
      ? "listening"
      : test.readingVariant === "general_training"
        ? "reading_general"
        : "reading_academic";

  const table = test.bandTableId
    ? await dbInstance
        .select()
        .from(bandTables)
        .where(eq(bandTables.id, test.bandTableId))
        .get()
    : await dbInstance
        .select()
        .from(bandTables)
        .where(
          and(
            eq(bandTables.module, tableModule),
            eq(bandTables.isDefault, true)
          )
        )
        .get();

  let bandScore = 0;
  if (table) {
    const rows = await dbInstance
      .select()
      .from(bandTableRows)
      .where(eq(bandTableRows.tableId, table.id));
    bandScore = lookupBand(rawScore, rows);
  }

  await dbInstance
    .update(examAttempts)
    .set({
      rawScore,
      bandScore,
      bandTableIdUsed: table?.id ?? null,
      updatedAt: now,
    })
    .where(eq(examAttempts.id, attemptId));
}

async function finalizeWritingAttempt(
  attemptId: string,
  studentId: string,
  test: typeof tests.$inferSelect,
  now: number,
  skipPdfGeneration: boolean,
  dbInstance: DB
) {
  const sections = await dbInstance
    .select()
    .from(testSections)
    .where(eq(testSections.testId, test.id))
    .orderBy(asc(testSections.orderIndex));

  const subs = await dbInstance
    .select()
    .from(writingSubmissions)
    .where(eq(writingSubmissions.attemptId, attemptId))
    .orderBy(asc(writingSubmissions.taskNumber));

  const student = await dbInstance
    .select()
    .from(users)
    .where(eq(users.id, studentId))
    .get();

  const stuGroups = await dbInstance
    .select({ groupId: groupStudents.groupId, groupName: groups.name })
    .from(groupStudents)
    .innerJoin(groups, eq(groupStudents.groupId, groups.id))
    .where(eq(groupStudents.studentId, studentId));

  const tRows =
    stuGroups.length > 0
      ? await dbInstance
          .select({ fullName: users.fullName })
          .from(groupTeachers)
          .innerJoin(users, eq(groupTeachers.teacherId, users.id))
          .where(
            inArray(
              groupTeachers.groupId,
              stuGroups.map((g) => g.groupId)
            )
          )
      : [];

  let pdfFileId: string | null = null;
  if (!skipPdfGeneration) {
    try {
      const tz = await getSetting("timezone", dbInstance);
      const pdfBuf = await generateWritingPdfBuffer({
        studentId: student?.loginId ?? studentId,
        studentName: student?.fullName ?? "Student",
        groupName: stuGroups.map((g) => g.groupName).join(", ") || "—",
        teacherNames:
          Array.from(new Set(tRows.map((t) => t.fullName))).join(", ") || "—",
        examTitle: test.title,
        submittedAtFormatted: formatDateTime(now, "en", tz),
        tasks: sections.map((sec, idx) => {
          const sub = subs.find((s) => s.taskNumber === idx + 1);
          const content = safeJsonParse<{ prompt?: string }>(
            sec.contentJson,
            {}
          );
          return {
            taskNumber: idx + 1,
            title: sec.title,
            prompt: content.prompt || sec.instructions || "",
            responseText: sub?.responseText ?? "",
            wordCount: sub?.wordCount ?? 0,
            minWords: sec.minWords ?? (idx === 0 ? 150 : 250),
          };
        }),
      });

      const storage = getStorage();
      const key = `writing-pdfs/${attemptId}.pdf`;
      const putRes = await storage.put(key, pdfBuf, {
        contentType: "application/pdf",
      });

      pdfFileId = crypto.randomUUID();
      await dbInstance.insert(files).values({
        id: pdfFileId,
        storageKey: key,
        originalName: `${student?.loginId ?? "writing"}-${attemptId.slice(0, 8)}.pdf`,
        mime: "application/pdf",
        size: putRes.size,
        sha256: putRes.sha256,
        kind: "writing_pdf",
        ownerUserId: studentId,
        testId: test.id,
        createdAt: now,
      });
    } catch (err) {
      console.warn(
        `[exam] Writing PDF generation failed for attempt ${attemptId}:`,
        err
      );
      pdfFileId = null;
    }
  }

  await dbInstance
    .update(writingSubmissions)
    .set({
      submittedAt: now,
      pdfFileId: pdfFileId ?? undefined,
      updatedAt: now,
    })
    .where(eq(writingSubmissions.attemptId, attemptId));

  await dbInstance
    .insert(assessmentResults)
    .values({
      id: crypto.randomUUID(),
      attemptId,
      module: "writing",
      status: "draft",
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  await notifyStudentTeachers(
    studentId,
    {
      type: "writing_submitted",
      titleKey: "notifications.writing_submitted",
      params: {
        studentName: student?.fullName ?? "Student",
        testTitle: test.title,
      },
      link: `/teacher/submissions/${attemptId}`,
      dedupePrefix: `writing_sub_${attemptId}`,
      now,
    },
    dbInstance
  );
}

async function finalizeSpeakingAttempt(
  attemptId: string,
  studentId: string,
  test: typeof tests.$inferSelect,
  now: number,
  dbInstance: DB
) {
  await dbInstance
    .update(speakingSubmissions)
    .set({ status: "submitted", submittedAt: now })
    .where(eq(speakingSubmissions.attemptId, attemptId));

  await dbInstance
    .insert(assessmentResults)
    .values({
      id: crypto.randomUUID(),
      attemptId,
      module: "speaking",
      status: "draft",
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  const student = await dbInstance
    .select({ fullName: users.fullName })
    .from(users)
    .where(eq(users.id, studentId))
    .get();

  await notifyStudentTeachers(
    studentId,
    {
      type: "speaking_submitted",
      titleKey: "notifications.speaking_submitted",
      params: {
        studentName: student?.fullName ?? "Student",
        testTitle: test.title,
      },
      link: `/teacher/submissions/${attemptId}`,
      dedupePrefix: `speaking_sub_${attemptId}`,
      now,
    },
    dbInstance
  );
}

export async function recomputeFullMockParent(
  parentAttemptId: string,
  now = Date.now(),
  dbInstance: DB = db
) {
  const parent = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, parentAttemptId))
    .get();
  if (!parent) return;

  const components = await dbInstance
    .select()
    .from(fullMockComponents)
    .where(eq(fullMockComponents.fullMockTestId, parent.testId))
    .orderBy(asc(fullMockComponents.orderIndex));

  const children = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.parentAttemptId, parent.id))
    .orderBy(asc(examAttempts.createdAt));

  const compTests =
    components.length > 0
      ? await dbInstance
          .select()
          .from(tests)
          .where(
            inArray(
              tests.id,
              components.map((c) => c.componentTestId)
            )
          )
      : [];
  const compTestMap = new Map(compTests.map((t) => [t.id, t]));

  const childIds = children.map((c) => c.id);
  const pubAssessments =
    childIds.length > 0
      ? await dbInstance
          .select()
          .from(assessmentResults)
          .where(
            and(
              inArray(assessmentResults.attemptId, childIds),
              eq(assessmentResults.status, "published")
            )
          )
      : [];
  const pubMap = new Map(pubAssessments.map((a) => [a.attemptId, a]));

  let lBand: number | null = null;
  let rBand: number | null = null;
  let wBand: number | null = null;
  let sBand: number | null = null;
  let allComponentsFinished =
    components.length > 0 && children.length >= components.length;

  const hasSpeakingComponent = components.some(
    (c) => compTestMap.get(c.componentTestId)?.module === "speaking"
  );

  let lastFinishedCompIdx = -1;
  let lastFinishedChild: (typeof children)[number] | null = null;

  for (let i = 0; i < components.length; i++) {
    const c = components[i];
    const ch = children.find((item) => item.testId === c.componentTestId);
    const ct = compTestMap.get(c.componentTestId);
    if (!ch || !ct || ch.status === "in_progress") {
      allComponentsFinished = false;
      continue;
    }
    lastFinishedCompIdx = i;
    lastFinishedChild = ch;
    if (ct.module === "listening") lBand = ch.bandScore;
    if (ct.module === "reading") rBand = ch.bandScore;
    if (ct.module === "writing") wBand = pubMap.get(ch.id)?.band ?? null;
    if (ct.module === "speaking") sBand = pubMap.get(ch.id)?.band ?? null;
  }

  const overallBand = allComponentsFinished
    ? calculateOverallBand(
        {
          listening: lBand,
          reading: rBand,
          writing: wBand,
          speaking: sBand,
        },
        { includeSpeaking: hasSpeakingComponent }
      )
    : null;

  // Only set nextComponentDeadline when explicitly configured on the assignment
  const asg = await dbInstance
    .select({ settingsJson: testAssignments.settingsJson })
    .from(testAssignments)
    .where(eq(testAssignments.id, parent.assignmentId))
    .get();
  const asgSettings = parseAssignmentSettings(asg?.settingsJson);

  let nextDeadline: number | null = null;
  if (
    !allComponentsFinished &&
    asgSettings.enforceComponentDeadline &&
    lastFinishedCompIdx >= 0 &&
    lastFinishedCompIdx < components.length - 1 &&
    lastFinishedChild?.submittedAt
  ) {
    const breakMs =
      (components[lastFinishedCompIdx]?.breakSecondsAfter ?? 0) * 1000;
    const graceMs = (asgSettings.nextComponentGraceSeconds ?? 600) * 1000;
    nextDeadline = lastFinishedChild.submittedAt + breakMs + graceMs;
  }

  const nextStatus = !allComponentsFinished
    ? "in_progress"
    : overallBand !== null
      ? "completed"
      : "partially_graded";

  await dbInstance
    .update(examAttempts)
    .set({
      status: nextStatus,
      overallBand,
      submittedAt: allComponentsFinished
        ? parent.submittedAt ?? now
        : parent.submittedAt,
      nextComponentDeadline: nextDeadline,
      updatedAt: now,
    })
    .where(eq(examAttempts.id, parent.id));
}
