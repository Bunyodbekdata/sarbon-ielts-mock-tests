import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import {
  assessmentCriteria,
  assessmentResults,
  assessmentScores,
  examAttempts,
  fullMockComponents,
  groupStudents,
  groupTeachers,
  groups,
  notifications,
  questions,
  studentProfiles,
  teacherFeedback,
  testAssignments,
  tests,
  users,
} from "@/server/db/schema";
import { roundHalf } from "@/lib/scoring/bands";
import {
  finalizeExpiredForStudent,
  getStudentAssignments,
  isPracticeLibraryTest,
  parseAssignmentSettings,
} from "@/server/exam/engine";

export interface StudentResultRow {
  attemptId: string;
  testId: string;
  testTitle: string;
  module: "listening" | "reading" | "writing" | "speaking" | "full_mock";
  status: string;
  dateMs: number;
  listeningBand: number | null;
  readingBand: number | null;
  writingBand: number | null;
  speakingBand: number | null;
  overallBand: number | null;
  waitingModules: Array<"writing" | "speaking">;
  rawScore: number | null;
  rawScoreTotal?: number | null;
  configuredModules?: string[];
  speakingOmitted?: boolean;
  /** True when the attempt belongs to a self-started Practice Library session. */
  isPractice: boolean;
}

export async function getStudentContext(studentId: string) {
  const profile = await db
    .select()
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, studentId))
    .get();

  const stuGroups = await db
    .select({
      id: groups.id,
      name: groups.name,
      level: groups.level,
    })
    .from(groupStudents)
    .innerJoin(groups, eq(groupStudents.groupId, groups.id))
    .where(eq(groupStudents.studentId, studentId));

  const gIds = stuGroups.map((g) => g.id);
  const teachers =
    gIds.length > 0
      ? await db
          .select({
            id: users.id,
            fullName: users.fullName,
          })
          .from(groupTeachers)
          .innerJoin(users, eq(groupTeachers.teacherId, users.id))
          .where(inArray(groupTeachers.groupId, gIds))
      : [];

  const uniqueTeachers = Array.from(
    new Map(teachers.map((t) => [t.id, t])).values()
  );

  return {
    targetBand: profile?.targetBand ?? 7.0,
    phone: profile?.phone ?? null,
    groups: stuGroups,
    teachers: uniqueTeachers,
  };
}

export async function getStudentDashboardData(studentId: string) {
  const now = Date.now();
  await finalizeExpiredForStudent(studentId, now);

  const [context, assignments, results, feedback, notifRows] = await Promise.all([
    getStudentContext(studentId),
    getStudentAssignments(studentId, now),
    getStudentResultsList(studentId),
    getStudentFeedbackList(studentId),
    db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, studentId))
      .orderBy(desc(notifications.createdAt))
      .limit(10),
  ]);

  const summary = buildPerformanceSummary(results);

  return {
    context,
    assignments,
    results,
    summary,
    feedback,
    notifications: notifRows,
  };
}

