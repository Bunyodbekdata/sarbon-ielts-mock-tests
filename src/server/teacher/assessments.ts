import "server-only";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import {
  assessmentCriteria,
  assessmentResults,
  assessmentScores,
  examAttempts,
  tests,
} from "@/server/db/schema";
import {
  calculateSpeakingBand,
  calculateWritingBand,
} from "@/lib/scoring/bands";
import { getAllSettings } from "@/server/settings";
import { createNotification } from "@/server/notifications";
import { recomputeFullMockParent } from "@/server/exam/engine";
import { canAccessAttempt } from "@/server/authz";
import type { AuthenticatedUser } from "@/server/auth";
import { logActivity } from "@/server/audit";

export interface SaveAssessmentInput {
  attemptId: string;
  module: "writing" | "speaking";
  scores: Array<{ criterionId: string; score: number }>;
  bandOverride?: number | null;
  overrideReason?: string;
  comments?: string;
  strengths?: string;
  improvements?: string;
  publish: boolean;
  now?: number;
}

export async function saveAssessmentCore(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  input: SaveAssessmentInput,
  meta?: { ip?: string; userAgent?: string },
  dbInstance: DB = db
): Promise<
  | { ok: true; assessmentId: string; band: number; task1Band: number | null; task2Band: number | null; published: boolean }
  | { ok: false; error: string; statusCode: number }
