import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { platformSettings, users } from "@/server/db/schema";
import {
  createSessionRecord,
  SESSION_COOKIE,
  sha256Hex,
} from "@/server/auth";
import { getClientMeta } from "@/server/http";
import { logActivity } from "@/server/audit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const key = reqUrl.searchParams.get("key")?.trim() ?? "";
  const origin = process.env.APP_URL || reqUrl.origin;

  if (!key || key.length < 24) {
    return NextResponse.redirect(new URL("/teacher/login", origin));
  }

  const settingRow = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, "teacher_magic_login"))
    .get();

  if (!settingRow) {
    return NextResponse.redirect(new URL("/teacher/login", origin));
  }

  let cfg: { tokenHash?: string; userId?: string } = {};
  try {
    cfg = JSON.parse(settingRow.valueJson);
  } catch {
    return NextResponse.redirect(new URL("/teacher/login", origin));
  }

  if (!cfg.tokenHash || !cfg.userId) {
    return NextResponse.redirect(new URL("/teacher/login", origin));
  }

  const providedHash = sha256Hex(key);
  const a = Buffer.from(providedHash, "utf8");
  const b = Buffer.from(cfg.tokenHash, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.redirect(new URL("/teacher/login", origin));
  }

  const teacher = await db
    .select()
    .from(users)
    .where(eq(users.id, cfg.userId))
    .get();

  if (!teacher || teacher.role !== "teacher" || teacher.status !== "active") {
    return NextResponse.redirect(new URL("/teacher/login", origin));
  }

  const now = Date.now();
  const { ip, userAgent } = getClientMeta(request);
  const { rawToken, expiresAt } = await createSessionRecord(
    teacher.id,
    "teacher",
    { ip, userAgent, now }
  );

  await db
    .update(users)
    .set({
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: now,
      updatedAt: now,
    })
    .where(eq(users.id, teacher.id));

  await logActivity({
    actorUserId: teacher.id,
    actorRole: "teacher",
    action: "auth.teacher_magic_link",
    targetType: "user",
    targetId: teacher.id,
    ip,
    userAgent,
    now,
  });

  const response = NextResponse.redirect(new URL("/teacher", origin));
  response.cookies.set(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
  response.headers.set("Cache-Control", "no-store, private");
  return response;
}
