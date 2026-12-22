import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, desc, eq, gte, isNull, or } from "drizzle-orm";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { db, type DB } from "./db";
import {
  activationTokens,
  loginAttempts,
  registrationRequests,
  sessions,
  studentProfiles,
  users,
} from "./db/schema";
import { isPhoneLike, normalizePhone, phoneToLoginId } from "@/lib/phone";
import { logActivity } from "./audit";
import { getSetting } from "./settings";

export const SESSION_COOKIE = "sarbon_session";
export const GATE_COOKIE = "sarbon_gate";
export type UserRole = "student" | "teacher" | "admin";

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  loginId: string;
  fullName: string;
  locale: "en" | "uz";
  status: "pending_activation" | "active" | "deactivated";
  isDemo: boolean;
}

// Precomputed valid argon2id hash for constant-time unknown-user verification
let cachedDummyHash: string | null = null;
async function getDummyHash(): Promise<string> {
  if (!cachedDummyHash) {
    cachedDummyHash = await argonHash("sarbon-dummy-timing-guard-2026");
  }
  return cachedDummyHash;
}

export async function hashPassword(password: string): Promise<string> {
  return argonHash(password);
}

export async function verifyPassword(
  storedHash: string,
  password: string
): Promise<boolean> {
  try {
    return await argonVerify(storedHash, password);
  } catch {
    return false;
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function getAuthSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET is required in production");
  }
  return s || "dev-only-insecure-secret-key-sarbon-2026";
}

export function signGateToken(now = Date.now()): string {
  const payload = `gate.${now}`;
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifyGateToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "gate") return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("hex");
  const a = Buffer.from(parts[2], "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function createSessionRecord(
  userId: string,
  role: UserRole,
  meta: { ip?: string; userAgent?: string; now?: number },
  dbInstance: DB = db
) {
  const now = meta.now ?? Date.now();
  const hours =
    role === "admin"
      ? await getSetting("session_hours_admin", dbInstance)
      : await getSetting("session_hours_student_teacher", dbInstance);
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = now + hours * 3600_000;

  await dbInstance.insert(sessions).values({
    id: tokenHash,
    userId,
    expiresAt,
    lastSeenAt: now,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    createdAt: now,
  });

  return { rawToken, expiresAt };
}

export async function setSessionCookie(rawToken: string, expiresAt: number) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function revokeSessionByToken(
  rawToken: string,
  dbInstance: DB = db
): Promise<void> {
  const tokenHash = sha256Hex(rawToken);
  await dbInstance.delete(sessions).where(eq(sessions.id, tokenHash));
}

export async function getUserFromSessionToken(
  rawToken: string | undefined | null,
  dbInstance: DB = db,
  now = Date.now()
): Promise<AuthenticatedUser | null> {
  if (!rawToken) return null;
  const tokenHash = sha256Hex(rawToken);
  const row = await dbInstance
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      userId: users.id,
      role: users.role,
      loginId: users.loginId,
      fullName: users.fullName,
      locale: users.locale,
      status: users.status,
      isDemo: users.isDemo,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, tokenHash))
    .get();

  if (!row || row.expiresAt <= now || row.status !== "active") {
    if (row && row.expiresAt <= now) {
      await dbInstance.delete(sessions).where(eq(sessions.id, tokenHash));
    }
    return null;
  }

  // Sliding refresh every 15 minutes
  if (now - row.lastSeenAt > 15 * 60_000) {
    const hours =
      row.role === "admin"
        ? await getSetting("session_hours_admin", dbInstance)
        : await getSetting("session_hours_student_teacher", dbInstance);
    await dbInstance
      .update(sessions)
      .set({
        lastSeenAt: now,
        expiresAt: now + hours * 3600_000,
      })
      .where(eq(sessions.id, tokenHash));
  }

  return {
    id: row.userId,
    role: row.role,
    loginId: row.loginId,
    fullName: row.fullName,
    locale: row.locale,
    status: row.status,
    isDemo: row.isDemo,
  };
}

export const getCurrentUser = cache(async (): Promise<AuthenticatedUser | null> => {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSessionToken(rawToken);
});

