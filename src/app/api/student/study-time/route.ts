import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { verifyOrigin } from "@/server/http";
import { recordStudyHeartbeatCore } from "@/server/study-time";

const heartbeatSchema = z.object({
  category: z.enum(["mock", "practice", "review", "general"]),
  seconds: z.number().min(5).max(90),
  activeSeconds: z.number().min(0).max(90).optional(),
  idleSeconds: z.number().min(0).max(90).optional(),
  actionsCount: z.number().int().min(0).max(500).optional(),
  module: z.enum(["listening", "reading", "writing", "speaking"]).optional(),
  attemptId: z.string().max(100).optional(),
  testTitle: z.string().max(200).optional(),
  sectionId: z.string().max(100).optional(),
  sectionTitle: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let user;
  try {
    user = await requireRole("student");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = heartbeatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const res = await recordStudyHeartbeatCore({
    studentId: user.id,
    category: parsed.data.category,
    seconds: parsed.data.seconds,
    activeSeconds: parsed.data.activeSeconds,
    idleSeconds: parsed.data.idleSeconds,
    actionsCount: parsed.data.actionsCount,
    module: parsed.data.module,
    attemptId: parsed.data.attemptId,
    testTitle: parsed.data.testTitle,
    sectionId: parsed.data.sectionId,
    sectionTitle: parsed.data.sectionTitle,
  });

  return NextResponse.json(res);
}
