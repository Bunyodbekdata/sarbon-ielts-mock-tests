import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { GATE_COOKIE, signGateToken, verifyPassword } from "@/server/auth";
import { db } from "@/server/db";
import { loginAttempts } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { getSetting } from "@/server/settings";

const gateSchema = z.object({
  code: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ errorKey: "common.errorGeneric" }, { status: 403 });
  }

  const enabled = await getSetting("access_gate_enabled");
  const codeHash = await getSetting("access_gate_code_hash");
  if (!enabled || !codeHash) {
    return NextResponse.json({ ok: true, redirectTo: "/student/login" });
  }

  const { ip } = getClientMeta(request);
  const now = Date.now();
  const recent = await db
    .select({ id: loginAttempts.id })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.ip, ip),
        eq(loginAttempts.loginId, "__ACCESS_GATE__"),
        eq(loginAttempts.success, false),
        gte(loginAttempts.createdAt, now - 15 * 60_000)
      )
    );

  if (recent.length >= 15) {
    return NextResponse.json({ errorKey: "auth.rateLimited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ errorKey: "accessGate.invalidCode" }, { status: 400 });
  }

  const parsed = gateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ errorKey: "accessGate.invalidCode" }, { status: 400 });
  }

  const valid = await verifyPassword(codeHash, parsed.data.code.trim());
  if (!valid) {
    await db.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId: "__ACCESS_GATE__",
      ip,
      portal: "student",
      success: false,
      reason: "gate_invalid_code",
      createdAt: now,
    });
    return NextResponse.json({ errorKey: "accessGate.invalidCode" }, { status: 401 });
  }

  const token = signGateToken(now);
  const cookieStore = await cookies();
  cookieStore.set(GATE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return NextResponse.json({ ok: true, redirectTo: "/student" });
}
