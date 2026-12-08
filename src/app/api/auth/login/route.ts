import { NextResponse } from "next/server";
import { z } from "zod";
import { loginWithPasswordCore, setSessionCookie } from "@/server/auth";
import { getClientMeta, verifyOrigin } from "@/server/http";

const loginSchema = z.object({
  portal: z.enum(["student", "teacher", "admin"]),
  loginId: z.string().min(1).max(128),
  password: z.string().min(1).max(256),
});

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ errorKey: "common.errorGeneric" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ errorKey: "auth.invalidCredentials" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ errorKey: "auth.invalidCredentials" }, { status: 400 });
  }

  const { ip, userAgent } = getClientMeta(request);
  const result = await loginWithPasswordCore({
    portal: parsed.data.portal,
    loginId: parsed.data.loginId,
    password: parsed.data.password,
    ip,
    userAgent,
  });

  if (!result.ok) {
    return NextResponse.json(
      { errorKey: result.errorKey },
      { status: result.statusCode }
    );
  }

  await setSessionCookie(result.rawToken, result.expiresAt);
  return NextResponse.json({
    ok: true,
    redirectTo: result.redirectTo,
  });
}
