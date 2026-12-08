import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth";
import { saveAnswersBatch } from "@/server/exam/engine";
import { verifyOrigin } from "@/server/http";

const answerValueSchema = z.union([
  z.string().max(1000),
  z.array(z.string().max(200)).max(20),
  z.number(),
  z.boolean(),
  z.null(),
]);

const answersSchema = z.object({
  clientSessionId: z.string().max(128).optional(),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1).max(128),
        answer: answerValueSchema.optional().default(null),
        flagged: z.boolean().optional(),
        clientSeq: z.number().int().nonnegative(),
      })
    )
    .max(100)
    .optional(),
  writingTasks: z
    .array(
      z.object({
        sectionId: z.string().min(1).max(128),
        taskNumber: z.number().int().min(1).max(2),
        responseText: z.string().max(100_000),
      })
    )
    .max(4)
    .optional(),
  annotations: z
    .array(
      z.object({
        sectionId: z.string().min(1).max(128),
        highlights: z.array(z.unknown()).max(200),
        notes: z.array(z.unknown()).max(200),
      })
    )
    .max(20)
    .optional(),
});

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = answersSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { id } = await context.params;
  const result = await saveAnswersBatch(id, user.id, parsed.data);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.statusCode }
    );
  }

  return NextResponse.json({ ok: true, savedAt: result.savedAt });
}
