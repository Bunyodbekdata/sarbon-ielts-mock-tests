import "server-only";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import {
  answerKeys,
  assessmentCriteria,
  assessmentResults,
  assessmentScores,
  attemptEvents,
  audioRecordings,
  examAttempts,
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
  studentProfiles,
  teacherFeedback,
  testAssignments,
  testSections,
  tests,
  users,
  writingSubmissions,
} from "@/server/db/schema";
import {
  canAccessAttempt,
  canAccessGroup,
  canAccessStudent,
  getTeacherGroupIds,
} from "@/server/authz";
import type { AuthenticatedUser } from "@/server/auth";
import {
  buildPerformanceSummary,
  getStudentContext,
  getStudentFeedbackList,
  getStudentResultsList,
} from "@/server/student/queries";
import {
  getStudentProductivityReport,
  getStudentsStudyAnalytics,
} from "@/server/study-time";
import { getAllSettings } from "@/server/settings";

export interface TeacherGroupSummary {
  id: string;
  name: string;
  level: string;
  status: string;
  role: string;
  studentCount: number;
  averageBand: number | null;
}

export interface PendingSubmissionRow {
  attemptId: string;
  studentId: string;
  studentName: string;
  studentLoginId: string;
  groupNames: string[];
  testId: string;
  testTitle: string;
  module: "writing" | "speaking";
  submittedAt: number;
  status: string;
  assessmentStatus: "none" | "draft" | "published";
  band: number | null;
  pdfFileId: string | null;
  recordingCount: number;
}

export interface NeedsSupportStudent {
  studentId: string;
  fullName: string;
  loginId: string;
  groupName: string;
  targetBand: number;
  averageBand: number;
  gap: number;
}

