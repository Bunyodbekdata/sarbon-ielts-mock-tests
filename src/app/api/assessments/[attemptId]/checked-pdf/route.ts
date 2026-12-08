import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { AuthError, canAccessAttempt, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import { assessmentResults, examAttempts, files, tests } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { getStorage } from "@/server/storage";
import { logActivity } from "@/server/audit";

const MAX_CHECKED_PDF_BYTES = 15 * 1024 * 1024;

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

  const { attemptId } = await context.params;
  if (!(await canAccessAttempt(user, attemptId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const attempt = await db
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, attemptId))
    .get();
  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  const test = await db
    .select({ id: tests.id, module: tests.module })
    .from(tests)
    .where(eq(tests.id, attempt.testId))
    .get();
  if (!test || (test.module !== "writing" && test.module !== "speaking")) {
    return NextResponse.json(
      { error: "Checked PDF is only supported for Writing/Speaking attempts" },
      { status: 400 }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form" }, { status: 400 });
  }

  const fileEntry = form.get("file");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json({ error: "PDF file is required" }, { status: 400 });
  }

  if (fileEntry.size <= 0 || fileEntry.size > MAX_CHECKED_PDF_BYTES) {
    return NextResponse.json(
      { error: "PDF must be between 1 byte and 15 MB" },
      { status: 400 }
    );
  }

  const buf = Buffer.from(await fileEntry.arrayBuffer());
  const isPdfMagic = buf.subarray(0, 5).toString("ascii") === "%PDF-";
  if (!isPdfMagic) {
    return NextResponse.json(
      { error: "Uploaded file is not a valid PDF" },
      { status: 400 }
    );
  }

  const now = Date.now();
  const storageKey = `checked-pdfs/${attemptId}-${crypto.randomUUID()}.pdf`;
  const putRes = await getStorage().put(storageKey, buf, {
    contentType: "application/pdf",
  });

  const fileId = crypto.randomUUID();
  await db.insert(files).values({
    id: fileId,
    storageKey: putRes.key,
    originalName: fileEntry.name || `checked-${attemptId.slice(0, 8)}.pdf`,
    mime: "application/pdf",
    size: putRes.size,
    sha256: putRes.sha256,
    kind: "checked_pdf",
    ownerUserId: user.id,
    testId: test.id,
    createdAt: now,
  });

  const existingAssessment = await db
    .select()
    .from(assessmentResults)
    .where(
      and(
        eq(assessmentResults.attemptId, attemptId),
        eq(assessmentResults.module, test.module)
      )
    )
    .get();

  if (existingAssessment) {
    await db
      .update(assessmentResults)
      .set({ checkedPdfFileId: fileId, updatedAt: now })
      .where(eq(assessmentResults.id, existingAssessment.id));
  } else {
    await db.insert(assessmentResults).values({
      id: crypto.randomUUID(),
      attemptId,
      module: test.module,
      assessorId: user.id,
      status: "draft",
      checkedPdfFileId: fileId,
      createdAt: now,
      updatedAt: now,
    });
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "assessment.upload_checked_pdf",
    targetType: "exam_attempt",
    targetId: attemptId,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { fileId },
    now,
  });

  return NextResponse.json({ ok: true, fileId });
}
