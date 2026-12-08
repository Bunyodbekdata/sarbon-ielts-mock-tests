import crypto from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { parseBuffer } from "music-metadata";
import { AuthError, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import { files, teacherProfiles } from "@/server/db/schema";
import { verifyOrigin } from "@/server/http";
import { getStorage } from "@/server/storage";

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/ogg",
  "audio/mp4",
  "audio/webm",
]);

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export async function POST(request: Request) {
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

  if (user.role === "teacher") {
    const prof = await db
      .select({ canUploadTests: teacherProfiles.canUploadTests })
      .from(teacherProfiles)
      .where(eq(teacherProfiles.userId, user.id))
      .get();
    if (prof && !prof.canUploadTests) {
      return NextResponse.json(
        { error: "You do not have permission to upload test assets." },
        { status: 403 }
      );
    }
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form" }, { status: 400 });
  }

  const fileEntry = form.get("file");
  const kind = String(form.get("kind") ?? "");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }
  if (kind !== "test_audio" && kind !== "test_image" && kind !== "test_pdf") {
    return NextResponse.json({ error: "Invalid asset kind" }, { status: 400 });
  }

  const mime = (fileEntry.type || "").split(";")[0]?.trim().toLowerCase();
  const buf = Buffer.from(await fileEntry.arrayBuffer());
  if (buf.length === 0) {
    return NextResponse.json({ error: "Empty file" }, { status: 400 });
  }

  if (kind === "test_audio") {
    if (buf.length > 50 * 1024 * 1024) {
      return NextResponse.json({ error: "Audio exceeds 50 MB limit" }, { status: 400 });
    }
    if (!ALLOWED_AUDIO_MIMES.has(mime)) {
      return NextResponse.json({ error: `Unsupported audio MIME: ${mime}` }, { status: 400 });
    }
  } else if (kind === "test_image") {
    if (buf.length > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "Image exceeds 10 MB limit" }, { status: 400 });
    }
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return NextResponse.json({ error: `Unsupported image MIME: ${mime}` }, { status: 400 });
    }
  } else if (kind === "test_pdf") {
    if (buf.length > 20 * 1024 * 1024) {
      return NextResponse.json({ error: "PDF exceeds 20 MB limit" }, { status: 400 });
    }
    const isPdfMagic = buf.subarray(0, 5).toString("ascii") === "%PDF-";
    if (!isPdfMagic) {
      return NextResponse.json({ error: "Invalid PDF file" }, { status: 400 });
    }
  }

  let durationMs: number | null = null;
  if (kind === "test_audio") {
    try {
      const meta = await parseBuffer(buf, { mimeType: mime });
      if (meta.format.duration) {
        durationMs = Math.round(meta.format.duration * 1000);
      }
    } catch {
      durationMs = null;
    }
  }

  const ext = path.extname(fileEntry.name || "") || ".bin";
  const fileId = crypto.randomUUID();
  const storageKey = `test-assets/uploads/${fileId}${ext}`;
  const putRes = await getStorage().put(storageKey, buf, { contentType: mime });

  await db.insert(files).values({
    id: fileId,
    storageKey: putRes.key,
    originalName: fileEntry.name || `asset${ext}`,
    mime,
    size: putRes.size,
    sha256: putRes.sha256,
    kind,
    ownerUserId: user.id,
    testId: null,
    createdAt: Date.now(),
  });

  return NextResponse.json({
    ok: true,
    fileId,
    originalName: fileEntry.name || `asset${ext}`,
    mime,
    size: putRes.size,
    durationMs,
  });
}
