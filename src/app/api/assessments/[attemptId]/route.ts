import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { saveAssessmentCore } from "@/server/teacher/assessments";

const assessmentSchema = z.object({
  module: z.enum(["writing", "speaking"]),
  scores: z.array(
    z.object({
      criterionId: z.string().min(1),
      score: z.number().int().min(0).max(9),
    })
  ),
  bandOverride: z.number().min(0).max(9).nullable().optional(),
  overrideReason: z.string().max(500).optional(),
  comments: z.string().max(4000).optional(),
  strengths: z.string().max(2000).optional(),
  improvements: z.string().max(2000).optional(),
  publish: z.boolean(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let user;
  try {
    user = await requireRole(["teacher", "admin"]);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = assessmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid assessment payload" }, { status: 400 });
  }

  const { attemptId } = await context.params;
  const meta = getClientMeta(request);
  const res = await saveAssessmentCore(
    user,
    {
      attemptId,
      ...parsed.data,
    },
    meta
  );

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.statusCode });
  }

  return NextResponse.json({
    ok: true,
    assessmentId: res.assessmentId,
    band: res.band,
    task1Band: res.task1Band,
    task2Band: res.task2Band,
    published: res.published,
  });
}
