import "server-only";
import crypto from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import {
  examAttempts,
  questions,
  studentActivitySessions,
  studentAnswers,
  studentStudyDaily,
  testSections,
  tests,
  writingSubmissions,
} from "@/server/db/schema";
import type { StudyCategory } from "@/lib/study-time-format";

const TASHKENT_OFFSET_MS = 5 * 3600_000;
const SESSION_MERGE_GAP_MS = 10 * 60_000; // Merge consecutive heartbeats in same context within 10 min

export type StudyModule = "listening" | "reading" | "writing" | "speaking";
export type ProductivityStatus = "high" | "moderate" | "low" | "none";

export function toTashkentDateKey(ms: number): string {
  return new Date(ms + TASHKENT_OFFSET_MS).toISOString().slice(0, 10);
}

export function getLastNDaysKeys(days: number, now = Date.now()): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(toTashkentDateKey(now - i * 86_400_000));
  }
  return keys;
}

export function computeProductivityScore(input: {
  totalSeconds: number;
  activeSeconds: number;
  idleSeconds: number;
  questionsAnswered: number;
  writingWords: number;
  reviewActions: number;
}): {
  score: number | null;
  status: ProductivityStatus;
  activeRatioPct: number;
  lowOutputWarning: boolean;
} {
  const totalSec = Math.max(0, Math.round(input.totalSeconds));
  const activeSec = Math.max(0, Math.min(totalSec, Math.round(input.activeSeconds)));
  const qAns = Math.max(0, input.questionsAnswered);
  const wWords = Math.max(0, input.writingWords);
  const revActs = Math.max(0, input.reviewActions);

  if (totalSec < 60 && qAns === 0 && wWords === 0 && revActs === 0) {
    return {
      score: null,
      status: "none",
      activeRatioPct: 0,
      lowOutputWarning: false,
    };
  }

  const activeRatio = totalSec > 0 ? Math.min(1, activeSec / totalSec) : 1;
  const activeRatioPct = Math.round(activeRatio * 100);
  const activeComponent = activeRatio * 50;

  // Real educational output units:
  // - 1 answered question = 1 unit
  // - 15 writing words = 1 unit (250 words ~ 16.7 units)
  // - 1 review action (inspecting evidence / replaying audio) = 1.5 units
  const outputUnits = qAns + wWords / 15 + revActs * 1.5;
  // Healthy IELTS study pace baseline: ~0.45 units/minute (roughly 1 question per ~2.2 min)
  const expectedUnits = Math.max(4, (Math.max(totalSec, 60) / 60) * 0.45);
  const outputComponent = Math.min(50, (outputUnits / expectedUnits) * 50);

  const score = Math.max(
    0,
    Math.min(100, Math.round(activeComponent + outputComponent))
  );

  // Flag suspicious "open tab / low output" sessions:
  // >= 15 min open with score < 45, OR >= 30 min open with almost zero real work
  const lowOutputWarning =
    (totalSec >= 900 && score < 45) ||
    (totalSec >= 1800 && qAns < 5 && wWords < 30 && revActs < 5);

  const status: ProductivityStatus =
    lowOutputWarning || score < 45
      ? "low"
      : score >= 75
        ? "high"
        : "moderate";

  return { score, status, activeRatioPct, lowOutputWarning };
}