> {
  const allowed = await canAccessAttempt(actor, input.attemptId, dbInstance);
  if (!allowed) {
    return { ok: false, error: "Forbidden", statusCode: 403 };
  }

  const attempt = await dbInstance
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, input.attemptId))
    .get();
  if (!attempt) {
    return { ok: false, error: "Attempt not found", statusCode: 404 };
  }

  const test = await dbInstance
    .select({ id: tests.id, title: tests.title, module: tests.module })
    .from(tests)
    .where(eq(tests.id, attempt.testId))
    .get();
  if (!test || test.module !== input.module) {
    return { ok: false, error: "Module mismatch for attempt", statusCode: 400 };
  }

  const criteriaRows = await dbInstance.select().from(assessmentCriteria);
  const critMap = new Map(criteriaRows.map((c) => [c.id, c]));

  const t1Scores: number[] = [];
  const t2Scores: number[] = [];
  const spScores: number[] = [];

  for (const s of input.scores) {
    const crit = critMap.get(s.criterionId);
    if (!crit) continue;
    if (crit.module === "writing_task_1") t1Scores.push(s.score);
    if (crit.module === "writing_task_2") t2Scores.push(s.score);
    if (crit.module === "speaking") spScores.push(s.score);
  }

  if (input.module === "writing" && (t1Scores.length === 0 || t2Scores.length === 0)) {
    return {
      ok: false,
      error: "Both Writing Task 1 and Task 2 criterion scores are required.",
      statusCode: 400,
    };
  }
  if (input.module === "speaking" && spScores.length === 0) {
    return {
      ok: false,
      error: "Speaking criterion scores are required.",
      statusCode: 400,
    };
  }

  const settings = await getAllSettings(dbInstance);
  let task1Band: number | null = null;
  let task2Band: number | null = null;
  let computedBand: number;

  if (input.module === "writing") {
    const res = calculateWritingBand(t1Scores, t2Scores, {
      task2Weight: settings.writing_task2_weight,
      rounding: settings.assessment_rounding,
    });
    task1Band = res.task1Band;
    task2Band = res.task2Band;
    computedBand = res.band;
  } else {
    computedBand = calculateSpeakingBand(spScores, settings.assessment_rounding);
  }

  let finalBand = computedBand;
  const hasOverride =
    input.bandOverride !== null && input.bandOverride !== undefined;
  if (hasOverride) {
    const ov = input.bandOverride!;
    if (ov < 0 || ov > 9 || Math.abs(ov * 2 - Math.round(ov * 2)) > 1e-9) {
      return {
        ok: false,
        error: "Override band must be between 0 and 9 in 0.5 increments.",
        statusCode: 400,
      };
    }
    if (!input.overrideReason?.trim()) {
      return {
        ok: false,
        error: "Override reason is required when manually adjusting final band.",
        statusCode: 400,
      };
    }
    finalBand = ov;
  }

  const now = input.now ?? Date.now();
  const existing = await dbInstance
    .select()
    .from(assessmentResults)
    .where(
      and(
        eq(assessmentResults.attemptId, attempt.id),
        eq(assessmentResults.module, input.module)
      )
    )
    .get();

  let assessmentId: string;
  if (existing) {
    assessmentId = existing.id;
    await dbInstance
      .update(assessmentResults)
      .set({
        assessorId: actor.id,
        status: input.publish ? "published" : "draft",
        task1Band,
        task2Band,
        band: finalBand,
        overrideReason: hasOverride ? input.overrideReason!.trim() : null,
        comments: input.comments?.trim() || null,
        strengths: input.strengths?.trim() || null,
        improvements: input.improvements?.trim() || null,
        publishedAt: input.publish ? existing.publishedAt ?? now : existing.publishedAt,
        updatedAt: now,
      })
      .where(eq(assessmentResults.id, assessmentId));
  } else {
    assessmentId = crypto.randomUUID();
    await dbInstance.insert(assessmentResults).values({
      id: assessmentId,
      attemptId: attempt.id,
      module: input.module,
      assessorId: actor.id,
      status: input.publish ? "published" : "draft",
      task1Band,
      task2Band,
      band: finalBand,
      overrideReason: hasOverride ? input.overrideReason!.trim() : null,
      comments: input.comments?.trim() || null,
      strengths: input.strengths?.trim() || null,
      improvements: input.improvements?.trim() || null,
      publishedAt: input.publish ? now : null,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const s of input.scores) {
    if (!critMap.has(s.criterionId)) continue;
    await dbInstance
      .insert(assessmentScores)
      .values({
        id: crypto.randomUUID(),
        assessmentId,
        criterionId: s.criterionId,
        score: s.score,
      })
      .onConflictDoUpdate({
        target: [assessmentScores.assessmentId, assessmentScores.criterionId],
        set: { score: s.score },
      });
  }

  if (input.publish) {
    await dbInstance
      .update(examAttempts)
      .set({
        status: "completed",
        bandScore: finalBand,
        updatedAt: now,
      })
      .where(eq(examAttempts.id, attempt.id));

    await createNotification(
      {
        userId: attempt.studentId,
        type: `${input.module}_assessed`,
        titleKey: `notifications.${input.module}_assessed`,
        params: { testTitle: test.title, band: finalBand.toFixed(1) },
        link: `/student/results/${attempt.parentAttemptId ?? attempt.id}`,
        dedupeKey: `assessed_${attempt.id}_${input.module}`,
        now,
      },
      dbInstance
    );

    if (attempt.parentAttemptId) {
      await recomputeFullMockParent(attempt.parentAttemptId, now, dbInstance);
      const updatedParent = await dbInstance
        .select({
          id: examAttempts.id,
          overallBand: examAttempts.overallBand,
          testId: examAttempts.testId,
        })
        .from(examAttempts)
        .where(eq(examAttempts.id, attempt.parentAttemptId))
        .get();
      if (updatedParent?.overallBand !== null && updatedParent?.overallBand !== undefined) {
        const parentTest = await dbInstance
          .select({ title: tests.title })
          .from(tests)
          .where(eq(tests.id, updatedParent.testId))
          .get();
        await createNotification(
          {
            userId: attempt.studentId,
            type: "overall_published",
            titleKey: "notifications.overall_published",
            params: {
              testTitle: parentTest?.title ?? "Full Mock Test",
              band: updatedParent.overallBand.toFixed(1),
            },
            link: `/student/results/${updatedParent.id}`,
            dedupeKey: `overall_pub_${updatedParent.id}`,
            now,
          },
          dbInstance
        );
      }
    }
  }

  await logActivity(
    {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: input.publish ? "assessment.publish" : "assessment.save_draft",
      targetType: "exam_attempt",
      targetId: attempt.id,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        module: input.module,
        band: finalBand,
        published: input.publish,
      },
      now,
    },
    dbInstance
  );

  return {
    ok: true,
    assessmentId,
    band: finalBand,
    task1Band,
    task2Band,
    published: input.publish,
  };
}
