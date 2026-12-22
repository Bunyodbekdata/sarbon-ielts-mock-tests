import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { verifyOrigin } from "@/server/http";
import { recordStudyHeartbeatCore } from "@/server/study-time";

const heartbeatSchema = z.object({
  category: z.enum(["mock", "practice", "review", "general"]),
  seconds: z.number().min(5).max(90),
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
  });

  return NextResponse.json(res);
}
