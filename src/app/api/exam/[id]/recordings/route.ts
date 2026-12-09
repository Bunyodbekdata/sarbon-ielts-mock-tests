import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import {
  audioRecordings,
  files,
  speakingSubmissions,
  testSections,
} from "@/server/db/schema";
import { finalizeIfExpired } from "@/server/exam/engine";
import { verifyOrigin } from "@/server/http";
import { getStorage } from "@/server/storage";
import { extensionForMime, resolveMediaMime } from "@/server/storage/media";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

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

  const { id } = await context.params;
  const attempt = await finalizeIfExpired(id);
  if (!attempt || attempt.studentId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (attempt.status !== "in_progress") {
    return NextResponse.json(
      { error: "Examination already submitted" },
      { status: 409 }
    );
  }

  const declaredContentLength = Number.parseInt(
    request.headers.get("content-length") || "",
    10
  );
  if (!Number.isNaN(declaredContentLength) && declaredContentLength > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "Invalid audio size" }, { status: 413 });
  }

  const formData = await request.formData();
  const audioFile = formData.get("file");
  const sectionId = String(formData.get("sectionId") || "");
  const questionIndex = Number.parseInt(
    String(formData.get("questionIndex") || "0"),
    10
  );
  const durationMsRaw = Number.parseInt(
    String(formData.get("durationMs") || "0"),
    10
  );

  if (!(audioFile instanceof Blob) || !sectionId || Number.isNaN(questionIndex)) {
    return NextResponse.json({ error: "Invalid recording upload" }, { status: 400 });
  }
  if (audioFile.size <= 0 || audioFile.size > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "Invalid audio size" }, { status: 400 });
  }

  const section = await db
    .select()
    .from(testSections)
    .where(
      and(
        eq(testSections.id, sectionId),
        eq(testSections.testId, attempt.testId)
      )
    )
    .get();
  if (!section) {
    return NextResponse.json({ error: "Invalid section" }, { status: 400 });
  }

  let spSub = await db
    .select()
    .from(speakingSubmissions)
    .where(eq(speakingSubmissions.attemptId, attempt.id))
    .get();
  if (!spSub) {
    const newId = crypto.randomUUID();
    await db.insert(speakingSubmissions).values({
      id: newId,
      attemptId: attempt.id,
      status: "recording",
    });
    spSub = {
      id: newId,
      attemptId: attempt.id,
      status: "recording",
      submittedAt: null,
    };
  }

  const buf = Buffer.from(await audioFile.arrayBuffer());
  // Sniff the bytes and persist the canonical type: the client-declared MIME is
  // never trusted, otherwise an HTML payload could be stored in an audio slot.
  const mime = resolveMediaMime(audioFile.type || "", buf, "audio");
  if (!mime) {
    return NextResponse.json(
      { error: "Unsupported audio format" },
      { status: 400 }
    );
  }
  const ext = extensionForMime(mime);
  const key = `speaking-audio/${attempt.id}/${sectionId}-${questionIndex}.${ext}`;
  const storage = getStorage();
  const putRes = await storage.put(key, buf, { contentType: mime });

  const now = Date.now();
  const fileId = crypto.randomUUID();
  await db.insert(files).values({
    id: fileId,
    storageKey: key,
    originalName: `speaking-s${section.orderIndex + 1}-q${questionIndex + 1}.${ext}`,
    mime,
    size: putRes.size,
    sha256: putRes.sha256,
    kind: "speaking_audio",
    ownerUserId: user.id,
    testId: attempt.testId,
    createdAt: now,
  });

  const existingRec = await db
    .select()
    .from(audioRecordings)
    .where(
      and(
        eq(audioRecordings.submissionId, spSub.id),
        eq(audioRecordings.sectionId, sectionId),
        eq(audioRecordings.questionIndex, questionIndex)
      )
    )
    .get();

  if (existingRec) {
    await db
      .update(audioRecordings)
      .set({
        fileId,
        durationMs: Number.isNaN(durationMsRaw) ? null : durationMsRaw,
        mime,
        size: putRes.size,
        uploadStatus: "uploaded",
        sha256: putRes.sha256,
      })
      .where(eq(audioRecordings.id, existingRec.id));
  } else {
    await db.insert(audioRecordings).values({
      id: crypto.randomUUID(),
      submissionId: spSub.id,
      sectionId,
      questionIndex,
      fileId,
      durationMs: Number.isNaN(durationMsRaw) ? null : durationMsRaw,
      mime,
      size: putRes.size,
      uploadStatus: "uploaded",
      sha256: putRes.sha256,
      createdAt: now,
    });
  }

  return NextResponse.json({
    ok: true,
    fileId,
    sectionId,
    questionIndex,
    uploadStatus: "uploaded",
  });
}
