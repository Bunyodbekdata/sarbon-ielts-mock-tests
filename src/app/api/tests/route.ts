import { NextResponse } from "next/server";
import { AuthError, requireRole } from "@/server/authz";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { getTeacherTestsList } from "@/server/teacher/queries";
import {
  createTestFromPayload,
  createTestPayloadSchema,
} from "@/server/tests/creator";

export async function GET() {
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

  const list = await getTeacherTestsList(user);
  return NextResponse.json({ ok: true, tests: list });
}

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = createTestPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid test payload" },
      { status: 400 }
    );
  }

  const meta = getClientMeta(request);
  const res = await createTestFromPayload(user, parsed.data, meta);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.statusCode });
  }

  return NextResponse.json({
    ok: true,
    testId: res.testId,
    status: res.status,
  });
}
