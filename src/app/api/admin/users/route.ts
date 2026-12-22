import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { createManagedUser } from "@/server/admin/users";

const createUserSchema = z.object({
  role: z.enum(["student", "teacher"]),
  loginId: z.string().trim().max(64).optional(),
  password: z.string().trim().min(4).max(128).optional().or(z.literal("")),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().nullable().optional().or(z.literal("")),
  phone: z.string().trim().max(40).nullable().optional(),
  targetBand: z.number().min(0).max(9).optional(),
  canUploadTests: z.boolean().optional(),
  locale: z.enum(["en", "uz"]).optional(),
  groupIds: z.array(z.string().min(1)).optional(),
});

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let user;
  try {
    user = await requireRole("admin");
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

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid user payload" },
      { status: 400 }
    );
  }

  const meta = getClientMeta(request);
  const res = await createManagedUser(user, parsed.data, meta);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.statusCode });
  }

  return NextResponse.json({
    ok: true,
    userId: res.userId,
    loginId: res.loginId,
    activationCode: res.activationCode,
    expiresAt: res.expiresAt,
    directPasswordSet: res.directPasswordSet,
  });
}