export async function getStudentResultsList(
  studentId: string
): Promise<StudentResultRow[]> {
  const rootAttempts = await db
    .select()
    .from(examAttempts)
    .where(
      and(
        eq(examAttempts.studentId, studentId),
        isNull(examAttempts.parentAttemptId)
      )
    )
    .orderBy(desc(examAttempts.createdAt));

  const finished = rootAttempts.filter((a) => a.status !== "in_progress");
  if (finished.length === 0) return [];

  const allChildren = await db
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.studentId, studentId));
  const childrenByParent = new Map<string, typeof allChildren>();
  for (const ch of allChildren) {
    if (!ch.parentAttemptId) continue;
    const arr = childrenByParent.get(ch.parentAttemptId) ?? [];
    arr.push(ch);
    childrenByParent.set(ch.parentAttemptId, arr);
  }

  const fullMockTestIds = Array.from(
    new Set(finished.map((a) => a.testId))
  );
  const mockCompRows =
    fullMockTestIds.length > 0
      ? await db
          .select()
          .from(fullMockComponents)
          .where(inArray(fullMockComponents.fullMockTestId, fullMockTestIds))
          .orderBy(asc(fullMockComponents.orderIndex))
      : [];
  const mockCompsByTest = new Map<string, typeof mockCompRows>();
  for (const mc of mockCompRows) {
    const arr = mockCompsByTest.get(mc.fullMockTestId) ?? [];
    arr.push(mc);
    mockCompsByTest.set(mc.fullMockTestId, arr);
  }

  const allTestIds = Array.from(
    new Set([
      ...finished.map((a) => a.testId),
      ...allChildren.map((c) => c.testId),
      ...mockCompRows.map((mc) => mc.componentTestId),
    ])
  );
  const [testRows, qCountRows] = await Promise.all([
    allTestIds.length > 0
      ? db.select().from(tests).where(inArray(tests.id, allTestIds))
      : [],
    allTestIds.length > 0
      ? db
          .select({ testId: questions.testId })
          .from(questions)
          .where(inArray(questions.testId, allTestIds))
      : [],
  ]);
  const testMap = new Map(testRows.map((t) => [t.id, t]));
  const qCountMap = new Map<string, number>();
  for (const q of qCountRows) {
    qCountMap.set(q.testId, (qCountMap.get(q.testId) ?? 0) + 1);
  }

  const attemptIdsForAssessments = [
    ...finished.map((a) => a.id),
    ...allChildren.map((c) => c.id),
  ];
  const assessments =
    attemptIdsForAssessments.length > 0
      ? await db
          .select()
          .from(assessmentResults)
          .where(inArray(assessmentResults.attemptId, attemptIdsForAssessments))
      : [];
  const assessMap = new Map<string, typeof assessments>();
  for (const ar of assessments) {
    const arr = assessMap.get(ar.attemptId) ?? [];
    arr.push(ar);
    assessMap.set(ar.attemptId, arr);
  }

  // Practice Library sessions are self-started assignments (practiceMode=true).
  // Flag them so history can label them separately from teacher-assigned mocks.
  const resultAssignmentIds = Array.from(
    new Set(
      finished
        .map((a) => a.assignmentId)
        .filter((id): id is string => Boolean(id))
    )
  );
  const resultAssignmentRows =
    resultAssignmentIds.length > 0
      ? await db
          .select({
            id: testAssignments.id,
            settingsJson: testAssignments.settingsJson,
          })
          .from(testAssignments)
          .where(inArray(testAssignments.id, resultAssignmentIds))
      : [];
  const practiceAssignmentIds = new Set(
    resultAssignmentRows
      .filter(
        (a) => parseAssignmentSettings(a.settingsJson).practiceMode === true
      )
      .map((a) => a.id)
  );

  const rows: StudentResultRow[] = finished.map((att) => {
    const test = testMap.get(att.testId);
    const mod = test?.module ?? "reading";
    let l: number | null = null;
    let r: number | null = null;
    let w: number | null = null;
    let s: number | null = null;
    let overall: number | null = null;
    const waitingModules: Array<"writing" | "speaking"> = [];
    let configuredModules: string[] | undefined;
    let speakingOmitted = false;
    let allMockComponentsFinished = true;

    if (mod === "full_mock") {
      const configuredComps = mockCompsByTest.get(att.testId) ?? [];
      configuredModules = configuredComps
        .map((mc) => testMap.get(mc.componentTestId)?.module)
        .filter((m): m is NonNullable<typeof m> => Boolean(m));
      speakingOmitted =
        configuredModules.length > 0 && !configuredModules.includes("speaking");

      const chList = childrenByParent.get(att.id) ?? [];
      if (configuredComps.length > 0) {
        for (const mc of configuredComps) {
          const ch = chList.find((item) => item.testId === mc.componentTestId);
          if (!ch || ch.status === "in_progress") {
            allMockComponentsFinished = false;
          }
        }
      }

      for (const ch of chList) {
        const ct = testMap.get(ch.testId);
        if (!ct) continue;
        if (ct.module === "listening") l = ch.bandScore;
        if (ct.module === "reading") r = ch.bandScore;
        if (ct.module === "writing") {
          const pub = (assessMap.get(ch.id) ?? []).find(
            (a) => a.module === "writing" && a.status === "published"
          );
          if (pub?.band !== undefined && pub?.band !== null) w = pub.band;
          else if (ch.status !== "in_progress") waitingModules.push("writing");
        }
        if (ct.module === "speaking") {
          const pub = (assessMap.get(ch.id) ?? []).find(
            (a) => a.module === "speaking" && a.status === "published"
          );
          if (pub?.band !== undefined && pub?.band !== null) s = pub.band;
          else if (ch.status !== "in_progress") waitingModules.push("speaking");
        }
      }
      overall = att.overallBand;
    } else if (mod === "listening") {
      l = att.bandScore;
      overall = att.bandScore;
    } else if (mod === "reading") {
      r = att.bandScore;
      overall = att.bandScore;
    } else if (mod === "writing") {
      const pub = (assessMap.get(att.id) ?? []).find(
        (a) => a.module === "writing" && a.status === "published"
      );
      if (pub?.band !== undefined && pub?.band !== null) {
        w = pub.band;
        overall = pub.band;
      } else {
        waitingModules.push("writing");
      }
    } else if (mod === "speaking") {
      const pub = (assessMap.get(att.id) ?? []).find(
        (a) => a.module === "speaking" && a.status === "published"
      );
      if (pub?.band !== undefined && pub?.band !== null) {
        s = pub.band;
        overall = pub.band;
      } else {
        waitingModules.push("speaking");
      }
    }

    let effectiveStatus = att.status;
    if (mod === "full_mock") {
      if (!allMockComponentsFinished) {
        effectiveStatus = "in_progress";
      } else if (overall !== null) {
        effectiveStatus = "completed";
      } else if (waitingModules.length > 0) {
        effectiveStatus = "partially_graded";
      }
    } else if (waitingModules.length === 0 && att.status === "awaiting_review") {
      effectiveStatus = "completed";
    }

    const totalQs = qCountMap.get(att.testId) ?? null;

    return {
      attemptId: att.id,
      testId: att.testId,
      testTitle: test?.title ?? "IELTS Test",
      module: mod,
      status: effectiveStatus,
      dateMs: att.submittedAt ?? att.updatedAt,
      listeningBand: l,
      readingBand: r,
      writingBand: w,
      speakingBand: s,
      overallBand: overall,
      waitingModules,
      rawScore: att.rawScore,
      rawScoreTotal:
        att.rawScore !== null && totalQs && totalQs > 0 ? totalQs : null,
      configuredModules,
      speakingOmitted,
      isPractice: Boolean(
        att.assignmentId && practiceAssignmentIds.has(att.assignmentId)
      ),
    };
  });

  // Always sort strictly descending by dateMs so history is newest-first
  // and reversed progression charts are strictly chronological ascending.
  return rows.sort((a, b) => b.dateMs - a.dateMs);
}

