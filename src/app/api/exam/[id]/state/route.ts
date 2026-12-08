import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { serializeExamState } from "@/server/exam/engine";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const state = await serializeExamState(id, user.id);
  if (!state) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(state, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
