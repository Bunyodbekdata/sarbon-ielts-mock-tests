import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { files, testSections } from "@/server/db/schema";
import { finalizeIfExpired } from "@/server/exam/engine";
import { parseHttpRange } from "@/server/http";
import { getStorage } from "@/server/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; sectionId: string }> }
) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, sectionId } = await context.params;
  const attempt = await finalizeIfExpired(id);
  if (!attempt || attempt.studentId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (attempt.status !== "in_progress") {
    return NextResponse.json(
      { error: "Audio is only available during an active examination" },
      { status: 403 }
    );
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

  if (!section || !section.audioFileId) {
    return NextResponse.json({ error: "Audio not found" }, { status: 404 });
  }

  const file = await db
    .select()
    .from(files)
    .where(eq(files.id, section.audioFileId))
    .get();
  if (!file) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const parsedRange = parseHttpRange(request.headers.get("range"), file.size);
  const storage = getStorage();

  try {
    const res = await storage.getStream(file.storageKey, parsedRange);
    const headers = new Headers();
    headers.set("Content-Type", file.mime || "audio/mpeg");
    headers.set("Cache-Control", "private, no-store");
    headers.set("Accept-Ranges", "bytes");

    if (res.range) {
      headers.set(
        "Content-Range",
        `bytes ${res.range.start}-${res.range.end}/${res.size}`
      );
      headers.set("Content-Length", String(res.range.end - res.range.start + 1));
      return new NextResponse(res.stream, { status: 206, headers });
    }

    headers.set("Content-Length", String(res.size));
    return new NextResponse(res.stream, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Audio unavailable" }, { status: 404 });
  }
}
