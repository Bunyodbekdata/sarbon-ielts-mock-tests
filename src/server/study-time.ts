import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import {
  examAttempts,
  studentStudyDaily,
  tests,
} from "@/server/db/schema";
import type { StudyCategory } from "@/lib/study-time-format";

const TASHKENT_OFFSET_MS = 5 * 3600_000;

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

export async function recordStudyHeartbeatCore(
  input: {
    studentId: string;
    category: StudyCategory;
    seconds: number;
    now?: number;
  },
  dbInstance: DB = db
): Promise<{ ok: true; addedSeconds: number; dateKey: string }> {
  const now = input.now ?? Date.now();
  // Clamp heartbeat delta to [5, 90] seconds to prevent clock-jump/abuse inflation
  const clamped = Math.max(5, Math.min(90, Math.round(input.seconds)));
  const dateKey = toTashkentDateKey(now);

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

  return { ok: true, addedSeconds: clamped, dateKey };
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

export async function getStudentsStudyAnalytics(
  studentIds: string[],
  dbInstance: DB = db,
  now = Date.now()
): Promise<Map<string, StudentStudyMetrics>> {
  const result = new Map<string, StudentStudyMetrics>();
  if (studentIds.length === 0) return result;

  const todayKey = toTashkentDateKey(now);
  const last7Keys = new Set(getLastNDaysKeys(7, now));
  const last14Keys = getLastNDaysKeys(14, now);
  const last30Keys = new Set(getLastNDaysKeys(30, now));

  const [dailyRows, attemptRows] = await Promise.all([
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
        testDurationSec: tests.durationSeconds,
        testModule: tests.module,
      })
      .from(examAttempts)
      .innerJoin(tests, eq(examAttempts.testId, tests.id))
      .where(
        and(
          inArray(examAttempts.studentId, studentIds)
        )
      ),
  ]);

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

    // Merge heartbeat and historical exam durations per day without double-counting:
    // on each date, mock/practice heartbeat already tracks live exams; if exam duration
    // on that date exceeds heartbeat mock+practice (e.g. historical exams before tracker),
    // add the difference into `mock`.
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
      if (last7Keys.has(dk)) weekSeconds += dayTotal;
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
      dailySeries14d,
    });
  }

  return result;
}