export async function recordStudyHeartbeatCore(
  input: {
    studentId: string;
    category: StudyCategory;
    seconds: number;
    activeSeconds?: number;
    idleSeconds?: number;
    actionsCount?: number;
    module?: StudyModule;
    attemptId?: string;
    testTitle?: string;
    sectionId?: string;
    sectionTitle?: string;
    now?: number;
  },
  dbInstance: DB = db
): Promise<{
  ok: true;
  addedSeconds: number;
  activeSeconds: number;
  idleSeconds: number;
  dateKey: string;
}> {
  const now = input.now ?? Date.now();
  // Clamp heartbeat delta to [5, 90] seconds to prevent clock-jump/abuse inflation
  const clamped = Math.max(5, Math.min(90, Math.round(input.seconds)));
  const dateKey = toTashkentDateKey(now);

  // Determine active vs idle split cleanly while staying backwards-compatible
  let activeSec: number;
  let idleSec: number;
  if (
    typeof input.activeSeconds === "number" ||
    typeof input.idleSeconds === "number"
  ) {
    const rawAct = Math.max(0, Math.round(input.activeSeconds ?? 0));
    activeSec = Math.min(clamped, rawAct);
    idleSec = clamped - activeSec;
  } else {
    activeSec = input.category === "general" ? 0 : clamped;
    idleSec = clamped - activeSec;
  }

  const actionsDelta = Math.max(0, Math.min(500, Math.round(input.actionsCount ?? 0)));

  // 1. Update daily aggregated bucket (preserves existing 14d chart & queries)
  await dbInstance
    .insert(studentStudyDaily)
    .values({
      studentId: input.studentId,
      dateKey,
      category: input.category,
      activeSeconds: clamped,
      lastActiveAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        studentStudyDaily.studentId,
        studentStudyDaily.dateKey,
        studentStudyDaily.category,
      ],
      set: {
        activeSeconds: sql`${studentStudyDaily.activeSeconds} + ${clamped}`,
        lastActiveAt: sql`CASE WHEN ${studentStudyDaily.lastActiveAt} > ${now} THEN ${studentStudyDaily.lastActiveAt} ELSE ${now} END`,
        updatedAt: now,
      },
    });

  // 2. Merge into or create a chronological activity session
  const normAttempt = input.attemptId?.trim() || null;
  const normSection = input.sectionId?.trim() || null;
  const normModule = input.module ?? null;
  const normTestTitle = input.testTitle?.trim() || null;
  const normSectionTitle = input.sectionTitle?.trim() || null;

  const recentRows = await dbInstance
    .select()
    .from(studentActivitySessions)
    .where(
      and(
        eq(studentActivitySessions.studentId, input.studentId),
        eq(studentActivitySessions.dateKey, dateKey),
        eq(studentActivitySessions.category, input.category),
        gte(studentActivitySessions.endedAt, now - SESSION_MERGE_GAP_MS)
      )
    )
    .orderBy(desc(studentActivitySessions.endedAt))
    .limit(5);

  const match = recentRows.find(
    (r) =>
      (r.attemptId ?? null) === normAttempt &&
      (r.sectionId ?? null) === normSection &&
      (r.module ?? null) === normModule
  );

  if (match) {
    await dbInstance
      .update(studentActivitySessions)
      .set({
        endedAt: Math.max(match.endedAt, now),
        totalSeconds: match.totalSeconds + clamped,
        activeSeconds: match.activeSeconds + activeSec,
        idleSeconds: match.idleSeconds + idleSec,
        actionsCount: match.actionsCount + actionsDelta,
        testTitle: normTestTitle ?? match.testTitle,
        sectionTitle: normSectionTitle ?? match.sectionTitle,
        updatedAt: now,
      })
      .where(eq(studentActivitySessions.id, match.id));
  } else {
    const startedAt = Math.max(0, now - clamped * 1000);
    await dbInstance.insert(studentActivitySessions).values({
      id: crypto.randomUUID(),
      studentId: input.studentId,
      dateKey,
      category: input.category,
      module: normModule,
      attemptId: normAttempt,
      testTitle: normTestTitle,
      sectionId: normSection,
      sectionTitle: normSectionTitle,
      startedAt,
      endedAt: now,
      totalSeconds: clamped,
      activeSeconds: activeSec,
      idleSeconds: idleSec,
      actionsCount: actionsDelta,
      updatedAt: now,
    });
  }

  return {
    ok: true,
    addedSeconds: clamped,
    activeSeconds: activeSec,
    idleSeconds: idleSec,
    dateKey,
  };
}

export interface StudentStudyMetrics {
  studentId: string;
  todaySeconds: number;
  weekSeconds: number;
  monthSeconds: number;
  totalSeconds: number;
  byCategory: Record<StudyCategory, number>;
  examDurationSeconds: number;
  completedExams: number;
  avgExamSeconds: number;
  lastActiveAt: number | null;
  inactiveDays: number | null;
  // 7-day real productivity summary for Teacher Leaderboard
  activeSeconds7d: number;
  idleSeconds7d: number;
  questionsAnswered7d: number;
  questionsCorrect7d: number;
  writingWords7d: number;
  reviewActions7d: number;
  productivityScore7d: number | null;
  productivityStatus7d: ProductivityStatus;
  lowOutputWarning7d: boolean;
  dailySeries14d: Array<{
    dateKey: string;
    minutes: number;
    mockMinutes: number;
    practiceMinutes: number;
    reviewMinutes: number;
    generalMinutes: number;
  }>;
}

function safeAttemptDurationSec(
  startedAt: number,
  submittedAt: number | null,
  testDurationSec: number | null | undefined
): number {
  if (!submittedAt || submittedAt <= startedAt) return 0;
  const rawSec = Math.round((submittedAt - startedAt) / 1000);
  const cap = Math.max(3600, Math.round((testDurationSec ?? 3600) * 1.25));
  return Math.min(rawSec, cap);
}

function hasNonEmptyAnswer(answerJson: string | null | undefined): boolean {
  if (!answerJson) return false;
  try {
    const parsed = JSON.parse(answerJson);
    if (parsed === null || parsed === undefined) return false;
    if (typeof parsed === "string") return parsed.trim().length > 0;
    if (Array.isArray(parsed)) return parsed.some((v) => String(v).trim().length > 0);
    return true;
  } catch {
    return answerJson.trim().length > 0;
  }
}

