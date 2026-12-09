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
import { resolveMediaMime } from "@/server/storage/media";

const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_ASSET_BYTES = MAX_AUDIO_BYTES;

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

  const declaredMime = (fileEntry.type || "").split(";")[0]?.trim().toLowerCase();
  const declaredLength = Number.parseInt(
    request.headers.get("content-length") || "",
    10
  );
  if (!Number.isNaN(declaredLength) && declaredLength > MAX_ASSET_BYTES) {
    return NextResponse.json({ error: "Asset exceeds upload limit" }, { status: 413 });
  }
  const buf = Buffer.from(await fileEntry.arrayBuffer());
  if (buf.length === 0) {
    return NextResponse.json({ error: "Empty file" }, { status: 400 });
  }

  // The declared MIME type is only advisory: the stored type is derived from the
  // actual bytes so an upload cannot masquerade as audio/image and be served back
  // inline as markup.
  let mime = declaredMime;
  if (kind === "test_audio") {
    if (buf.length > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: "Audio exceeds 50 MB limit" }, { status: 400 });
    }
    const resolved = resolveMediaMime(declaredMime, buf, "audio");
    if (!resolved) {
      return NextResponse.json(
        { error: "Unsupported audio content (expected MP3, WAV, OGG, M4A or WebM)" },
        { status: 400 }
      );
    }
    mime = resolved;
  } else if (kind === "test_image") {
    if (buf.length > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Image exceeds 10 MB limit" }, { status: 400 });
    }
    const resolved = resolveMediaMime(declaredMime, buf, "image");
    if (!resolved) {
      return NextResponse.json(
        { error: "Unsupported image content (expected PNG, JPEG or WebP)" },
        { status: 400 }
      );
    }
    mime = resolved;
  } else if (kind === "test_pdf") {
    if (buf.length > MAX_PDF_BYTES) {
      return NextResponse.json({ error: "PDF exceeds 20 MB limit" }, { status: 400 });
    }
    const resolved = resolveMediaMime(declaredMime, buf, "pdf");
    if (!resolved) {
      return NextResponse.json({ error: "Invalid PDF file" }, { status: 400 });
    }
    mime = resolved;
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
