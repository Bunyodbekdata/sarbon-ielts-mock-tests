import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getUserFromSessionToken,
  revokeSessionByToken,
  SESSION_COOKIE,
} from "@/server/auth";
import { logActivity } from "@/server/audit";
import { getClientMeta, verifyOrigin } from "@/server/http";

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (rawToken) {
    const user = await getUserFromSessionToken(rawToken);
    await revokeSessionByToken(rawToken);
    if (user) {
      const { ip, userAgent } = getClientMeta(request);
      await logActivity({
        actorUserId: user.id,
        actorRole: user.role,
        action: "auth.logout",
        targetType: "user",
        targetId: user.id,
        ip,
        userAgent,
      });
    }
  }

  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
