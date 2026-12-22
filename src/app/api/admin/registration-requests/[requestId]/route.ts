import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { getClientMeta, verifyOrigin } from "@/server/http";
import {
  approveRegistrationRequestCore,
  rejectRegistrationRequestCore,
} from "@/server/registration";

const reviewSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    groupId: z.string().trim().min(1).optional(),
    teacherId: z.string().trim().nullable().optional(),
    loginId: z.string().trim().max(64).optional().or(z.literal("")),
    password: z.string().trim().min(4).max(128).optional().or(z.literal("")),
    targetBand: z.number().min(0).max(9).optional(),
  }),
  z.object({
    action: z.literal("reject"),
    reason: z.string().trim().max(300).nullable().optional(),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const { requestId } = await context.params;
  const meta = getClientMeta(request);

  if (parsed.data.action === "approve") {
    const res = await approveRegistrationRequestCore(
      actor,
      {
        requestId,
        groupId: parsed.data.groupId,
        teacherId: parsed.data.teacherId,
        loginId: parsed.data.loginId || undefined,
        password: parsed.data.password || undefined,
        targetBand: parsed.data.targetBand,
      },
      meta
    );
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.statusCode });
    }
    return NextResponse.json({
      ok: true,
      userId: res.userId,
      loginId: res.loginId,
      plainPassword: res.plainPassword,
      contact: res.contact,
      groupId: res.groupId,
      groupName: res.groupName,
    });
  }

  const res = await rejectRegistrationRequestCore(
    actor,
    {
      requestId,
      reason: parsed.data.reason ?? null,
    },
    meta
  );
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.statusCode });
  }
  return NextResponse.json({ ok: true });
}