export interface LoginInput {
  portal: UserRole;
  loginId: string;
  password: string;
  ip: string;
  userAgent: string;
  now?: number;
}

export type LoginResult =
  | {
      ok: true;
      user: AuthenticatedUser;
      rawToken: string;
      expiresAt: number;
      redirectTo: string;
    }
  | {
      ok: false;
      errorKey: string;
      statusCode: number;
    };

export async function loginWithPasswordCore(
  input: LoginInput,
  dbInstance: DB = db
): Promise<LoginResult> {
  const now = input.now ?? Date.now();
  const loginId = input.loginId.trim();

  const ipRate = await getSetting("ip_rate_limit", dbInstance);
  const lockoutThreshold = await getSetting("lockout_threshold", dbInstance);
  const lockoutMinutes = await getSetting("lockout_minutes", dbInstance);

  const windowStart = now - ipRate.windowMinutes * 60_000;
  const recentIpFailures = await dbInstance
    .select({ id: loginAttempts.id })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.ip, input.ip),
        eq(loginAttempts.success, false),
        gte(loginAttempts.createdAt, windowStart)
      )
    );

  if (recentIpFailures.length >= ipRate.maxAttempts) {
    await dbInstance.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId,
      ip: input.ip,
      portal: input.portal,
      success: false,
      reason: "ip_rate_limited",
      createdAt: now,
    });
    return { ok: false, errorKey: "auth.rateLimited", statusCode: 429 };
  }

  let user = await dbInstance
    .select()
    .from(users)
    .where(eq(users.loginId, loginId))
    .get();

  const normalizedLoginPhone =
    input.portal === "student" && isPhoneLike(loginId)
      ? normalizePhone(loginId)
      : null;

  if (!user && normalizedLoginPhone) {
    const canonicalPhoneLogin = phoneToLoginId(normalizedLoginPhone);
    user = await dbInstance
      .select()
      .from(users)
      .where(
        and(
          eq(users.role, "student"),
          or(
            eq(users.loginId, canonicalPhoneLogin),
            eq(users.loginId, normalizedLoginPhone)
          )
        )
      )
      .get();

    if (!user) {
      const profiles = await dbInstance
        .select({ userId: studentProfiles.userId, phone: studentProfiles.phone })
        .from(studentProfiles);
      const matched = profiles.find(
        (p) => p.phone && normalizePhone(p.phone) === normalizedLoginPhone
      );
      if (matched) {
        user = await dbInstance
          .select()
          .from(users)
          .where(and(eq(users.id, matched.userId), eq(users.role, "student")))
          .get();
      }
    }
  }

  if (!user) {
    if (normalizedLoginPhone) {
      const reqRow = await dbInstance
        .select()
        .from(registrationRequests)
        .where(eq(registrationRequests.phoneNormalized, normalizedLoginPhone))
        .orderBy(desc(registrationRequests.createdAt))
        .get();
      if (reqRow && reqRow.passwordHash) {
        const reqPwValid = await verifyPassword(reqRow.passwordHash, input.password);
        if (reqPwValid && reqRow.status === "pending") {
          return { ok: false, errorKey: "auth.registrationPending", statusCode: 403 };
        }
        if (reqPwValid && reqRow.status === "rejected") {
          return { ok: false, errorKey: "auth.registrationRejected", statusCode: 403 };
        }
      } else {
        await verifyPassword(await getDummyHash(), input.password);
      }
    } else {
      await verifyPassword(await getDummyHash(), input.password);
    }
    await dbInstance.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId,
      ip: input.ip,
      portal: input.portal,
      success: false,
      reason: "user_not_found",
      createdAt: now,
    });
    return { ok: false, errorKey: "auth.invalidCredentials", statusCode: 401 };
  }

  // Password is verified BEFORE any account-state branching, so an attacker
  // cannot use the error text to discover whether a login ID exists, which role
  // it belongs to, or whether the account is deactivated/locked.
  const passwordValid =
    user.status === "active" && user.passwordHash
      ? await verifyPassword(user.passwordHash, input.password)
      : await verifyPassword(await getDummyHash(), input.password);

  if (!passwordValid) {
    // If previous lock expired, restart counter from 1
    const baseFailures =
      user.lockedUntil && user.lockedUntil <= now ? 0 : user.failedLoginCount;
    const nextFailures = baseFailures + 1;
    const shouldLock = nextFailures >= lockoutThreshold;
    const lockedUntil = shouldLock ? now + lockoutMinutes * 60_000 : null;

    await dbInstance
      .update(users)
      .set({
        failedLoginCount: nextFailures,
        lockedUntil,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    await dbInstance.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId,
      ip: input.ip,
      portal: input.portal,
      success: false,
      reason: shouldLock ? "locked_after_failures" : "bad_password",
      createdAt: now,
    });

    await logActivity(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: shouldLock ? "auth.account_locked" : "auth.login_failed",
        targetType: "user",
        targetId: user.id,
        ip: input.ip,
        userAgent: input.userAgent,
        metadata: { failedCount: nextFailures },
        now,
      },
      dbInstance
    );

    return {
      ok: false,
      errorKey: shouldLock ? "auth.accountLocked" : "auth.invalidCredentials",
      statusCode: shouldLock ? 423 : 401,
    };
  }

  if (user.role !== input.portal) {
    await dbInstance.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId,
      ip: input.ip,
      portal: input.portal,
      success: false,
      reason: "wrong_portal",
      createdAt: now,
    });
    await logActivity(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: "auth.login_wrong_portal",
        targetType: "user",
        targetId: user.id,
        ip: input.ip,
        userAgent: input.userAgent,
        metadata: { attemptedPortal: input.portal },
        now,
      },
      dbInstance
    );
    return { ok: false, errorKey: "auth.wrongPortal", statusCode: 401 };
  }

  if (user.status === "deactivated") {
    await dbInstance.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId,
      ip: input.ip,
      portal: input.portal,
      success: false,
      reason: "deactivated",
      createdAt: now,
    });
    return { ok: false, errorKey: "auth.accountDeactivated", statusCode: 403 };
  }

  if (user.lockedUntil && user.lockedUntil > now) {
    await dbInstance.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId,
      ip: input.ip,
      portal: input.portal,
      success: false,
      reason: "account_locked",
      createdAt: now,
    });
    return { ok: false, errorKey: "auth.accountLocked", statusCode: 423 };
  }

  if (user.status !== "active" || !user.passwordHash) {
    await dbInstance.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId,
      ip: input.ip,
      portal: input.portal,
      success: false,
      reason: "pending_activation",
      createdAt: now,
    });
    return { ok: false, errorKey: "auth.invalidCredentials", statusCode: 401 };
  }

  // Successful login
  await dbInstance
    .update(users)
    .set({
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: now,
      updatedAt: now,
    })
    .where(eq(users.id, user.id));

  await dbInstance.insert(loginAttempts).values({
    id: crypto.randomUUID(),
    loginId,
    ip: input.ip,
    portal: input.portal,
    success: true,
    reason: null,
    createdAt: now,
  });

  const { rawToken, expiresAt } = await createSessionRecord(
    user.id,
    user.role,
    { ip: input.ip, userAgent: input.userAgent, now },
    dbInstance
  );

  await logActivity(
    {
      actorUserId: user.id,
      actorRole: user.role,
      action: "auth.login_success",
      targetType: "user",
      targetId: user.id,
      ip: input.ip,
      userAgent: input.userAgent,
      now,
    },
    dbInstance
  );

  return {
    ok: true,
    user: {
      id: user.id,
      role: user.role,
      loginId: user.loginId,
      fullName: user.fullName,
      locale: user.locale,
      status: user.status,
      isDemo: user.isDemo,
    },
    rawToken,
    expiresAt,
    redirectTo: `/${user.role}`,
  };
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export async function issueActivationCode(
  userId: string,
  purpose: "activation" | "password_reset",
  createdBy: string | null,
  dbInstance: DB = db,
  now = Date.now()
): Promise<{ code: string; expiresAt: number }> {
  const bytes = crypto.randomBytes(10);
  let code = "";
  for (let i = 0; i < 10; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  const expiresAt = now + 48 * 3600_000;

  await dbInstance.insert(activationTokens).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash: sha256Hex(code),
    purpose,
    expiresAt,
    usedAt: null,
    createdBy,
    createdAt: now,
  });

  await logActivity(
    {
      actorUserId: createdBy,
      action:
        purpose === "activation"
          ? "auth.issue_activation_code"
          : "auth.issue_reset_code",
      targetType: "user",
      targetId: userId,
      now,
    },
    dbInstance
  );

  return { code, expiresAt };
}