export async function getStudentsStudyAnalytics(
  studentIds: string[],
  dbInstance: DB = db,
  now = Date.now()
): Promise<Map<string, StudentStudyMetrics>> {
  const result = new Map<string, StudentStudyMetrics>();
  if (studentIds.length === 0) return result;

  const todayKey = toTashkentDateKey(now);
  const last7List = getLastNDaysKeys(7, now);
  const last7Keys = new Set(last7List);
  const last14Keys = getLastNDaysKeys(14, now);
  const last30Keys = new Set(getLastNDaysKeys(30, now));
  const sevenDaysAgoMs = now - 7 * 86_400_000;

  const [dailyRows, attemptRows, sessionRows7d] = await Promise.all([
    dbInstance
      .select()
      .from(studentStudyDaily)
      .where(inArray(studentStudyDaily.studentId, studentIds)),
    dbInstance
      .select({
        id: examAttempts.id,
        studentId: examAttempts.studentId,
        parentAttemptId: examAttempts.parentAttemptId,
        status: examAttempts.status,
        startedAt: examAttempts.startedAt,
        submittedAt: examAttempts.submittedAt,
        updatedAt: examAttempts.updatedAt,
        testDurationSec: tests.durationSeconds,
        testModule: tests.module,
      })
      .from(examAttempts)
      .innerJoin(tests, eq(examAttempts.testId, tests.id))
      .where(inArray(examAttempts.studentId, studentIds)),
    dbInstance
      .select()
      .from(studentActivitySessions)
      .where(
        and(
          inArray(studentActivitySessions.studentId, studentIds),
          inArray(studentActivitySessions.dateKey, last7List)
        )
      ),
  ]);

  // Fetch recent answers & writing submissions for attempts touched in the last 7 days
  const recentAttemptIds = attemptRows
    .filter(
      (a) =>
        a.testModule !== "full_mock" &&
        ((a.submittedAt ?? a.updatedAt) >= sevenDaysAgoMs ||
          a.startedAt >= sevenDaysAgoMs)
    )
    .map((a) => a.id);

  const attemptStudentMap = new Map(attemptRows.map((a) => [a.id, a.studentId]));

  const [recentAnswerRows, recentWritingRows] =
    recentAttemptIds.length > 0
      ? await Promise.all([
          dbInstance
            .select({
              attemptId: studentAnswers.attemptId,
              answerJson: studentAnswers.answerJson,
              isCorrect: studentAnswers.isCorrect,
              updatedAt: studentAnswers.updatedAt,
            })
            .from(studentAnswers)
            .where(inArray(studentAnswers.attemptId, recentAttemptIds)),
          dbInstance
            .select({
              attemptId: writingSubmissions.attemptId,
              wordCount: writingSubmissions.wordCount,
              updatedAt: writingSubmissions.updatedAt,
            })
            .from(writingSubmissions)
            .where(inArray(writingSubmissions.attemptId, recentAttemptIds)),
        ])
      : [[], []];

  // Aggregate 7d real output per student
  const output7dByStudent = new Map<
    string,
    {
      activeSec: number;
      idleSec: number;
      sessionTotalSec: number;
      reviewActions: number;
      questionsAnswered: number;
      questionsCorrect: number;
      writingWords: number;
    }
  >();

  const ensureOut = (sid: string) => {
    let e = output7dByStudent.get(sid);
    if (!e) {
      e = {
        activeSec: 0,
        idleSec: 0,
        sessionTotalSec: 0,
        reviewActions: 0,
        questionsAnswered: 0,
        questionsCorrect: 0,
        writingWords: 0,
      };
      output7dByStudent.set(sid, e);
    }
    return e;
  };

  for (const sess of sessionRows7d) {
    const e = ensureOut(sess.studentId);
    e.activeSec += sess.activeSeconds;
    e.idleSec += sess.idleSeconds;
    e.sessionTotalSec += sess.totalSeconds;
    if (sess.category === "review") {
      e.reviewActions += sess.actionsCount;
    }
  }

  for (const ans of recentAnswerRows) {
    if (!last7Keys.has(toTashkentDateKey(ans.updatedAt))) continue;
    if (!hasNonEmptyAnswer(ans.answerJson)) continue;
    const sid = attemptStudentMap.get(ans.attemptId);
    if (!sid) continue;
    const e = ensureOut(sid);
    e.questionsAnswered += 1;
    if (ans.isCorrect === true) e.questionsCorrect += 1;
  }

  for (const wr of recentWritingRows) {
    if (!last7Keys.has(toTashkentDateKey(wr.updatedAt))) continue;
    const sid = attemptStudentMap.get(wr.attemptId);
    if (!sid) continue;
    const e = ensureOut(sid);
    e.writingWords += Math.max(0, wr.wordCount ?? 0);
  }

  // Group heartbeat rows by student -> dateKey -> category
  const hbByStudent = new Map<
    string,
    {
      byDateCat: Map<string, Record<StudyCategory, number>>;
      lastActiveAt: number | null;
    }
  >();

  for (const row of dailyRows) {
    let entry = hbByStudent.get(row.studentId);
    if (!entry) {
      entry = { byDateCat: new Map(), lastActiveAt: null };
      hbByStudent.set(row.studentId, entry);
    }
    const dayRec = entry.byDateCat.get(row.dateKey) ?? {
      mock: 0,
      practice: 0,
      review: 0,
      general: 0,
    };
    dayRec[row.category] += row.activeSeconds;
    entry.byDateCat.set(row.dateKey, dayRec);
    if (!entry.lastActiveAt || row.lastActiveAt > entry.lastActiveAt) {
      entry.lastActiveAt = row.lastActiveAt;
    }
  }

  // Group submitted leaf exam attempts (exclude full_mock parent wrappers to avoid double counting L+R+W children)
  const examByStudent = new Map<
    string,
    {
      byDateSeconds: Map<string, number>;
      totalSeconds: number;
      completedCount: number;
      lastSubmittedAt: number | null;
    }
  >();

  for (const att of attemptRows) {
    if (att.status === "in_progress") continue;
    if (att.testModule === "full_mock") continue;
    const dur = safeAttemptDurationSec(
      att.startedAt,
      att.submittedAt,
      att.testDurationSec
    );
    let entry = examByStudent.get(att.studentId);
    if (!entry) {
      entry = {
        byDateSeconds: new Map(),
        totalSeconds: 0,
        completedCount: 0,
        lastSubmittedAt: null,
      };
      examByStudent.set(att.studentId, entry);
    }
    entry.completedCount += 1;
    entry.totalSeconds += dur;
    if (att.submittedAt) {
      const dk = toTashkentDateKey(att.submittedAt);
      entry.byDateSeconds.set(dk, (entry.byDateSeconds.get(dk) ?? 0) + dur);
      if (!entry.lastSubmittedAt || att.submittedAt > entry.lastSubmittedAt) {
        entry.lastSubmittedAt = att.submittedAt;
      }
    }
  }

  for (const sid of studentIds) {
    const hb = hbByStudent.get(sid);
    const ex = examByStudent.get(sid);

    const mergedByDate = new Map<string, Record<StudyCategory, number>>();
    const allDates = new Set<string>([
      ...(hb ? hb.byDateCat.keys() : []),
      ...(ex ? ex.byDateSeconds.keys() : []),
    ]);

    for (const dk of allDates) {
      const hbRec = hb?.byDateCat.get(dk) ?? {
        mock: 0,
        practice: 0,
        review: 0,
        general: 0,
      };
      const exSec = ex?.byDateSeconds.get(dk) ?? 0;
      const examTracked = hbRec.mock + hbRec.practice;
      const extraMock = exSec > examTracked ? exSec - examTracked : 0;
      mergedByDate.set(dk, {
        mock: hbRec.mock + extraMock,
        practice: hbRec.practice,
        review: hbRec.review,
        general: hbRec.general,
      });
    }

    let todaySeconds = 0;
    let weekSeconds = 0;
    let weekNonGeneralSeconds = 0;
    let weekGeneralSeconds = 0;
    let monthSeconds = 0;
    let totalSeconds = 0;
    const byCategory: Record<StudyCategory, number> = {
      mock: 0,
      practice: 0,
      review: 0,
      general: 0,
    };

    for (const [dk, rec] of mergedByDate.entries()) {
      const dayTotal = rec.mock + rec.practice + rec.review + rec.general;
      totalSeconds += dayTotal;
      byCategory.mock += rec.mock;
      byCategory.practice += rec.practice;
      byCategory.review += rec.review;
      byCategory.general += rec.general;
      if (dk === todayKey) todaySeconds += dayTotal;
      if (last7Keys.has(dk)) {
        weekSeconds += dayTotal;
        weekNonGeneralSeconds += rec.mock + rec.practice + rec.review;
        weekGeneralSeconds += rec.general;
      }
      if (last30Keys.has(dk)) monthSeconds += dayTotal;
    }

    const dailySeries14d = last14Keys.map((dk) => {
      const rec = mergedByDate.get(dk) ?? {
        mock: 0,
        practice: 0,
        review: 0,
        general: 0,
      };
      const dayTotal = rec.mock + rec.practice + rec.review + rec.general;
      return {
        dateKey: dk,
        minutes: Math.round(dayTotal / 60),
        mockMinutes: Math.round(rec.mock / 60),
        practiceMinutes: Math.round(rec.practice / 60),
        reviewMinutes: Math.round(rec.review / 60),
        generalMinutes: Math.round(rec.general / 60),
      };
    });

    const lastActiveAt =
      hb?.lastActiveAt && ex?.lastSubmittedAt
        ? Math.max(hb.lastActiveAt, ex.lastSubmittedAt)
        : hb?.lastActiveAt ?? ex?.lastSubmittedAt ?? null;

    const inactiveDays =
      lastActiveAt !== null
        ? Math.max(0, Math.floor((now - lastActiveAt) / 86_400_000))
        : null;

    const completedExams = ex?.completedCount ?? 0;
    const examDurationSeconds = ex?.totalSeconds ?? 0;
    const avgExamSeconds =
      completedExams > 0 ? Math.round(examDurationSeconds / completedExams) : 0;

    // Combine session-level Active/Idle with legacy exam durations in 7d window
    const out7 = output7dByStudent.get(sid);
    let activeSeconds7d = out7?.activeSec ?? 0;
    let idleSeconds7d = out7?.idleSec ?? 0;
    const trackedInSess = activeSeconds7d + idleSeconds7d;
    if (weekSeconds > trackedInSess) {
      const remainder = weekSeconds - trackedInSess;
      // Historical submitted exams (non-general) count as active; historical general counts as idle
      const extraIdle = Math.min(remainder, Math.max(0, weekGeneralSeconds - idleSeconds7d));
      idleSeconds7d += extraIdle;
      activeSeconds7d += Math.max(0, remainder - extraIdle);
    }
    if (weekSeconds === 0 && weekNonGeneralSeconds === 0 && trackedInSess > 0) {
      weekSeconds = trackedInSess;
    }

    const prod7 = computeProductivityScore({
      totalSeconds: activeSeconds7d + idleSeconds7d,
      activeSeconds: activeSeconds7d,
      idleSeconds: idleSeconds7d,
      questionsAnswered: out7?.questionsAnswered ?? 0,
      writingWords: out7?.writingWords ?? 0,
      reviewActions: out7?.reviewActions ?? 0,
    });

    result.set(sid, {
      studentId: sid,
      todaySeconds,
      weekSeconds,
      monthSeconds,
      totalSeconds,
      byCategory,
      examDurationSeconds,
      completedExams,
      avgExamSeconds,
      lastActiveAt,
      inactiveDays,
      activeSeconds7d,
      idleSeconds7d,
      questionsAnswered7d: out7?.questionsAnswered ?? 0,
      questionsCorrect7d: out7?.questionsCorrect ?? 0,
      writingWords7d: out7?.writingWords ?? 0,
      reviewActions7d: out7?.reviewActions ?? 0,
      productivityScore7d: prod7.score,
      productivityStatus7d: prod7.status,
      lowOutputWarning7d: prod7.lowOutputWarning,
      dailySeries14d,
    });
  }

  return result;
}

