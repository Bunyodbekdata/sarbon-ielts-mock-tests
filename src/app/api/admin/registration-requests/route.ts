import { NextResponse } from "next/server";
import { AuthError, requireRole } from "@/server/authz";
import { listRegistrationRequestsAdmin } from "@/server/registration";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireRole("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const requests = await listRegistrationRequestsAdmin();
  return NextResponse.json({ requests }, { headers: { "Cache-Control": "no-store" } });
}
