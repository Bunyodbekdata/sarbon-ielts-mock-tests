import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { setSessionCookie } from "@/server/auth";
import { getClientMeta, verifyOrigin } from "@/server/http";
import {
  REG_REQUEST_COOKIE,
  checkRegistrationRequestStatusCore,
  clearRegistrationRequestCookie,
} from "@/server/registration";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(REG_REQUEST_COOKIE)?.value;
  if (!rawCookie) {
    return NextResponse.json(
      { found: false },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const { ip, userAgent } = getClientMeta(request);
  const res = await checkRegistrationRequestStatusCore(rawCookie, {
    ip,
    userAgent,
  });

  if (!res.found) {
    await clearRegistrationRequestCookie();
    return NextResponse.json(
      { found: false },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (res.autoSignIn) {
    await setSessionCookie(res.autoSignIn.rawToken, res.autoSignIn.expiresAt);
    await clearRegistrationRequestCookie();
    return NextResponse.json(
      {
        found: true,
        request: res.summary,
        autoSignedIn: true,
        redirectTo: res.autoSignIn.redirectTo,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      found: true,
      request: res.summary,
      autoSignedIn: false,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await clearRegistrationRequestCookie();
  return NextResponse.json({ ok: true });
}
