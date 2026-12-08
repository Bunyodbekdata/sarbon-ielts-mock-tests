import { NextResponse } from "next/server";
import { z } from "zod";
import { activateWithCodeCore, setSessionCookie } from "@/server/auth";
import { getClientMeta, verifyOrigin } from "@/server/http";

const activateSchema = z.object({
  portal: z.enum(["student", "teacher"]),
  loginId: z.string().min(1).max(128),
  code: z.string().min(4).max(32),
  newPassword: z.string().min(8).max(256),
});

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ errorKey: "common.errorGeneric" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { errorKey: "auth.invalidActivationCode" },
      { status: 400 }
    );
  }

  const parsed = activateSchema.safeParse(body);
  if (!parsed.success) {
    const isPasswordIssue = parsed.error.issues.some((i) =>
      i.path.includes("newPassword")
    );
    return NextResponse.json(
      {
        errorKey: isPasswordIssue
          ? "auth.passwordTooShort"
          : "auth.invalidActivationCode",
      },
      { status: 400 }
    );
  }

  const { ip, userAgent } = getClientMeta(request);
  const result = await activateWithCodeCore({
    portal: parsed.data.portal,
    loginId: parsed.data.loginId,
    code: parsed.data.code,
    newPassword: parsed.data.newPassword,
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
