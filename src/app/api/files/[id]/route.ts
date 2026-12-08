import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { canAccessFile } from "@/server/authz";
import { db } from "@/server/db";
import { files } from "@/server/db/schema";
import { parseHttpRange } from "@/server/http";
import { getStorage } from "@/server/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const allowed = await canAccessFile(user, id);
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const file = await db.select().from(files).where(eq(files.id, id)).get();
  if (!file) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const rangeHeader = request.headers.get("range");
  const parsedRange = parseHttpRange(rangeHeader, file.size);
  const storage = getStorage();

  try {
    const result = await storage.getStream(file.storageKey, parsedRange);
    const headers = new Headers();
    headers.set("Content-Type", file.mime || result.contentType || "application/octet-stream");
    headers.set("Cache-Control", "private, no-store");
    headers.set("Accept-Ranges", "bytes");
    const url = new URL(request.url);
    const forceDownload = url.searchParams.get("download") === "1";
    const safeName = (file.originalName || "file")
      .replace(/[\r\n]/g, "")
      .trim() || "file";
    const asciiFallback =
      safeName
        .replace(/["\\]/g, "")
        .replace(/[^\x20-\x7E]/g, "_")
        .trim() || "file";
    const encodedUtf8 = encodeURIComponent(safeName).replace(
      /[!'()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
    );
    headers.set(
      "Content-Disposition",
      `${forceDownload ? "attachment" : "inline"}; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`
    );

    if (result.range) {
      const { start, end } = result.range;
      headers.set("Content-Range", `bytes ${start}-${end}/${result.size}`);
      headers.set("Content-Length", String(end - start + 1));
      return new NextResponse(result.stream, { status: 206, headers });
    }

    headers.set("Content-Length", String(result.size));
    return new NextResponse(result.stream, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "File unavailable" }, { status: 404 });
  }
}