export function buildPerformanceSummary(results: StudentResultRow[]) {
  const latestOf = (
    pick: (r: StudentResultRow) => number | null,
    waitingCheck?: (r: StudentResultRow) => boolean
  ) => {
    for (const r of results) {
      const score = pick(r);
      if (score !== null) {
        return { score, dateMs: r.dateMs, pending: false };
      }
      if (waitingCheck && waitingCheck(r)) {
        return { score: null, dateMs: r.dateMs, pending: true };
      }
    }
    return { score: null, dateMs: null, pending: false };
  };

  const listening = latestOf((r) => r.listeningBand);
  const reading = latestOf((r) => r.readingBand);
  const writing = latestOf(
    (r) => r.writingBand,
    (r) => r.waitingModules.includes("writing")
  );
  const speaking = latestOf(
    (r) => r.speakingBand,
    (r) => r.waitingModules.includes("speaking")
  );

  // Overall Band priority:
  // 1) Latest completed Full Mock official overallBand
  // 2) Estimated IELTS average across available module bands (L, R, W, S)
  // 3) Pending review if exams exist but none are scored yet
  // 4) Empty only when zero attempts exist
  const latestFullMockOverall = latestOf((r) =>
    r.module === "full_mock" ? r.overallBand : null
  );

  let overall: { score: number | null; dateMs: number | null; pending: boolean };
  if (latestFullMockOverall.score !== null) {
    overall = latestFullMockOverall;
  } else {
    const moduleScores = [
      listening.score,
      reading.score,
      writing.score,
      speaking.score,
    ].filter((v): v is number => typeof v === "number");

    if (moduleScores.length > 0) {
      const avg =
        moduleScores.reduce((acc, n) => acc + n, 0) / moduleScores.length;
      overall = {
        score: roundHalf(avg, "nearest_half_up"),
        dateMs: results[0]?.dateMs ?? null,
        pending: false,
      };
    } else if (results.length > 0) {
      overall = {
        score: null,
        dateMs: results[0].dateMs,
        pending: true,
      };
    } else {
      overall = { score: null, dateMs: null, pending: false };
    }
  }

  return {
    overall,
    listening,
    reading,
    writing,
    speaking,
  };
}

