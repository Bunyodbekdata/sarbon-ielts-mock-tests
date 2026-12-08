import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth";
import { submitAttemptCore } from "@/server/exam/engine";
import { verifyOrigin } from "@/server/http";

const submitSchema = z
  .object({
    reason: z.string().max(64).optional(),
  })
  .optional();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown = undefined;
  try {
    const text = await request.text();
    if (text) body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = submitSchema.safeParse(body);
  const { id } = await context.params;
  const result = await submitAttemptCore(id, {
    studentId: user.id,
    reason: parsed.success ? parsed.data?.reason : "student_submit",
    auto: parsed.success && parsed.data?.reason === "timeout",
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.statusCode }
    );
  }

  return NextResponse.json({
    ok: true,
    alreadySubmitted: result.alreadySubmitted,
    attempt: {
      id: result.attempt.id,
      status: result.attempt.status,
      rawScore: result.attempt.rawScore,
      bandScore: result.attempt.bandScore,
      submittedAt: result.attempt.submittedAt,
    },
  });
}
