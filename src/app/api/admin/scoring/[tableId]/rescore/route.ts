import { NextResponse } from "next/server";
import { AuthError, requireRole } from "@/server/authz";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { rescoreBandTableCore } from "@/server/admin/users";

export async function POST(
  request: Request,
  context: { params: Promise<{ tableId: string }> }
) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { tableId } = await context.params;
  const meta = getClientMeta(request);
  const res = await rescoreBandTableCore(actor, tableId, meta);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.statusCode });
  }

  return NextResponse.json({ ok: true, rescoredAttempts: res.rescoredAttempts });
}