export async function getStudentFeedbackList(studentId: string) {
  const attempts = await db
    .select({ id: examAttempts.id, testId: examAttempts.testId })
    .from(examAttempts)
    .where(eq(examAttempts.studentId, studentId));

  if (attempts.length === 0) return [];
  const attemptIds = attempts.map((a) => a.id);

  const pubAssessments = await db
    .select()
    .from(assessmentResults)
    .where(
      and(
        inArray(assessmentResults.attemptId, attemptIds),
        eq(assessmentResults.status, "published")
      )
    )
    .orderBy(desc(assessmentResults.publishedAt));

  const fbRows = await db
    .select()
    .from(teacherFeedback)
    .where(
      and(
        eq(teacherFeedback.studentId, studentId),
        eq(teacherFeedback.published, true)
      )
    )
    .orderBy(desc(teacherFeedback.createdAt));

  const testIds = Array.from(new Set(attempts.map((a) => a.testId)));
  const testRows =
    testIds.length > 0
      ? await db.select().from(tests).where(inArray(tests.id, testIds))
      : [];
  const testMap = new Map(testRows.map((t) => [t.id, t]));
  const attemptMap = new Map(attempts.map((a) => [a.id, a]));

  const items: Array<{
    id: string;
    attemptId: string;
    testTitle: string;
    module: string;
    band: number | null;
    comments: string;
    strengths: string | null;
    improvements: string | null;
    checkedPdfFileId: string | null;
    dateMs: number;
  }> = [];

  for (const ar of pubAssessments) {
    if (!ar.comments && !ar.strengths && !ar.improvements && !ar.checkedPdfFileId) {
      continue;
    }
    const att = attemptMap.get(ar.attemptId);
    const t = att ? testMap.get(att.testId) : null;
    items.push({
      id: ar.id,
      attemptId: ar.attemptId,
      testTitle: t?.title ?? "IELTS Test",
      module: ar.module,
      band: ar.band,
      comments: ar.comments ?? "",
      strengths: ar.strengths,
      improvements: ar.improvements,
      checkedPdfFileId: ar.checkedPdfFileId,
      dateMs: ar.publishedAt ?? ar.updatedAt,
    });
  }

  for (const fb of fbRows) {
    const att = attemptMap.get(fb.attemptId);
    const t = att ? testMap.get(att.testId) : null;
    items.push({
      id: fb.id,
      attemptId: fb.attemptId,
      testTitle: t?.title ?? "IELTS Test",
      module: fb.module,
      band: null,
      comments: fb.body,
      strengths: null,
      improvements: null,
      checkedPdfFileId: null,
      dateMs: fb.createdAt,
    });
  }

  return items.sort((a, b) => b.dateMs - a.dateMs);
}

