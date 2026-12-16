import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth";
import { startAttempt, startPracticeAttempt } from "@/server/exam/engine";
import { verifyOrigin } from "@/server/http";

const startSchema = z
  .object({
    assignmentId: z.string().min(1).optional(),
    testId: z.string().min(1).optional(),
    clientSessionId: z.string().max(128).optional(),
  })
  .refine((v) => Boolean(v.assignmentId || v.testId), {
    message: "assignmentId or testId is required",
  });

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = startSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const result = parsed.data.assignmentId
    ? await startAttempt({
        assignmentId: parsed.data.assignmentId,
        studentId: user.id,
        clientSessionId: parsed.data.clientSessionId,
      })
    : await startPracticeAttempt({
        testId: parsed.data.testId!,
        studentId: user.id,
        clientSessionId: parsed.data.clientSessionId,
      });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.statusCode }
    );
  }

  return NextResponse.json({
    ok: true,
    attemptId: result.attemptId,
    resumed: result.resumed,
  });
}
