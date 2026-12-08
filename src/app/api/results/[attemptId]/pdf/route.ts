import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { canAccessAttempt } from "@/server/authz";
import { db } from "@/server/db";
import {
  assessmentCriteria,
  assessmentResults,
  assessmentScores,
  examAttempts,
  fullMockComponents,
  groupStudents,
  groups,
  questions,
  teacherFeedback,
  tests,
  users,
} from "@/server/db/schema";
import { generateResultPdfBuffer } from "@/server/pdf/ResultPdf";
import { getSetting } from "@/server/settings";
import { formatBand, formatDateTime } from "@/lib/utils";

export async function GET(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { attemptId } = await context.params;
  const allowed = await canAccessAttempt(user, attemptId);
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const attempt = await db
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, attemptId))
    .get();
  if (!attempt || attempt.status === "in_progress") {
    return NextResponse.json({ error: "Result not available" }, { status: 404 });
  }

  const test = await db
    .select()
    .from(tests)
    .where(eq(tests.id, attempt.testId))
    .get();
  const student = await db
    .select()
    .from(users)
    .where(eq(users.id, attempt.studentId))
    .get();
  const stuGroups = await db
    .select({ name: groups.name })
    .from(groupStudents)
    .innerJoin(groups, eq(groupStudents.groupId, groups.id))
    .where(eq(groupStudents.studentId, attempt.studentId));

  let listeningBand = "—";
  let readingBand = "—";
  let writingBand = "—";
  let speakingBand = "—";
  let overallBand = "Pending";
  let rawScoreLine: string | null = null;
  let speakingOmitted = false;
  const targetAttemptIds = [attempt.id];

  if (test?.module === "full_mock") {
    const [components, children] = await Promise.all([
      db
        .select()
        .from(fullMockComponents)
        .where(eq(fullMockComponents.fullMockTestId, test.id)),
      db
        .select()
        .from(examAttempts)
        .where(eq(examAttempts.parentAttemptId, attempt.id)),
    ]);

    const relatedTestIds = Array.from(
      new Set([
        ...components.map((c) => c.componentTestId),
        ...children.map((c) => c.testId),
      ])
    );
    const childTests =
      relatedTestIds.length > 0
        ? await db
            .select()
            .from(tests)
            .where(inArray(tests.id, relatedTestIds))
        : [];
    const ctMap = new Map(childTests.map((t) => [t.id, t]));

    const hasSpeakingComponent = components.some(
      (c) => ctMap.get(c.componentTestId)?.module === "speaking"
    );
    if (components.length > 0 && !hasSpeakingComponent) {
      speakingOmitted = true;
      speakingBand = "Coming soon";
    }

    for (const ch of children) {
      targetAttemptIds.push(ch.id);
      const ct = ctMap.get(ch.testId);
      if (!ct) continue;
      if (ct.module === "listening") listeningBand = formatBand(ch.bandScore);
      if (ct.module === "reading") readingBand = formatBand(ch.bandScore);
      if (ct.module === "writing" && ch.status !== "in_progress") {
        writingBand = "Waiting";
      }
      if (ct.module === "speaking" && ch.status !== "in_progress") {
        speakingBand = "Waiting";
      }
    }
    if (attempt.overallBand !== null) {
      overallBand = formatBand(attempt.overallBand);
    }
  } else if (test) {
    if (test.module === "listening" || test.module === "reading") {
      const qRows = await db
        .select({ id: questions.id })
        .from(questions)
        .where(eq(questions.testId, test.id));
      if (attempt.rawScore !== null && qRows.length > 0) {
        rawScoreLine = `${attempt.rawScore} / ${qRows.length}`;
      }
    }
    if (test.module === "listening") {
      listeningBand = formatBand(attempt.bandScore);
      overallBand = listeningBand;
    } else if (test.module === "reading") {
      readingBand = formatBand(attempt.bandScore);
      overallBand = readingBand;
    }
  }

  const pubAssessments = await db
    .select()
    .from(assessmentResults)
    .where(
      and(
        inArray(assessmentResults.attemptId, targetAttemptIds),
        eq(assessmentResults.status, "published")
      )
    );

  for (const a of pubAssessments) {
    if (a.module === "writing") {
      writingBand = formatBand(a.band);
      if (test?.module === "writing") overallBand = writingBand;
    }
    if (a.module === "speaking") {
      speakingBand = formatBand(a.band);
      if (test?.module === "speaking") overallBand = speakingBand;
    }
  }

  if (test?.module === "writing" && writingBand === "—") {
    writingBand = "Waiting";
    overallBand = "Pending";
  }
  if (test?.module === "speaking" && !speakingOmitted && speakingBand === "—") {
    speakingBand = "Waiting";
    overallBand = "Pending";
  }

  const criteriaBreakdown: Array<{
    module: string;
    name: string;
    score: number;
  }> = [];

  if (pubAssessments.length > 0) {
    const scores = await db
      .select({
        score: assessmentScores.score,
        critName: assessmentCriteria.nameEn,
        critModule: assessmentCriteria.module,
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
      );
    for (const s of scores) {
      criteriaBreakdown.push({
        module: s.critModule.replace(/_/g, " ").toUpperCase(),
        name: s.critName,
        score: s.score,
      });
    }
  }

  const fbRows = await db
    .select()
    .from(teacherFeedback)
    .where(
      and(
        inArray(teacherFeedback.attemptId, targetAttemptIds),
        eq(teacherFeedback.published, true)
      )
    );
  const feedbackComments = [
    ...pubAssessments.map((a) => a.comments).filter((c): c is string => Boolean(c)),
    ...fbRows.map((f) => f.body),
  ];

  const tz = await getSetting("timezone");
  const pdfBuffer = await generateResultPdfBuffer({
    studentId: student?.loginId ?? attempt.studentId,
    studentName: student?.fullName ?? "Student",
    groupName: stuGroups.map((g) => g.name).join(", ") || "—",
    examTitle: test?.title ?? "IELTS Mock Test",
    completedAtFormatted: formatDateTime(
      attempt.submittedAt ?? attempt.updatedAt,
      "en",
      tz
    ),
    listeningBand,
    readingBand,
    writingBand,
    speakingBand,
    overallBand,
    rawScoreLine,
    criteriaBreakdown,
    feedbackComments,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="sarbon-result-${attempt.id.slice(0, 8)}.pdf"`,
    },
  });
}