export async function getStudentAttemptDetail(
  studentId: string,
  attemptId: string
) {
  const resultsList = await getStudentResultsList(studentId);
  let row = resultsList.find((r) => r.attemptId === attemptId) ?? null;
  let effectiveAttemptId = attemptId;

  // Support opening a Full Mock child attempt result cleanly (resolve parent or child)
  if (!row) {
    const directAtt = await db
      .select()
      .from(examAttempts)
      .where(
        and(
          eq(examAttempts.id, attemptId),
          eq(examAttempts.studentId, studentId)
        )
      )
      .get();

    if (!directAtt || directAtt.status === "in_progress") {
      return null;
    }

    if (directAtt.parentAttemptId) {
      const parentRow = resultsList.find(
        (r) => r.attemptId === directAtt.parentAttemptId
      );
      if (parentRow) {
        row = parentRow;
        effectiveAttemptId = parentRow.attemptId;
      }
    }

    if (!row) {
      const test = await db
        .select()
        .from(tests)
        .where(eq(tests.id, directAtt.testId))
        .get();
      if (!test) return null;

      const qRows =
        test.module === "listening" || test.module === "reading"
          ? await db
              .select({ id: questions.id })
              .from(questions)
              .where(eq(questions.testId, test.id))
          : [];

      const childAssessments = await db
        .select()
        .from(assessmentResults)
        .where(
          and(
            eq(assessmentResults.attemptId, directAtt.id),
            eq(assessmentResults.status, "published")
          )
        );

      let l: number | null = null;
      let r: number | null = null;
      let w: number | null = null;
      let s: number | null = null;
      let overall: number | null = null;
      const waitingModules: Array<"writing" | "speaking"> = [];

      if (test.module === "listening") {
        l = directAtt.bandScore;
        overall = directAtt.bandScore;
      } else if (test.module === "reading") {
        r = directAtt.bandScore;
        overall = directAtt.bandScore;
      } else if (test.module === "writing") {
        const pub = childAssessments.find((a) => a.module === "writing");
        if (pub?.band !== undefined && pub?.band !== null) {
          w = pub.band;
          overall = pub.band;
        } else {
          waitingModules.push("writing");
        }
      } else if (test.module === "speaking") {
        const pub = childAssessments.find((a) => a.module === "speaking");
        if (pub?.band !== undefined && pub?.band !== null) {
          s = pub.band;
          overall = pub.band;
        } else {
          waitingModules.push("speaking");
        }
      }

      const fallbackAssignment = directAtt.assignmentId
        ? await db
            .select({ settingsJson: testAssignments.settingsJson })
            .from(testAssignments)
            .where(eq(testAssignments.id, directAtt.assignmentId))
            .get()
        : undefined;

      row = {
        attemptId: directAtt.id,
        testId: directAtt.testId,
        testTitle: test.title,
        module: test.module,
        status:
          waitingModules.length === 0 && directAtt.status === "awaiting_review"
            ? "completed"
            : directAtt.status,
        dateMs: directAtt.submittedAt ?? directAtt.updatedAt,
        listeningBand: l,
        readingBand: r,
        writingBand: w,
        speakingBand: s,
        overallBand: overall,
        waitingModules,
        rawScore: directAtt.rawScore,
        rawScoreTotal:
          directAtt.rawScore !== null && qRows.length > 0 ? qRows.length : null,
        isPractice:
          parseAssignmentSettings(fallbackAssignment?.settingsJson).practiceMode ===
          true,
      };
      effectiveAttemptId = directAtt.id;
    }
  }

  const children = await db
    .select({ id: examAttempts.id })
    .from(examAttempts)
    .where(eq(examAttempts.parentAttemptId, effectiveAttemptId));
  const allIds = [effectiveAttemptId, ...children.map((c) => c.id)];

  const pubAssessments = await db
    .select()
    .from(assessmentResults)
    .where(
      and(
        inArray(assessmentResults.attemptId, allIds),
        eq(assessmentResults.status, "published")
      )
    );

  const rawCriteriaRows =
    pubAssessments.length > 0
      ? await db
          .select({
            assessmentId: assessmentScores.assessmentId,
            score: assessmentScores.score,
            nameEn: assessmentCriteria.nameEn,
            nameUz: assessmentCriteria.nameUz,
            module: assessmentCriteria.module,
            orderIndex: assessmentCriteria.orderIndex,
          })
          .from(assessmentScores)
          .innerJoin(
            assessmentCriteria,
            eq(assessmentScores.criterionId, assessmentCriteria.id)
          )
          .where(
            inArray(
              assessmentScores.assessmentId,
              pubAssessments.map((a) => a.id)
            )
          )
          .orderBy(asc(assessmentCriteria.orderIndex))
      : [];

  const criteriaRows = rawCriteriaRows.map((c) => ({
    ...c,
    taskNumber:
      c.module === "writing_task_1"
        ? 1
        : c.module === "writing_task_2"
          ? 2
          : null,
  }));

  return {
    summary: row,
    assessments: pubAssessments,
    criteriaScores: criteriaRows,
  };
}

