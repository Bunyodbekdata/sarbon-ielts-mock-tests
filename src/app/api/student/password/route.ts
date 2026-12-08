import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import {
  getCurrentUser,
  hashPassword,
  SESSION_COOKIE,
  sha256Hex,
  verifyPassword,
} from "@/server/auth";
import { logActivity } from "@/server/audit";
import { db } from "@/server/db";
import { sessions, users } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(256),
});

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { errorKey: "auth.passwordTooShort" },
      { status: 400 }
    );
  }

  const dbUser = await db
    .select()
    .from(users)
    .where(eq(users.id, user.id))
    .get();
  if (!dbUser || !dbUser.passwordHash) {
    return NextResponse.json({ errorKey: "auth.invalidCredentials" }, { status: 400 });
  }

  const valid = await verifyPassword(
    dbUser.passwordHash,
    parsed.data.currentPassword
  );
  if (!valid) {
    return NextResponse.json(
      { errorKey: "auth.invalidCredentials" },
      { status: 401 }
    );
  }

  const now = Date.now();
  const cookieStore = await cookies();
  const currentRawToken = cookieStore.get(SESSION_COOKIE)?.value;
  const currentSessionHash = currentRawToken ? sha256Hex(currentRawToken) : null;
  const newPasswordHash = await hashPassword(parsed.data.newPassword);

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        passwordHash: newPasswordHash,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    if (currentSessionHash) {
      await tx
        .delete(sessions)
        .where(
          and(
            eq(sessions.userId, user.id),
            ne(sessions.id, currentSessionHash)
          )
        );
    } else {
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
    }
  });

  const { ip, userAgent } = getClientMeta(request);
  await logActivity({
    actorUserId: user.id,
    actorRole: user.role,
    action: "auth.password_changed",
    targetType: "user",
    targetId: user.id,
    ip,
    userAgent,
    now,
  });

  return NextResponse.json({ ok: true });
}