function mean(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function getTeacherScopeData(teacherId: string, dbInstance: DB = db) {
  const gtRows = await dbInstance
    .select({
      groupId: groupTeachers.groupId,
      role: groupTeachers.role,
      name: groups.name,
      level: groups.level,
      status: groups.status,
    })
    .from(groupTeachers)
    .innerJoin(groups, eq(groupTeachers.groupId, groups.id))
    .where(eq(groupTeachers.teacherId, teacherId));

  const groupIds = gtRows.map((g) => g.groupId);
  const gsRows =
    groupIds.length > 0
      ? await dbInstance
          .select({
            groupId: groupStudents.groupId,
            studentId: groupStudents.studentId,
          })
          .from(groupStudents)
          .where(inArray(groupStudents.groupId, groupIds))
      : [];

  const studentIds = Array.from(new Set(gsRows.map((r) => r.studentId)));
  const groupNameMap = new Map(gtRows.map((g) => [g.groupId, g.name]));
  const studentGroupNames = new Map<string, string[]>();
  const groupStudentMap = new Map<string, string[]>();

  for (const row of gsRows) {
    const gNames = studentGroupNames.get(row.studentId) ?? [];
    const gName = groupNameMap.get(row.groupId);
    if (gName && !gNames.includes(gName)) gNames.push(gName);
    studentGroupNames.set(row.studentId, gNames);

    const gStudents = groupStudentMap.get(row.groupId) ?? [];
    if (!gStudents.includes(row.studentId)) gStudents.push(row.studentId);
    groupStudentMap.set(row.groupId, gStudents);
  }

  return {
    gtRows,
    groupIds,
    studentIds,
    studentGroupNames,
    groupStudentMap,
  };
}

export async function getTeacherDashboardData(
  teacherId: string,
  dbInstance: DB = db
) {
  const scope = await getTeacherScopeData(teacherId, dbInstance);

  const [uploadedTestsRow, studentUsers, studentProfRows, rawAttempts] =
    await Promise.all([
      dbInstance
        .select({ id: tests.id })
        .from(tests)
        .where(eq(tests.createdBy, teacherId)),
      scope.studentIds.length > 0
        ? dbInstance
            .select({
              id: users.id,
              fullName: users.fullName,
              loginId: users.loginId,
              status: users.status,
            })
            .from(users)
            .where(inArray(users.id, scope.studentIds))
        : [],
      scope.studentIds.length > 0
        ? dbInstance
            .select()
            .from(studentProfiles)
            .where(inArray(studentProfiles.userId, scope.studentIds))
        : [],
      scope.studentIds.length > 0
        ? dbInstance
            .select()
            .from(examAttempts)
            .where(inArray(examAttempts.studentId, scope.studentIds))
            .orderBy(desc(examAttempts.submittedAt), desc(examAttempts.updatedAt))
        : [],
    ]);

  const attemptIds = rawAttempts.map((a) => a.id);
  const testIds = Array.from(new Set(rawAttempts.map((a) => a.testId)));

  const [testRows, assessmentRows, writingRows, speakingRows] =
    await Promise.all([
      testIds.length > 0
        ? dbInstance.select().from(tests).where(inArray(tests.id, testIds))
        : [],
      attemptIds.length > 0
        ? dbInstance
            .select()
            .from(assessmentResults)
            .where(inArray(assessmentResults.attemptId, attemptIds))
        : [],
      attemptIds.length > 0
        ? dbInstance
            .select({
              attemptId: writingSubmissions.attemptId,
              pdfFileId: writingSubmissions.pdfFileId,
            })
            .from(writingSubmissions)
            .where(inArray(writingSubmissions.attemptId, attemptIds))
        : [],
      attemptIds.length > 0
        ? dbInstance
            .select({
              id: speakingSubmissions.id,
              attemptId: speakingSubmissions.attemptId,
            })
            .from(speakingSubmissions)
            .where(inArray(speakingSubmissions.attemptId, attemptIds))
        : [],
    ]);

  const speakingSubIds = speakingRows.map((s) => s.id);
  const recordingRows =
    speakingSubIds.length > 0
      ? await dbInstance
          .select({ submissionId: audioRecordings.submissionId })
          .from(audioRecordings)
          .where(inArray(audioRecordings.submissionId, speakingSubIds))
      : [];

  const testMap = new Map(testRows.map((t) => [t.id, t]));
  const userMap = new Map(studentUsers.map((u) => [u.id, u]));
  const profMap = new Map(studentProfRows.map((p) => [p.userId, p]));
  const assessMap = new Map<string, (typeof assessmentRows)[number]>();
  for (const ar of assessmentRows) {
    assessMap.set(`${ar.attemptId}:${ar.module}`, ar);
  }
  const pdfByAttempt = new Map<string, string>();
  for (const w of writingRows) {
    if (w.pdfFileId && !pdfByAttempt.has(w.attemptId)) {
      pdfByAttempt.set(w.attemptId, w.pdfFileId);
    }
  }
  const recCountBySub = new Map<string, number>();
  for (const r of recordingRows) {
    recCountBySub.set(r.submissionId, (recCountBySub.get(r.submissionId) ?? 0) + 1);
  }
  const recCountByAttempt = new Map<string, number>();
  for (const s of speakingRows) {
    recCountByAttempt.set(s.attemptId, recCountBySub.get(s.id) ?? 0);
  }

  const pendingQueue: PendingSubmissionRow[] = [];
  const studentBands = new Map<string, number[]>();

  for (const att of rawAttempts) {
    if (att.status === "in_progress") continue;
    const test = testMap.get(att.testId);
    if (!test) continue;

    if (test.module === "writing" || test.module === "speaking") {
      const ar = assessMap.get(`${att.id}:${test.module}`);
      if (ar?.status === "published" && ar.band !== null && ar.band !== undefined) {
        const list = studentBands.get(att.studentId) ?? [];
        list.push(ar.band);
        studentBands.set(att.studentId, list);
      } else {
        const stu = userMap.get(att.studentId);
        if (stu) {
          const hasTeacherDraft =
            ar?.status === "draft" &&
            (ar.assessorId !== null ||
              ar.band !== null ||
              Boolean(ar.comments) ||
              Boolean(ar.checkedPdfFileId));
          pendingQueue.push({
            attemptId: att.id,
            studentId: stu.id,
            studentName: stu.fullName,
            studentLoginId: stu.loginId,
            groupNames: scope.studentGroupNames.get(stu.id) ?? [],
            testId: test.id,
            testTitle: test.title,
            module: test.module,
            submittedAt: att.submittedAt ?? att.updatedAt,
            status: att.status,
            assessmentStatus: hasTeacherDraft ? "draft" : "none",
            band: ar?.band ?? null,
            pdfFileId: pdfByAttempt.get(att.id) ?? null,
            recordingCount: recCountByAttempt.get(att.id) ?? 0,
          });
        }
      }
    } else if (test.module === "listening" || test.module === "reading") {
      if (att.bandScore !== null && att.bandScore !== undefined) {
        const list = studentBands.get(att.studentId) ?? [];
        list.push(att.bandScore);
        studentBands.set(att.studentId, list);
      }
    } else if (test.module === "full_mock") {
      if (att.overallBand !== null && att.overallBand !== undefined) {
        const list = studentBands.get(att.studentId) ?? [];
        list.push(att.overallBand);
        studentBands.set(att.studentId, list);
      }
    }
  }

  const groupsSummary: TeacherGroupSummary[] = scope.gtRows.map((g) => {
    const members = scope.groupStudentMap.get(g.groupId) ?? [];
    const memberMeans = members
      .map((sid) => mean(studentBands.get(sid) ?? []))
      .filter((v): v is number => v !== null);
    return {
      id: g.groupId,
      name: g.name,
      level: g.level,
      status: g.status,
      role: g.role,
      studentCount: members.length,
      averageBand: mean(memberMeans),
    };
  });

  const allBandValues = Array.from(studentBands.values()).flat();
  const needsSupport: NeedsSupportStudent[] = [];
  for (const stu of studentUsers) {
    const avg = mean(studentBands.get(stu.id) ?? []);
    if (avg === null) continue;
    const target = profMap.get(stu.id)?.targetBand ?? 7.0;
    const gap = Math.round((target - avg) * 10) / 10;
    if (avg < 5.5 || gap >= 1.0) {
      needsSupport.push({
        studentId: stu.id,
        fullName: stu.fullName,
        loginId: stu.loginId,
        groupName: (scope.studentGroupNames.get(stu.id) ?? []).join(", "),
        targetBand: target,
        averageBand: avg,
        gap,
      });
    }
  }
  needsSupport.sort((a, b) => a.averageBand - b.averageBand);

  return {
    stats: {
      totalStudents: scope.studentIds.length,
      groupCount: scope.gtRows.length,
      writingToMark: pendingQueue.filter((q) => q.module === "writing").length,
      speakingToMark: pendingQueue.filter((q) => q.module === "speaking").length,
      groupAverageBand: mean(allBandValues),
      testsUploaded: uploadedTestsRow.length,
    },
    groups: groupsSummary,
    pendingQueue,
    needsSupport,
  };
}

export async function getTeacherGroupsList(
  teacherId: string,
  dbInstance: DB = db
) {
  const dash = await getTeacherDashboardData(teacherId, dbInstance);
  return dash.groups;
}

export async function getTeacherGroupDetail(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  groupId: string,
  dbInstance: DB = db
) {
  const allowed = await canAccessGroup(actor, groupId, dbInstance);
  if (!allowed) return null;

  const group = await dbInstance
    .select()
    .from(groups)
    .where(eq(groups.id, groupId))
    .get();
  if (!group) return null;

  const gsRows = await dbInstance
    .select({
      studentId: users.id,
      fullName: users.fullName,
      loginId: users.loginId,
      status: users.status,
      joinedAt: groupStudents.joinedAt,
      targetBand: studentProfiles.targetBand,
    })
    .from(groupStudents)
    .innerJoin(users, eq(groupStudents.studentId, users.id))
    .leftJoin(studentProfiles, eq(users.id, studentProfiles.userId))
    .where(eq(groupStudents.groupId, groupId));

  const studyMap = await getStudentsStudyAnalytics(
    gsRows.map((s) => s.studentId),
    dbInstance
  );

  const studentSummaries = await Promise.all(
    gsRows.map(async (s) => {
      const results = await getStudentResultsList(s.studentId);
      const summary = buildPerformanceSummary(results);
      const st = studyMap.get(s.studentId);
      return {
        ...s,
        targetBand: s.targetBand ?? 7.0,
        attemptCount: results.length,
        listeningBand: summary.listening.score,
        readingBand: summary.reading.score,
        writingBand: summary.writing.score,
        speakingBand: summary.speaking.score,
        overallBand: summary.overall.score,
        weekStudySeconds: st?.weekSeconds ?? 0,
        totalStudySeconds: st?.totalSeconds ?? 0,
        lastActiveAt: st?.lastActiveAt ?? null,
      };
    })
  );

  const groupAssignments = await dbInstance
    .select({
      id: testAssignments.id,
      testId: testAssignments.testId,
      testTitle: tests.title,
      module: tests.module,
      opensAt: testAssignments.opensAt,
      closesAt: testAssignments.closesAt,
      maxAttempts: testAssignments.maxAttempts,
    })
    .from(testAssignments)
    .innerJoin(tests, eq(testAssignments.testId, tests.id))
    .where(eq(testAssignments.groupId, groupId))
    .orderBy(desc(testAssignments.createdAt));

  return {
    group,
    students: studentSummaries,
    assignments: groupAssignments,
  };
}

export async function getTeacherStudentDetail(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  studentId: string,
  dbInstance: DB = db
) {
  const allowed = await canAccessStudent(actor, studentId, dbInstance);
  if (!allowed) return null;

  const student = await dbInstance
    .select({
      id: users.id,
      fullName: users.fullName,
      loginId: users.loginId,
      email: users.email,
      status: users.status,
      locale: users.locale,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .where(and(eq(users.id, studentId), eq(users.role, "student")))
    .get();
  if (!student) return null;

  const [context, results, feedback, studyMap, productivity, attemptDurations] =
    await Promise.all([
      getStudentContext(studentId),
      getStudentResultsList(studentId),
      getStudentFeedbackList(studentId),
      getStudentsStudyAnalytics([studentId], dbInstance),
      getStudentProductivityReport(studentId, dbInstance),
      dbInstance
        .select({
          id: examAttempts.id,
          parentAttemptId: examAttempts.parentAttemptId,
          startedAt: examAttempts.startedAt,
          submittedAt: examAttempts.submittedAt,
          testDurationSec: tests.durationSeconds,
        })
        .from(examAttempts)
        .innerJoin(tests, eq(examAttempts.testId, tests.id))
        .where(eq(examAttempts.studentId, studentId)),
    ]);

  const durMap = new Map<string, number>();
  const childDurSum = new Map<string, number>();
  for (const a of attemptDurations) {
    if (!a.submittedAt || a.submittedAt <= a.startedAt) continue;
    const rawSec = Math.round((a.submittedAt - a.startedAt) / 1000);
    const cap = Math.max(3600, Math.round((a.testDurationSec ?? 3600) * 1.25));
    const sec = Math.min(rawSec, cap);
    if (a.parentAttemptId) {
      childDurSum.set(
        a.parentAttemptId,
        (childDurSum.get(a.parentAttemptId) ?? 0) + sec
      );
    } else {
      durMap.set(a.id, sec);
    }
  }
  for (const [parentId, sumSec] of childDurSum.entries()) {
    durMap.set(parentId, sumSec);
  }

  const perf = buildPerformanceSummary(results);
  const studyTime = studyMap.get(studentId) ?? null;

  return {
    student,
    context,
    summary: {
      listening: perf.listening.score,
      reading: perf.reading.score,
      writing: perf.writing.score,
      speaking: perf.speaking.score,
      overall: perf.overall.score,
    },
    studyTime,
    productivity,
    results: results.map((r) => ({
      ...r,
      durationSeconds: durMap.get(r.attemptId) ?? null,
    })),
    feedback,
  };
}

export async function getTeacherSubmissionsList(
  teacherId: string,
  filters?: {
    module?: string;
    status?: string;
    groupId?: string;
    search?: string;
  },
  dbInstance: DB = db
) {
  const scope = await getTeacherScopeData(teacherId, dbInstance);
  let targetStudentIds = scope.studentIds;

  if (filters?.groupId && scope.groupIds.includes(filters.groupId)) {
    targetStudentIds = scope.groupStudentMap.get(filters.groupId) ?? [];
  }
  if (targetStudentIds.length === 0) return [];

  const [stuRows, attemptsRows] = await Promise.all([
    dbInstance
      .select({
        id: users.id,
        fullName: users.fullName,
        loginId: users.loginId,
      })
      .from(users)
      .where(inArray(users.id, targetStudentIds)),
    dbInstance
      .select()
      .from(examAttempts)
      .where(inArray(examAttempts.studentId, targetStudentIds))
      .orderBy(desc(examAttempts.submittedAt), desc(examAttempts.updatedAt)),
  ]);

  const nonInProgress = attemptsRows.filter((a) => a.status !== "in_progress");
  if (nonInProgress.length === 0) return [];

  const tIds = Array.from(new Set(nonInProgress.map((a) => a.testId)));
  const aIds = nonInProgress.map((a) => a.id);

  const [tRows, arRows, wRows] = await Promise.all([
    dbInstance.select().from(tests).where(inArray(tests.id, tIds)),
    dbInstance
      .select()
      .from(assessmentResults)
      .where(inArray(assessmentResults.attemptId, aIds)),
    dbInstance
      .select({
        attemptId: writingSubmissions.attemptId,
        pdfFileId: writingSubmissions.pdfFileId,
      })
      .from(writingSubmissions)
      .where(inArray(writingSubmissions.attemptId, aIds)),
  ]);

  const stuMap = new Map(stuRows.map((s) => [s.id, s]));
  const testMap = new Map(tRows.map((t) => [t.id, t]));
  const arMap = new Map<string, (typeof arRows)[number]>();
  for (const ar of arRows) {
    arMap.set(ar.attemptId, ar);
  }
  const pdfMap = new Map<string, string>();
  for (const w of wRows) {
    if (w.pdfFileId && !pdfMap.has(w.attemptId)) pdfMap.set(w.attemptId, w.pdfFileId);
  }

  const searchLower = filters?.search?.trim().toLowerCase() ?? "";

  return nonInProgress
    .map((att) => {
      const stu = stuMap.get(att.studentId);
      const test = testMap.get(att.testId);
      if (!stu || !test) return null;
      const ar = arMap.get(att.id);
      const needsReview =
        (test.module === "writing" || test.module === "speaking") &&
        ar?.status !== "published";

      const hasTeacherDraft =
        ar?.status === "draft" &&
        (ar.assessorId !== null ||
          ar.band !== null ||
          Boolean(ar.comments) ||
          Boolean(ar.checkedPdfFileId));
      const effectiveAssessmentStatus =
        ar?.status === "published"
          ? "published"
          : hasTeacherDraft
            ? "draft"
            : needsReview
              ? "awaiting_review"
              : null;

      return {
        attemptId: att.id,
        studentId: stu.id,
        studentName: stu.fullName,
        studentLoginId: stu.loginId,
        groupNames: scope.studentGroupNames.get(stu.id) ?? [],
        testId: test.id,
        testTitle: test.title,
        module: test.module,
        status: att.status,
        rawScore: att.rawScore,
        bandScore:
          test.module === "full_mock"
            ? att.overallBand
            : ar?.band ?? att.bandScore,
        assessmentStatus: effectiveAssessmentStatus,
        needsReview,
        submittedAt: att.submittedAt ?? att.updatedAt,
        pdfFileId: pdfMap.get(att.id) ?? null,
      };
    })
    .filter((row): row is NonNullable<typeof row> => {
      if (!row) return false;
      if (filters?.module && filters.module !== "all" && row.module !== filters.module) {
        return false;
      }
      if (filters?.status === "awaiting_review" && !row.needsReview) return false;
      if (filters?.status === "published" && row.needsReview) return false;
      if (searchLower) {
        const hay = `${row.studentName} ${row.studentLoginId} ${row.testTitle}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });
}

export async function getSubmissionAssessmentData(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  attemptId: string,
  dbInstance: DB = db
) {
  const allowed = await canAccessAttempt(actor, attemptId, dbInstance);
  if (!allowed) return null;

  const attempt = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, attemptId))
    .get();
  if (!attempt) return null;

  const [test, student, studentContext, sections, events, criteria, settings] =
    await Promise.all([
      dbInstance.select().from(tests).where(eq(tests.id, attempt.testId)).get(),
      dbInstance
        .select({
          id: users.id,
          fullName: users.fullName,
          loginId: users.loginId,
          email: users.email,
        })
        .from(users)
        .where(eq(users.id, attempt.studentId))
        .get(),
      getStudentContext(attempt.studentId),
      dbInstance
        .select()
        .from(testSections)
        .where(eq(testSections.testId, attempt.testId))
        .orderBy(testSections.orderIndex),
      dbInstance
        .select()
        .from(attemptEvents)
        .where(eq(attemptEvents.attemptId, attempt.id))
        .orderBy(desc(attemptEvents.createdAt))
        .limit(50),
      dbInstance
        .select()
        .from(assessmentCriteria)
        .orderBy(assessmentCriteria.orderIndex),
      getAllSettings(dbInstance),
    ]);

  if (!test || !student) return null;

  const [writingRows, speakingSub, existingAssessment, feedbackRows] =
    await Promise.all([
      dbInstance
        .select()
        .from(writingSubmissions)
        .where(eq(writingSubmissions.attemptId, attempt.id))
        .orderBy(writingSubmissions.taskNumber),
      dbInstance
        .select()
        .from(speakingSubmissions)
        .where(eq(speakingSubmissions.attemptId, attempt.id))
        .get(),
      dbInstance
        .select()
        .from(assessmentResults)
        .where(eq(assessmentResults.attemptId, attempt.id))
        .get(),
      dbInstance
        .select()
        .from(teacherFeedback)
        .where(eq(teacherFeedback.attemptId, attempt.id))
        .orderBy(desc(teacherFeedback.createdAt)),
    ]);

  const recordingRows = speakingSub
    ? await dbInstance
        .select()
        .from(audioRecordings)
        .where(eq(audioRecordings.submissionId, speakingSub.id))
        .orderBy(audioRecordings.questionIndex)
    : [];

  const criteriaWithTask = criteria.map((c) => ({
    ...c,
    taskNumber:
      c.module === "writing_task_1"
        ? 1
        : c.module === "writing_task_2"
          ? 2
          : null,
  }));
  const critTaskMap = new Map(criteriaWithTask.map((c) => [c.id, c.taskNumber]));

  const existingScores = existingAssessment
    ? (
        await dbInstance
          .select()
          .from(assessmentScores)
          .where(eq(assessmentScores.assessmentId, existingAssessment.id))
      ).map((s) => ({
        ...s,
        taskNumber: critTaskMap.get(s.criterionId) ?? null,
      }))
    : [];

  // Objective review for listening / reading
  let objectiveItems: Array<{
    number: number;
    prompt: string;
    studentAnswer: string;
    correctAnswer: string;
    isCorrect: boolean | null;
  }> = [];

  if (test.module === "listening" || test.module === "reading") {
    const [qRows, ansRows] = await Promise.all([
      dbInstance
        .select()
        .from(questions)
        .where(eq(questions.testId, test.id))
        .orderBy(questions.number),
      dbInstance
        .select()
        .from(studentAnswers)
        .where(eq(studentAnswers.attemptId, attempt.id)),
    ]);
    const qIds = qRows.map((q) => q.id);
    const kRows =
      qIds.length > 0
        ? await dbInstance
            .select()
            .from(answerKeys)
            .where(inArray(answerKeys.questionId, qIds))
        : [];
    const ansMap = new Map(ansRows.map((a) => [a.questionId, a]));
    const keyMap = new Map(kRows.map((k) => [k.questionId, k]));

    // Build fallback selected answers for mcq_multi groups (for legacy attempts)
    const mcqMultiGroupAnswers = new Map<string, string>();
    for (const q of qRows) {
      if (q.type !== "mcq_multi") continue;
      if (mcqMultiGroupAnswers.has(q.groupId)) continue;
      const groupQs = qRows.filter((item) => item.groupId === q.groupId);
      const collected: string[] = [];
      for (const gq of groupQs) {
        const ga = ansMap.get(gq.id);
        if (!ga) continue;
        const parsed = safeJsonParse<unknown>(ga.answerJson, null);
        if (Array.isArray(parsed)) {
          for (const val of parsed) {
            if (typeof val === "string" && val.trim() && !collected.includes(val.trim())) {
              collected.push(val.trim());
            }
          }
        } else if (typeof parsed === "string" && parsed.trim() && !collected.includes(parsed.trim())) {
          collected.push(parsed.trim());
        }
      }
      if (collected.length > 0) {
        mcqMultiGroupAnswers.set(q.groupId, collected.join(", "));
      }
    }

    objectiveItems = qRows.map((q) => {
      const a = ansMap.get(q.id);
      const k = keyMap.get(q.id);
      const parsedAns = safeJsonParse<unknown>(a?.answerJson, "");
      let formattedAns = Array.isArray(parsedAns)
        ? parsedAns.join(", ")
        : String(parsedAns ?? "");
      if (!formattedAns && q.type === "mcq_multi") {
        formattedAns = mcqMultiGroupAnswers.get(q.groupId) ?? "";
      }
      return {
        number: q.number,
        prompt: q.prompt,
        studentAnswer: formattedAns,
        correctAnswer: k?.originalKey ?? "",
        isCorrect: a?.isCorrect ?? null,
      };
    });
  }

  // Child attempts if full_mock
  const childAttempts =
    test.module === "full_mock"
      ? await dbInstance
          .select({
            id: examAttempts.id,
            testId: examAttempts.testId,
            status: examAttempts.status,
            rawScore: examAttempts.rawScore,
            bandScore: examAttempts.bandScore,
            testTitle: tests.title,
            module: tests.module,
          })
          .from(examAttempts)
          .innerJoin(tests, eq(examAttempts.testId, tests.id))
          .where(eq(examAttempts.parentAttemptId, attempt.id))
      : [];

  return {
    attempt,
    test,
    student,
    studentContext,
    sections,
    writingRows,
    recordingRows,
    existingAssessment: existingAssessment ?? null,
    existingScores,
    criteria: criteriaWithTask,
    feedbackRows,
    events,
    objectiveItems,
    childAttempts,
    scoringConfig: {
      writingTask2Weight: settings.writing_task2_weight,
      rounding: settings.assessment_rounding,
    },
  };
}

export async function getTeacherTestsList(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  dbInstance: DB = db
) {
  const allTests = await dbInstance
    .select()
    .from(tests)
    .orderBy(desc(tests.updatedAt));

  return actor.role === "admin"
    ? allTests
    : allTests.filter((t) => t.status === "published" || t.createdBy === actor.id);
}

export async function getTestDetailForStaff(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  testId: string,
  dbInstance: DB = db
) {
  const test = await dbInstance
    .select()
    .from(tests)
    .where(eq(tests.id, testId))
    .get();
  if (!test) return null;
  if (
    actor.role !== "admin" &&
    test.status !== "published" &&
    test.createdBy !== actor.id
  ) {
    return null;
  }

  const [sections, qCountRows, attemptCountRows] = await Promise.all([
    dbInstance
      .select()
      .from(testSections)
      .where(eq(testSections.testId, testId))
      .orderBy(testSections.orderIndex),
    dbInstance
      .select({ id: questions.id })
      .from(questions)
      .where(eq(questions.testId, testId)),
    dbInstance
      .select({ id: examAttempts.id })
      .from(examAttempts)
      .where(eq(examAttempts.testId, testId)),
  ]);

  const secIds = sections.map((s) => s.id);
  const [passages, groupsList, qRows, mockComps] = await Promise.all([
    secIds.length > 0
      ? dbInstance
          .select()
          .from(readingPassages)
          .where(inArray(readingPassages.sectionId, secIds))
      : [],
    secIds.length > 0
      ? dbInstance
          .select()
          .from(questionGroups)
          .where(inArray(questionGroups.sectionId, secIds))
          .orderBy(questionGroups.orderIndex)
      : [],
    dbInstance
      .select()
      .from(questions)
      .where(eq(questions.testId, testId))
      .orderBy(questions.number),
    test.module === "full_mock"
      ? dbInstance
          .select({
            orderIndex: fullMockComponents.orderIndex,
            componentTestId: fullMockComponents.componentTestId,
            title: tests.title,
            module: tests.module,
          })
          .from(fullMockComponents)
          .innerJoin(tests, eq(fullMockComponents.componentTestId, tests.id))
          .where(eq(fullMockComponents.fullMockTestId, test.id))
          .orderBy(fullMockComponents.orderIndex)
      : [],
  ]);

  const qIds = qRows.map((q) => q.id);
  const gIds = groupsList.map((g) => g.id);
  const [kRows, optRows] = await Promise.all([
    qIds.length > 0
      ? dbInstance
          .select()
          .from(answerKeys)
          .where(inArray(answerKeys.questionId, qIds))
      : [],
    gIds.length > 0 || qIds.length > 0
      ? dbInstance.select().from(questionOptions)
      : [],
  ]);

  return {
    test,
    sections,
    passages,
    questionGroups: groupsList,
    questions: qRows,
    answerKeys: kRows,
    options: optRows,
    mockComponents: mockComps,
    questionCount: qCountRows.length,
    attemptCount: attemptCountRows.length,
  };
}

export async function getTeacherAssignmentsData(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  dbInstance: DB = db
) {
  const isAll = actor.role === "admin";
  const scope = isAll ? null : await getTeacherScopeData(actor.id, dbInstance);

  const [allTests, allGroups, studentRows, allAssignments, attemptRows] =
    await Promise.all([
      dbInstance
        .select({
          id: tests.id,
          title: tests.title,
          module: tests.module,
          source: tests.source,
          status: tests.status,
          durationSeconds: tests.durationSeconds,
        })
        .from(tests)
        .where(eq(tests.status, "published"))
        .orderBy(desc(tests.updatedAt)),
      isAll
        ? dbInstance
            .select({ id: groups.id, name: groups.name, level: groups.level })
            .from(groups)
        : scope!.gtRows.map((g) => ({
            id: g.groupId,
            name: g.name,
            level: g.level,
          })),
      isAll
        ? dbInstance
            .select({
              id: users.id,
              fullName: users.fullName,
              loginId: users.loginId,
            })
            .from(users)
            .where(eq(users.role, "student"))
        : scope!.studentIds.length > 0
          ? dbInstance
              .select({
                id: users.id,
                fullName: users.fullName,
                loginId: users.loginId,
              })
              .from(users)
              .where(inArray(users.id, scope!.studentIds))
          : [],
      dbInstance
        .select()
        .from(testAssignments)
        .orderBy(desc(testAssignments.createdAt)),
      dbInstance
        .select({
          assignmentId: examAttempts.assignmentId,
          status: examAttempts.status,
          isRoot: isNull(examAttempts.parentAttemptId),
        })
        .from(examAttempts),
    ]);

  const allowedGroupIds = new Set(allGroups.map((g) => g.id));
  const allowedStudentIds = new Set(studentRows.map((s) => s.id));
  const testMap = new Map(allTests.map((t) => [t.id, t]));
  const groupMap = new Map(allGroups.map((g) => [g.id, g]));
  const studentMap = new Map(studentRows.map((s) => [s.id, s]));

  // Include non-published tests referenced by existing assignments too
  const missingTestIds = Array.from(
    new Set(
      allAssignments
        .map((a) => a.testId)
        .filter((tid) => !testMap.has(tid))
    )
  );
  if (missingTestIds.length > 0) {
    const extraTests = await dbInstance
      .select({
        id: tests.id,
        title: tests.title,
        module: tests.module,
        source: tests.source,
        status: tests.status,
        durationSeconds: tests.durationSeconds,
      })
      .from(tests)
      .where(inArray(tests.id, missingTestIds));
    for (const t of extraTests) testMap.set(t.id, t);
  }

  const attemptsCountMap = new Map<string, { total: number; submitted: number }>();
  for (const a of attemptRows) {
    if (!a.isRoot) continue;
    const prev = attemptsCountMap.get(a.assignmentId) ?? { total: 0, submitted: 0 };
    prev.total += 1;
    if (a.status !== "in_progress") prev.submitted += 1;
    attemptsCountMap.set(a.assignmentId, prev);
  }

  const scopedAssignments = allAssignments
    .filter((a) => {
      try {
        const parsed = JSON.parse(a.settingsJson || "{}") as {
          practiceMode?: boolean;
        };
        if (parsed.practiceMode === true) return false;
      } catch {
        // ignore malformed settingsJson
      }
      if (isAll) return true;
      if (a.groupId && allowedGroupIds.has(a.groupId)) return true;
      if (a.studentId && allowedStudentIds.has(a.studentId)) return true;
      return false;
    })
    .map((a) => {
      const test = testMap.get(a.testId);
      const grp = a.groupId ? groupMap.get(a.groupId) : undefined;
      const stu = a.studentId ? studentMap.get(a.studentId) : undefined;
      const counts = attemptsCountMap.get(a.id) ?? { total: 0, submitted: 0 };
      return {
        id: a.id,
        testId: a.testId,
        testTitle: test?.title ?? "IELTS Test",
        module: test?.module ?? "reading",
        groupId: a.groupId,
        studentId: a.studentId,
        targetLabel: grp
          ? `${grp.name} (${grp.level})`
          : stu
            ? `${stu.fullName} (${stu.loginId})`
            : "Assigned",
        opensAt: a.opensAt,
        closesAt: a.closesAt,
        maxAttempts: a.maxAttempts,
        attemptCount: counts.total,
        submittedCount: counts.submitted,
      };
    });

  // Teacher Assignments should only offer Mock tests (exclude Cambridge IELTS Practice Library)
  const assignableTests = allTests
    .filter(
      (t) =>
        t.source !== "cambridge_19" &&
        !t.title.toLowerCase().includes("cambridge")
    )
    .sort((a, b) => {
      const aFull = a.module === "full_mock" ? 0 : 1;
      const bFull = b.module === "full_mock" ? 0 : 1;
      if (aFull !== bFull) return aFull - bFull;
      return a.title.localeCompare(b.title);
    });

  return {
    tests: assignableTests,
    groups: allGroups,
    students: studentRows,
    assignments: scopedAssignments,
    nowMs: Date.now(),
  };
}

export async function getTeacherGroupAnalytics(
  teacherId: string,
  selectedGroupId?: string,
  dbInstance: DB = db
) {
  const scope = await getTeacherScopeData(teacherId, dbInstance);
  const dash = await getTeacherDashboardData(teacherId, dbInstance);
  const activeGroupIds =
    selectedGroupId && scope.groupIds.includes(selectedGroupId)
      ? [selectedGroupId]
      : scope.groupIds;

  const targetStudents = Array.from(
    new Set(
      activeGroupIds.flatMap((gid) => scope.groupStudentMap.get(gid) ?? [])
    )
  );

  const groupMetrics = await Promise.all(
    scope.gtRows.map(async (g) => {
      const members = scope.groupStudentMap.get(g.groupId) ?? [];
      const l: number[] = [];
      const r: number[] = [];
      const w: number[] = [];
      const s: number[] = [];
      const o: number[] = [];

      for (const sid of members) {
        const res = await getStudentResultsList(sid);
        for (const row of res) {
          if (row.listeningBand !== null) l.push(row.listeningBand);
          if (row.readingBand !== null) r.push(row.readingBand);
          if (row.writingBand !== null) w.push(row.writingBand);
          if (row.speakingBand !== null) s.push(row.speakingBand);
          if (row.overallBand !== null) o.push(row.overallBand);
        }
      }

      return {
        groupId: g.groupId,
        groupName: g.name,
        studentCount: members.length,
        listeningAvg: mean(l) ?? 0,
        readingAvg: mean(r) ?? 0,
        writingAvg: mean(w) ?? 0,
        speakingAvg: mean(s) ?? 0,
        overallAvg: mean(o) ?? 0,
      };
    })
  );

  // Build weekly trend across selected students
  const trendBuckets = new Map<string, number[]>();
  for (const sid of targetStudents) {
    const res = await getStudentResultsList(sid);
    for (const row of res) {
      if (row.overallBand === null) continue;
      const d = new Date(row.dateMs).toISOString().slice(0, 10);
      const list = trendBuckets.get(d) ?? [];
      list.push(row.overallBand);
      trendBuckets.set(d, list);
    }
  }

  const trend = Array.from(trendBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, scores]) => ({
      date,
      averageBand: mean(scores) ?? 0,
      submissions: scores.length,
    }));

  // Assignment completion rate
  const groupAssignments =
    activeGroupIds.length > 0
      ? await dbInstance
          .select()
          .from(testAssignments)
          .where(inArray(testAssignments.groupId, activeGroupIds))
      : [];
  let expectedCount = 0;
  let completedCount = 0;
  if (groupAssignments.length > 0 && targetStudents.length > 0) {
    const asgIds = groupAssignments.map((a) => a.id);
    const subRows = await dbInstance
      .select({
        assignmentId: examAttempts.assignmentId,
        studentId: examAttempts.studentId,
        status: examAttempts.status,
      })
      .from(examAttempts)
      .where(
        and(
          inArray(examAttempts.assignmentId, asgIds),
          isNull(examAttempts.parentAttemptId)
        )
      );
    const doneSet = new Set(
      subRows
        .filter((s) => s.status !== "in_progress")
        .map((s) => `${s.assignmentId}:${s.studentId}`)
    );
    for (const asg of groupAssignments) {
      const members = scope.groupStudentMap.get(asg.groupId ?? "") ?? [];
      expectedCount += members.length;
      for (const sid of members) {
        if (doneSet.has(`${asg.id}:${sid}`)) completedCount += 1;
      }
    }
  }

  const completionRate =
    expectedCount > 0 ? Math.round((completedCount / expectedCount) * 100) : 0;

  // Student Study Time Analytics for all target students
  const [studyMap, targetUserRows] = await Promise.all([
    getStudentsStudyAnalytics(targetStudents, dbInstance),
    targetStudents.length > 0
      ? dbInstance
          .select({
            id: users.id,
            fullName: users.fullName,
            loginId: users.loginId,
          })
          .from(users)
          .where(inArray(users.id, targetStudents))
      : Promise.resolve([]),
  ]);

  const studentStudyRows = targetUserRows
    .map((u) => {
      const m = studyMap.get(u.id);
      return {
        studentId: u.id,
        fullName: u.fullName,
        loginId: u.loginId,
        groupName: (scope.studentGroupNames.get(u.id) ?? []).join(", ") || "—",
        todaySeconds: m?.todaySeconds ?? 0,
        weekSeconds: m?.weekSeconds ?? 0,
        monthSeconds: m?.monthSeconds ?? 0,
        totalSeconds: m?.totalSeconds ?? 0,
        byCategory: m?.byCategory ?? { mock: 0, practice: 0, review: 0, general: 0 },
        completedExams: m?.completedExams ?? 0,
        avgExamSeconds: m?.avgExamSeconds ?? 0,
        lastActiveAt: m?.lastActiveAt ?? null,
        inactiveDays: m?.inactiveDays ?? null,
        activeSeconds7d: m?.activeSeconds7d ?? 0,
        idleSeconds7d: m?.idleSeconds7d ?? 0,
        questionsAnswered7d: m?.questionsAnswered7d ?? 0,
        questionsCorrect7d: m?.questionsCorrect7d ?? 0,
        writingWords7d: m?.writingWords7d ?? 0,
        reviewActions7d: m?.reviewActions7d ?? 0,
        productivityScore7d: m?.productivityScore7d ?? null,
        productivityStatus7d: m?.productivityStatus7d ?? ("none" as const),
        lowOutputWarning7d: m?.lowOutputWarning7d ?? false,
      };
    })
    .sort((a, b) => b.weekSeconds - a.weekSeconds || b.totalSeconds - a.totalSeconds);

  const totalWeekSeconds = studentStudyRows.reduce((s, r) => s + r.weekSeconds, 0);
  const totalMonthSeconds = studentStudyRows.reduce((s, r) => s + r.monthSeconds, 0);
  const totalActiveWeekSeconds = studentStudyRows.reduce(
    (s, r) => s + r.activeSeconds7d,
    0
  );
  const totalQuestions7d = studentStudyRows.reduce(
    (s, r) => s + r.questionsAnswered7d,
    0
  );
  const avgWeekSecondsPerStudent =
    studentStudyRows.length > 0
      ? Math.round(totalWeekSeconds / studentStudyRows.length)
      : 0;
  const inactiveStudentsCount = studentStudyRows.filter(
    (r) => r.inactiveDays === null || r.inactiveDays >= 3
  ).length;
  const lowOutputStudentsCount = studentStudyRows.filter(
    (r) => r.lowOutputWarning7d
  ).length;

  return {
    groups: scope.gtRows.map((g) => ({ id: g.groupId, name: g.name })),
    groupMetrics,
    trend,
    completionRate,
    needsSupport: dash.needsSupport,
    studyTimeSummary: {
      totalWeekSeconds,
      totalActiveWeekSeconds,
      totalMonthSeconds,
      totalQuestions7d,
      avgWeekSecondsPerStudent,
      inactiveStudentsCount,
      lowOutputStudentsCount,
      studentCount: studentStudyRows.length,
    },
    studentStudyRows,
  };
}

export async function getTeacherFeedbackPageData(
  teacherId: string,
  dbInstance: DB = db
) {
  const scope = await getTeacherScopeData(teacherId, dbInstance);
  if (scope.studentIds.length === 0) {
    return { feedbackList: [], recentAttempts: [] };
  }

  const [fbRows, attemptRows, studentRows] = await Promise.all([
    dbInstance
      .select()
      .from(teacherFeedback)
      .where(inArray(teacherFeedback.studentId, scope.studentIds))
      .orderBy(desc(teacherFeedback.updatedAt)),
    dbInstance
      .select({
        id: examAttempts.id,
        studentId: examAttempts.studentId,
        testId: examAttempts.testId,
        status: examAttempts.status,
        submittedAt: examAttempts.submittedAt,
      })
      .from(examAttempts)
      .where(inArray(examAttempts.studentId, scope.studentIds))
      .orderBy(desc(examAttempts.submittedAt))
      .limit(60),
    dbInstance
      .select({
        id: users.id,
        fullName: users.fullName,
        loginId: users.loginId,
      })
      .from(users)
      .where(inArray(users.id, scope.studentIds)),
  ]);

  const testIds = Array.from(
    new Set([...attemptRows.map((a) => a.testId)])
  );
  const testRows =
    testIds.length > 0
      ? await dbInstance
          .select({ id: tests.id, title: tests.title, module: tests.module })
          .from(tests)
          .where(inArray(tests.id, testIds))
      : [];

  // Fetch extra tests referenced by fbRows if needed
  const stuMap = new Map(studentRows.map((s) => [s.id, s]));
  const testMap = new Map(testRows.map((t) => [t.id, t]));
  const attMap = new Map(attemptRows.map((a) => [a.id, a]));

  const feedbackList = fbRows.map((fb) => {
    const stu = stuMap.get(fb.studentId);
    const att = attMap.get(fb.attemptId);
    const t = att ? testMap.get(att.testId) : undefined;
    return {
      id: fb.id,
      attemptId: fb.attemptId,
      studentId: fb.studentId,
      studentName: stu?.fullName ?? "Student",
      studentLoginId: stu?.loginId ?? "",
      testTitle: t?.title ?? fb.module,
      module: fb.module,
      body: fb.body,
      published: fb.published,
      canEdit: fb.teacherId === teacherId,
      updatedAt: fb.updatedAt,
    };
  });

  const recentAttempts = attemptRows
    .filter((a) => a.status !== "in_progress")
    .map((a) => {
      const stu = stuMap.get(a.studentId);
      const t = testMap.get(a.testId);
      return {
        attemptId: a.id,
        studentName: stu?.fullName ?? "Student",
        studentLoginId: stu?.loginId ?? "",
        testTitle: t?.title ?? "IELTS Test",
        module: t?.module ?? "writing",
      };
    });

  return { feedbackList, recentAttempts };
}

export async function teacherCanAssignOrAccessGroupIds(
  teacherId: string,
  dbInstance: DB = db
) {
  return getTeacherGroupIds(teacherId, dbInstance);
}