export type PracticeModule = "listening" | "reading" | "writing" | "speaking";

export interface PracticeModuleItem {
  testId: string;
  title: string;
  module: PracticeModule;
  durationMinutes: number;
  inProgressAttemptId: string | null;
  latestBand: number | null;
  latestAttemptId: string | null;
  attemptCount: number;
  waitingReview: boolean;
}

export interface PracticeBookTestRow {
  testNumber: number;
  label: string;
  modules: Partial<Record<PracticeModule, PracticeModuleItem>>;
}

export interface PracticeCambridgeBook {
  bookNumber: number;
  id: string;
  title: string;
  tests: PracticeBookTestRow[];
}

export interface StudentPracticeCatalog {
  cambridgeBooks: PracticeCambridgeBook[];
  sarbonExtra: PracticeModuleItem[];
  totalPracticeTests: number;
}

function parseCambridgeMeta(test: {
  sourceRef: string | null;
  title: string;
}): { bookNumber: number; testNumber: number } | null {
  const ref = (test.sourceRef ?? "").toLowerCase();
  const refMatch = ref.match(/^cambridge-(\d+)-t(\d+)-/);
  if (refMatch) {
    return {
      bookNumber: Number.parseInt(refMatch[1], 10),
      testNumber: Number.parseInt(refMatch[2], 10),
    };
  }
  const titleMatch = test.title.match(/cambridge\s+(?:ielts\s+)?(\d+).*?test\s+(\d+)/i);
  if (titleMatch) {
    return {
      bookNumber: Number.parseInt(titleMatch[1], 10),
      testNumber: Number.parseInt(titleMatch[2], 10),
    };
  }
  return null;
}

