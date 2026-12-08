import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { attemptEvents, examAttempts } from "@/server/db/schema";
import { verifyOrigin } from "@/server/http";

const eventSchema = z.object({
  type: z.enum([
    "visibility_hidden",
    "resume",
    "reconnect",
    "seek_blocked",
    "pause_blocked",
    "device_change",
    "recording_interrupted",
    "paste",
    "audio_start",
  ]),
  meta: z.record(z.string(), z.unknown()).optional(),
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

  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }

  const { id } = await context.params;
  const attempt = await db
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, id))
    .get();

  if (!attempt || attempt.studentId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const now = Date.now();
  if (parsed.data.type === "audio_start") {
    await db
      .update(examAttempts)
      .set({ audioStartedAt: now, updatedAt: now })
      .where(
        and(
          eq(examAttempts.id, attempt.id),
          eq(examAttempts.status, "in_progress"),
          isNull(examAttempts.audioStartedAt)
        )
      );
    const updated = await db
      .select({ audioStartedAt: examAttempts.audioStartedAt })
      .from(examAttempts)
      .where(eq(examAttempts.id, attempt.id))
      .get();
    return NextResponse.json({
      ok: true,
      audioStartedAt: updated?.audioStartedAt ?? now,
    });
  }

  await db.insert(attemptEvents).values({
    id: crypto.randomUUID(),
    attemptId: attempt.id,
    type: parsed.data.type,
    metaJson: JSON.stringify(parsed.data.meta ?? {}),
    createdAt: now,
  });

  return NextResponse.json({ ok: true });
}