// ============================================================================
// DETAILED STUDENT PRODUCTIVITY, PART BREAKDOWN & CHRONOLOGICAL ACTIVITY LOG
// ============================================================================

export interface ProductivityWindowSummary {
  totalSeconds: number;
  activeSeconds: number;
  idleSeconds: number;
  activeRatioPct: number;
  questionsAnswered: number;
  questionsCorrect: number;
  accuracyPct: number | null;
  writingWords: number;
  reviewActions: number;
  completedExams: number;
  productivityScore: number | null;
  status: ProductivityStatus;
  lowOutputWarning: boolean;
}

export interface ActivityTimelineEntry {
  id: string;
  dateKey: string;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  activeSeconds: number;
  idleSeconds: number;
  activeRatioPct: number;
  category: StudyCategory;
  module: StudyModule | null;
  title: string;
  sectionLabel: string | null;
  actionsCount: number;
  questionsAnswered: number;
  questionsCorrect: number;
  totalQuestions: number | null;
  bandScore: number | null;
  writingWords: number;
  isHistoricalExam: boolean;
  isLowActivity: boolean;
}

export interface PartBreakdownRow {
  key: string;
  module: StudyModule | "review" | "idle";
  label: string;
  seconds: number;
  answeredCount: number;
  correctCount: number;
  accuracyPct: number | null;
  actionsCount: number;
}

