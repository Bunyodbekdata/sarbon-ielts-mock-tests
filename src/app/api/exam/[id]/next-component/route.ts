import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { startNextMockComponent } from "@/server/exam/engine";
import { verifyOrigin } from "@/server/http";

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
  const result = await startNextMockComponent(id, user.id);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.statusCode }
    );
  }

  return NextResponse.json({ ok: true, childAttemptId: result.childAttemptId });
}