export async function getStudentPracticeCatalog(
  studentId: string
): Promise<StudentPracticeCatalog> {
  const publishedTests = await db
    .select()
    .from(tests)
    .where(eq(tests.status, "published"));

  const practiceTests = publishedTests.filter((t) => isPracticeLibraryTest(t));
  if (practiceTests.length === 0) {
    return { cambridgeBooks: [], sarbonExtra: [], totalPracticeTests: 0 };
  }

  const practiceTestIds = practiceTests.map((t) => t.id);
  const attempts = await db
    .select()
    .from(examAttempts)
    .where(
      and(
        eq(examAttempts.studentId, studentId),
        isNull(examAttempts.parentAttemptId),
        inArray(examAttempts.testId, practiceTestIds)
      )
    )
    .orderBy(desc(examAttempts.createdAt));

  const attemptIds = attempts.map((a) => a.id);
  const publishedAssessments =
    attemptIds.length > 0
      ? await db
          .select()
          .from(assessmentResults)
          .where(
            and(
              inArray(assessmentResults.attemptId, attemptIds),
              eq(assessmentResults.status, "published")
            )
          )
      : [];
  const assessByAttempt = new Map<string, number>();
  for (const ar of publishedAssessments) {
    if (ar.band !== null && ar.band !== undefined) {
      assessByAttempt.set(ar.attemptId, ar.band);
    }
  }

  const attemptsByTest = new Map<string, typeof attempts>();
  for (const att of attempts) {
    const list = attemptsByTest.get(att.testId) ?? [];
    list.push(att);
    attemptsByTest.set(att.testId, list);
  }

  const toItem = (t: (typeof practiceTests)[number]): PracticeModuleItem => {
    const list = attemptsByTest.get(t.id) ?? [];
    const inProgress = list.find((a) => a.status === "in_progress") ?? null;
    const finished = list.filter((a) => a.status !== "in_progress");
    const latestFinished = finished[0] ?? null;

    let latestBand: number | null = null;
    let waitingReview = false;
    if (latestFinished) {
      if (t.module === "listening" || t.module === "reading") {
        latestBand = latestFinished.bandScore;
      } else {
        const pubBand = assessByAttempt.get(latestFinished.id);
        if (pubBand !== undefined) {
          latestBand = pubBand;
        } else if (latestFinished.status === "awaiting_review") {
          waitingReview = true;
        }
      }
    }

    return {
      testId: t.id,
      title: t.title,
      module: t.module as PracticeModule,
      durationMinutes: Math.max(1, Math.round(t.durationSeconds / 60)),
      inProgressAttemptId: inProgress?.id ?? null,
      latestBand,
      latestAttemptId: latestFinished?.id ?? null,
      attemptCount: finished.length,
      waitingReview,
    };
  };

  const bookMap = new Map<
    number,
    Map<number, Partial<Record<PracticeModule, PracticeModuleItem>>>
  >();
  const sarbonExtra: PracticeModuleItem[] = [];

  for (const t of practiceTests) {
    const item = toItem(t);
    const meta = parseCambridgeMeta(t);
    if (meta) {
      let testsMap = bookMap.get(meta.bookNumber);
      if (!testsMap) {
        testsMap = new Map();
        bookMap.set(meta.bookNumber, testsMap);
      }
      const row = testsMap.get(meta.testNumber) ?? {};
      row[item.module] = item;
      testsMap.set(meta.testNumber, row);
    } else {
      sarbonExtra.push(item);
    }
  }

  const cambridgeBooks: PracticeCambridgeBook[] = Array.from(bookMap.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([bookNumber, testsMap]) => ({
      bookNumber,
      id: `cambridge-${bookNumber}`,
      title: `Cambridge IELTS ${bookNumber}`,
      tests: Array.from(testsMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([testNumber, modules]) => ({
          testNumber,
          label: `Cambridge ${bookNumber} — Test ${testNumber}`,
          modules,
        })),
    }));

  sarbonExtra.sort((a, b) => a.title.localeCompare(b.title));

  return {
    cambridgeBooks,
    sarbonExtra,
    totalPracticeTests: practiceTests.length,
  };
}

export async function getStudentProfileProgressData(studentId: string) {
  await finalizeExpiredForStudent(studentId);
  const [context, results] = await Promise.all([
    getStudentContext(studentId),
    getStudentResultsList(studentId),
  ]);
  const summary = buildPerformanceSummary(results);
  return { context, results, summary };
}