export interface StudentProductivityReport {
  today: ProductivityWindowSummary;
  last7d: ProductivityWindowSummary;
  allTime: ProductivityWindowSummary;
  timelineToday: ActivityTimelineEntry[];
  timeline7d: ActivityTimelineEntry[];
  timelineAll: ActivityTimelineEntry[];
  partsToday: PartBreakdownRow[];
  parts7d: PartBreakdownRow[];
  partsAll: PartBreakdownRow[];
}

function formatPartLabel(
  module: StudyModule,
  orderIndex: number,
  rawTitle?: string | null
): string {
  const num = orderIndex + 1;
  if (module === "listening") return `Listening • Part ${num}`;
  if (module === "reading") return `Reading • Passage ${num}`;
  if (module === "writing") return `Writing • Task ${num}`;
  if (module === "speaking") return `Speaking • Part ${num}`;
  return rawTitle || `Section ${num}`;
}

export async function getStudentProductivityReport(
  studentId: string,
  dbInstance: DB = db,
  now = Date.now()
): Promise<StudentProductivityReport> {
  const todayKey = toTashkentDateKey(now);
  const last7Keys = new Set(getLastNDaysKeys(7, now));

  const [sessions, dailyRows, attemptRows] = await Promise.all([
    dbInstance
      .select()
      .from(studentActivitySessions)
      .where(eq(studentActivitySessions.studentId, studentId))
      .orderBy(desc(studentActivitySessions.startedAt))
      .limit(200),
    dbInstance
      .select()
      .from(studentStudyDaily)
      .where(eq(studentStudyDaily.studentId, studentId)),
    dbInstance
      .select({
        id: examAttempts.id,
        testId: examAttempts.testId,
        testTitle: tests.title,
        testModule: tests.module,
        testDurationSec: tests.durationSeconds,
        status: examAttempts.status,
        startedAt: examAttempts.startedAt,
        submittedAt: examAttempts.submittedAt,
        updatedAt: examAttempts.updatedAt,
        rawScore: examAttempts.rawScore,
        bandScore: examAttempts.bandScore,
      })
      .from(examAttempts)
      .innerJoin(tests, eq(examAttempts.testId, tests.id))
      .where(eq(examAttempts.studentId, studentId))
      .orderBy(desc(examAttempts.startedAt))
      .limit(100),
  ]);

  const leafAttempts = attemptRows.filter((a) => a.testModule !== "full_mock");
  const leafAttemptIds = leafAttempts.map((a) => a.id);

  const [answerRows, writingRows] =
    leafAttemptIds.length > 0
      ? await Promise.all([
          dbInstance
            .select({
              attemptId: studentAnswers.attemptId,
              questionId: studentAnswers.questionId,
              answerJson: studentAnswers.answerJson,
              isCorrect: studentAnswers.isCorrect,
              updatedAt: studentAnswers.updatedAt,
              sectionId: questions.sectionId,
              sectionOrder: testSections.orderIndex,
              sectionTitle: testSections.title,
              testModule: tests.module,
            })
            .from(studentAnswers)
            .innerJoin(questions, eq(studentAnswers.questionId, questions.id))
            .innerJoin(testSections, eq(questions.sectionId, testSections.id))
            .innerJoin(tests, eq(questions.testId, tests.id))
            .where(inArray(studentAnswers.attemptId, leafAttemptIds)),
          dbInstance
            .select({
              attemptId: writingSubmissions.attemptId,
              sectionId: writingSubmissions.sectionId,
              taskNumber: writingSubmissions.taskNumber,
              wordCount: writingSubmissions.wordCount,
              updatedAt: writingSubmissions.updatedAt,
            })
            .from(writingSubmissions)
            .where(inArray(writingSubmissions.attemptId, leafAttemptIds)),
        ])
      : [[], []];

  // Index answers & writing per attemptId and per attemptId:sectionId
  const attemptAnsStats = new Map<
    string,
    { answered: number; correct: number; total: number }
  >();
  const attemptSecAnsStats = new Map<
    string,
    { answered: number; correct: number }
  >();
  for (const a of answerRows) {
    const attSt = attemptAnsStats.get(a.attemptId) ?? {
      answered: 0,
      correct: 0,
      total: 0,
    };
    attSt.total += 1;
    const filled = hasNonEmptyAnswer(a.answerJson);
    if (filled) {
      attSt.answered += 1;
      if (a.isCorrect === true) attSt.correct += 1;
    }
    attemptAnsStats.set(a.attemptId, attSt);

    const secKey = `${a.attemptId}:${a.sectionId}`;
    const secSt = attemptSecAnsStats.get(secKey) ?? { answered: 0, correct: 0 };
    if (filled) {
      secSt.answered += 1;
      if (a.isCorrect === true) secSt.correct += 1;
    }
    attemptSecAnsStats.set(secKey, secSt);
  }

  const attemptWritingWords = new Map<string, number>();
  for (const w of writingRows) {
    attemptWritingWords.set(
      w.attemptId,
      (attemptWritingWords.get(w.attemptId) ?? 0) + Math.max(0, w.wordCount ?? 0)
    );
  }

  // Build unified timeline entries:
  // 1) Live tracked sessions from student_activity_sessions
  // 2) Synthesized historical submitted exam attempts that have no tracked exam session
  const coveredAttemptIds = new Set(
    sessions
      .filter((s) => s.attemptId && (s.category === "mock" || s.category === "practice"))
      .map((s) => s.attemptId as string)
  );

  const attemptById = new Map(leafAttempts.map((a) => [a.id, a]));
  const timelineEntries: ActivityTimelineEntry[] = [];

  for (const s of sessions) {
    const att = s.attemptId ? attemptById.get(s.attemptId) : undefined;
    const secStats =
      s.attemptId && s.sectionId
        ? attemptSecAnsStats.get(`${s.attemptId}:${s.sectionId}`)
        : s.attemptId
          ? attemptAnsStats.get(s.attemptId)
          : undefined;
    const activeRatioPct =
      s.totalSeconds > 0
        ? Math.round((s.activeSeconds / s.totalSeconds) * 100)
        : 0;
    const isLowActivity =
      s.category === "general" ||
      (s.totalSeconds >= 180 && activeRatioPct < 45 && s.actionsCount < 3);

    timelineEntries.push({
      id: s.id,
      dateKey: s.dateKey,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      durationSeconds: s.totalSeconds,
      activeSeconds: s.activeSeconds,
      idleSeconds: s.idleSeconds,
      activeRatioPct,
      category: s.category,
      module: s.module ?? null,
      title:
        s.testTitle ??
        att?.testTitle ??
        (s.category === "general"
          ? "Dashboard / Menu"
          : s.category === "review"
            ? "Answer Review"
            : "Study Session"),
      sectionLabel: s.sectionTitle ?? null,
      actionsCount: s.actionsCount,
      questionsAnswered: secStats?.answered ?? 0,
      questionsCorrect: secStats?.correct ?? 0,
      totalQuestions:
        att && (att.testModule === "listening" || att.testModule === "reading")
          ? 40
          : null,
      bandScore: att?.bandScore ?? null,
      writingWords:
        s.module === "writing" && s.attemptId
          ? (attemptWritingWords.get(s.attemptId) ?? 0)
          : 0,
      isHistoricalExam: false,
      isLowActivity,
    });
  }

  for (const att of leafAttempts) {
    if (att.status === "in_progress") continue;
    if (coveredAttemptIds.has(att.id)) continue;
    const dur = safeAttemptDurationSec(
      att.startedAt,
      att.submittedAt,
      att.testDurationSec
    );
    const endMs = att.submittedAt ?? att.updatedAt;
    const startMs = dur > 0 ? Math.max(att.startedAt, endMs - dur * 1000) : att.startedAt;
    const dk = toTashkentDateKey(endMs);
    const ansSt = attemptAnsStats.get(att.id);
    const wWords = attemptWritingWords.get(att.id) ?? 0;
    const mod =
      att.testModule === "listening" ||
      att.testModule === "reading" ||
      att.testModule === "writing" ||
      att.testModule === "speaking"
        ? att.testModule
        : null;

    timelineEntries.push({
      id: `hist-${att.id}`,
      dateKey: dk,
      startedAt: startMs,
      endedAt: endMs,
      durationSeconds: dur,
      activeSeconds: dur,
      idleSeconds: 0,
      activeRatioPct: 100,
      category: "mock",
      module: mod,
      title: att.testTitle,
      sectionLabel: null,
      actionsCount: (ansSt?.answered ?? 0) + (wWords > 0 ? Math.ceil(wWords / 20) : 0),
      questionsAnswered: ansSt?.answered ?? 0,
      questionsCorrect: ansSt?.correct ?? att.rawScore ?? 0,
      totalQuestions:
        mod === "listening" || mod === "reading" ? 40 : null,
      bandScore: att.bandScore ?? null,
      writingWords: wWords,
      isHistoricalExam: true,
      isLowActivity: false,
    });
  }

  timelineEntries.sort((a, b) => b.startedAt - a.startedAt);

  // Build Window Summary helper
  const buildWindow = (
    dateFilter: (dk: string) => boolean
  ): { summary: ProductivityWindowSummary; parts: PartBreakdownRow[] } => {
    let totalSeconds = 0;
    let activeSeconds = 0;
    let idleSeconds = 0;
    let reviewActions = 0;

    // 1. Sum live sessions in window
    const sessionDates = new Set<string>();
    for (const s of sessions) {
      if (!dateFilter(s.dateKey)) continue;
      sessionDates.add(s.dateKey);
      totalSeconds += s.totalSeconds;
      activeSeconds += s.activeSeconds;
      idleSeconds += s.idleSeconds;
      if (s.category === "review") reviewActions += s.actionsCount;
    }

    // 2. Include legacy daily rows on dates that have no live session rows
    const dailyTrackedByDate = new Map<string, { nonGen: number; gen: number }>();
    for (const d of dailyRows) {
      if (!dateFilter(d.dateKey)) continue;
      const cur = dailyTrackedByDate.get(d.dateKey) ?? { nonGen: 0, gen: 0 };
      if (d.category === "general") cur.gen += d.activeSeconds;
      else cur.nonGen += d.activeSeconds;
      dailyTrackedByDate.set(d.dateKey, cur);
    }
    for (const [dk, rec] of dailyTrackedByDate.entries()) {
      if (sessionDates.has(dk)) continue;
      totalSeconds += rec.nonGen + rec.gen;
      activeSeconds += rec.nonGen;
      idleSeconds += rec.gen;
    }

    // 3. Add historical submitted exams not covered by live sessions
    let completedExams = 0;
    for (const att of leafAttempts) {
      if (att.status === "in_progress") continue;
      const dk = toTashkentDateKey(att.submittedAt ?? att.updatedAt);
      if (!dateFilter(dk)) continue;
      completedExams += 1;
      if (!coveredAttemptIds.has(att.id) && !dailyTrackedByDate.has(dk)) {
        const dur = safeAttemptDurationSec(
          att.startedAt,
          att.submittedAt,
          att.testDurationSec
        );
        totalSeconds += dur;
        activeSeconds += dur;
      }
    }

    // 4. Answers & Writing words in window + Part Breakdown
    let questionsAnswered = 0;
    let questionsCorrect = 0;
    let writingWords = 0;

    const partMap = new Map<string, PartBreakdownRow>();
    const ensurePart = (
      key: string,
      module: PartBreakdownRow["module"],
      label: string
    ) => {
      let row = partMap.get(key);
      if (!row) {
        row = {
          key,
          module,
          label,
          seconds: 0,
          answeredCount: 0,
          correctCount: 0,
          accuracyPct: null,
          actionsCount: 0,
        };
        partMap.set(key, row);
      }
      return row;
    };

    for (const a of answerRows) {
      const dk = toTashkentDateKey(a.updatedAt);
      if (!dateFilter(dk)) continue;
      if (!hasNonEmptyAnswer(a.answerJson)) continue;
      questionsAnswered += 1;
      if (a.isCorrect === true) questionsCorrect += 1;

      if (a.testModule === "listening" || a.testModule === "reading") {
        const key = `${a.testModule}-p${a.sectionOrder + 1}`;
        const label = formatPartLabel(a.testModule, a.sectionOrder, a.sectionTitle);
        const p = ensurePart(key, a.testModule, label);
        p.answeredCount += 1;
        if (a.isCorrect === true) p.correctCount += 1;
      }
    }

    for (const w of writingRows) {
      const dk = toTashkentDateKey(w.updatedAt);
      if (!dateFilter(dk)) continue;
      const wc = Math.max(0, w.wordCount ?? 0);
      writingWords += wc;
      if (wc > 0) {
        const key = `writing-t${w.taskNumber}`;
        const p = ensurePart(key, "writing", `Writing • Task ${w.taskNumber}`);
        p.actionsCount += wc; // store word count in actionsCount for writing
      }
    }

    // Attach tracked seconds per part from sessions
    for (const s of sessions) {
      if (!dateFilter(s.dateKey)) continue;
      if (s.category === "general") {
        const p = ensurePart("idle-general", "idle", "Dashboard / Idle");
        p.seconds += s.idleSeconds;
        continue;
      }
      if (s.category === "review") {
        const p = ensurePart("review-all", "review", "Error Review & Transcripts");
        p.seconds += s.activeSeconds;
        p.actionsCount += s.actionsCount;
        if (s.idleSeconds > 0) {
          const idleP = ensurePart("idle-general", "idle", "Dashboard / Idle");
          idleP.seconds += s.idleSeconds;
        }
        continue;
      }
      if (s.module && s.sectionTitle) {
        const numMatch = s.sectionTitle.match(/(\d+)/);
        const idx = numMatch ? Math.max(0, Number(numMatch[1]) - 1) : 0;
        const key =
          s.module === "writing"
            ? `writing-t${idx + 1}`
            : `${s.module}-p${idx + 1}`;
        const label = formatPartLabel(s.module, idx, s.sectionTitle);
        const p = ensurePart(key, s.module, label);
        p.seconds += s.activeSeconds;
        p.actionsCount += s.actionsCount;
        if (s.idleSeconds > 0) {
          const idleP = ensurePart("idle-general", "idle", "Dashboard / Idle");
          idleP.seconds += s.idleSeconds;
        }
      }
    }

    // Finalize accuracy % and order parts cleanly
    const moduleOrder: Record<PartBreakdownRow["module"], number> = {
      listening: 1,
      reading: 2,
      writing: 3,
      speaking: 4,
      review: 5,
      idle: 6,
    };
    const parts = Array.from(partMap.values())
      .map((p) => ({
        ...p,
        accuracyPct:
          p.answeredCount > 0
            ? Math.round((p.correctCount / p.answeredCount) * 100)
            : null,
      }))
      .sort(
        (a, b) =>
          moduleOrder[a.module] - moduleOrder[b.module] ||
          a.key.localeCompare(b.key)
      );

    const prod = computeProductivityScore({
      totalSeconds,
      activeSeconds,
      idleSeconds,
      questionsAnswered,
      writingWords,
      reviewActions,
    });

    const summary: ProductivityWindowSummary = {
      totalSeconds,
      activeSeconds,
      idleSeconds,
      activeRatioPct: prod.activeRatioPct,
      questionsAnswered,
      questionsCorrect,
      accuracyPct:
        questionsAnswered > 0
          ? Math.round((questionsCorrect / questionsAnswered) * 100)
          : null,
      writingWords,
      reviewActions,
      completedExams,
      productivityScore: prod.score,
      status: prod.status,
      lowOutputWarning: prod.lowOutputWarning,
    };

    return { summary, parts };
  };

  const todayWin = buildWindow((dk) => dk === todayKey);
  const weekWin = buildWindow((dk) => last7Keys.has(dk));
  const allWin = buildWindow(() => true);

  return {
    today: todayWin.summary,
    last7d: weekWin.summary,
    allTime: allWin.summary,
    timelineToday: timelineEntries.filter((e) => e.dateKey === todayKey).slice(0, 25),
    timeline7d: timelineEntries.filter((e) => last7Keys.has(e.dateKey)).slice(0, 35),
    timelineAll: timelineEntries.slice(0, 40),
    partsToday: todayWin.parts,
    parts7d: weekWin.parts,
    partsAll: allWin.parts,
  };
}
