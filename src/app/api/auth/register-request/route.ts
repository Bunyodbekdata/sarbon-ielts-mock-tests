import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientMeta, verifyOrigin } from "@/server/http";
import {
  setRegistrationRequestCookie,
  submitRegistrationRequestCore,
} from "@/server/registration";

const registerRequestSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(4).max(64),
  password: z.string().min(4).max(128).optional().or(z.literal("")),
  teacherId: z.string().trim().max(128).nullable().optional(),
  groupId: z.string().trim().min(1).max(128),
});

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ errorKey: "common.errorGeneric" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ errorKey: "common.errorGeneric" }, { status: 400 });
  }

  const parsed = registerRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ errorKey: "auth.regInvalidFields" }, { status: 400 });
  }

  const { ip, userAgent } = getClientMeta(request);
  const res = await submitRegistrationRequestCore({
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    password: parsed.data.password || null,
    teacherId: parsed.data.teacherId || null,
    groupId: parsed.data.groupId,
    ip,
    userAgent,
  });

  if (!res.ok) {
    return NextResponse.json(
      { errorKey: res.errorKey },
      { status: res.statusCode }
    );
  }

  await setRegistrationRequestCookie(res.requestId, res.rawStatusToken);

  return NextResponse.json({
    ok: true,
    request: res.summary,
  });
}