export async function activateWithCodeCore(
  input: {
    portal: "student" | "teacher";
    loginId: string;
    code: string;
    newPassword: string;
    ip: string;
    userAgent: string;
    now?: number;
  },
  dbInstance: DB = db
): Promise<LoginResult> {
  const now = input.now ?? Date.now();
  const loginId = input.loginId.trim();

  const ipRate = await getSetting("ip_rate_limit", dbInstance);
  const windowStart = now - ipRate.windowMinutes * 60_000;
  const recentIpFailures = await dbInstance
    .select({ id: loginAttempts.id })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.ip, input.ip),
        eq(loginAttempts.success, false),
        gte(loginAttempts.createdAt, windowStart)
      )
    );

  if (recentIpFailures.length >= ipRate.maxAttempts) {
    return { ok: false, errorKey: "auth.tooManyAttempts", statusCode: 429 };
  }

  const recordActivateFailure = async () => {
    await dbInstance.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      loginId: loginId || "activate",
      ip: input.ip,
      portal: input.portal,
      success: false,
      reason: "invalid_activation_code",
      createdAt: now,
    });
  };

  if (input.newPassword.length < 8) {
    return { ok: false, errorKey: "auth.passwordTooShort", statusCode: 400 };
  }

  const normalizedCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!normalizedCode) {
    await recordActivateFailure();
    return {
      ok: false,
      errorKey: "auth.invalidActivationCode",
      statusCode: 400,
    };
  }

  const user = await dbInstance
    .select()
    .from(users)
    .where(eq(users.loginId, loginId))
    .get();

  if (!user || user.role !== input.portal || user.status === "deactivated") {
    await recordActivateFailure();
    return {
      ok: false,
      errorKey: "auth.invalidActivationCode",
      statusCode: 400,
    };
  }

  const codeHash = sha256Hex(normalizedCode);
  const tokenRow = await dbInstance
    .select()
    .from(activationTokens)
    .where(
      and(
        eq(activationTokens.userId, user.id),
        eq(activationTokens.tokenHash, codeHash),
        isNull(activationTokens.usedAt),
        gte(activationTokens.expiresAt, now)
      )
    )
    .get();

  if (!tokenRow) {
    await recordActivateFailure();
    return {
      ok: false,
      errorKey: "auth.invalidActivationCode",
      statusCode: 400,
    };
  }

  const passwordHash = await hashPassword(input.newPassword);

  await dbInstance.transaction(async (tx) => {
    await tx
      .update(activationTokens)
      .set({ usedAt: now })
      .where(eq(activationTokens.id, tokenRow.id));

    await tx
      .update(users)
      .set({
        passwordHash,
        status: "active",
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    // Revoke any pre-existing sessions on password reset / activation
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
  });

  const { rawToken, expiresAt } = await createSessionRecord(
    user.id,
    user.role,
    { ip: input.ip, userAgent: input.userAgent, now },
    dbInstance
  );

  await logActivity(
    {
      actorUserId: user.id,
      actorRole: user.role,
      action:
        tokenRow.purpose === "activation"
          ? "auth.account_activated"
          : "auth.password_reset_completed",
      targetType: "user",
      targetId: user.id,
      ip: input.ip,
      userAgent: input.userAgent,
      now,
    },
    dbInstance
  );

  return {
    ok: true,
    user: {
      id: user.id,
      role: user.role,
      loginId: user.loginId,
      fullName: user.fullName,
      locale: user.locale,
      status: "active",
      isDemo: user.isDemo,
    },
    rawToken,
    expiresAt,
    redirectTo: `/${user.role}`,
  };
}
