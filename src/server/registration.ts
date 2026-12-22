import "server-only";
import crypto from "node:crypto";
import { and, desc, eq, gte } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, type DB } from "@/server/db";
import {
  groupStudents,
  groupTeachers,
  groups,
  registrationRequests,
  studentProfiles,
  users,
} from "@/server/db/schema";
import {
  createSessionRecord,
  hashPassword,
  sha256Hex,
  type AuthenticatedUser,
} from "@/server/auth";
import { generateNextLoginId } from "@/server/admin/users";
import { createNotification } from "@/server/notifications";
import { logActivity } from "@/server/audit";
import { normalizeContact, normalizePhone, phoneToLoginId } from "@/lib/phone";

export const REG_REQUEST_COOKIE = "sarbon_reg_req";
const REG_REQUEST_COOKIE_MAX_AGE_SEC = 24 * 3600;

export interface PublicRegistrationOptions {
  teachers: Array<{
    id: string;
    fullName: string;
  }>;
  groups: Array<{
    id: string;
    name: string;
    level: string;
    teacherIds: string[];
  }>;
}

export interface RegistrationRequestSummary {
  id: string;
  fullName: string;
  phone: string;
  teacherId: string | null;
  teacherName: string | null;
  groupId: string;
  groupName: string;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  createdAt: number;
}

function generateFriendlyPassword(): string {
  const digits = crypto.randomInt(1000, 9999);
  return `srb${digits}`;
}

export async function getPublicRegistrationOptions(
  dbInstance: DB = db
): Promise<PublicRegistrationOptions> {
  const [teacherRows, groupRows, gtRows] = await Promise.all([
    dbInstance
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(and(eq(users.role, "teacher"), eq(users.status, "active")))
      .orderBy(users.fullName),
    dbInstance
      .select({ id: groups.id, name: groups.name, level: groups.level })
      .from(groups)
      .where(eq(groups.status, "active"))
      .orderBy(groups.name),
    dbInstance
      .select({ groupId: groupTeachers.groupId, teacherId: groupTeachers.teacherId })
      .from(groupTeachers),
  ]);

  const activeTeacherSet = new Set(teacherRows.map((t) => t.id));
  const teachersByGroup = new Map<string, string[]>();
  for (const row of gtRows) {
    if (!activeTeacherSet.has(row.teacherId)) continue;
    const arr = teachersByGroup.get(row.groupId) ?? [];
    arr.push(row.teacherId);
    teachersByGroup.set(row.groupId, arr);
  }

  return {
    teachers: teacherRows,
    groups: groupRows.map((g) => ({
      id: g.id,
      name: g.name,
      level: g.level,
      teacherIds: teachersByGroup.get(g.id) ?? [],
    })),
  };
}

export async function setRegistrationRequestCookie(
  requestId: string,
  rawStatusToken: string
) {
  const cookieStore = await cookies();
  cookieStore.set(REG_REQUEST_COOKIE, `${requestId}.${rawStatusToken}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: REG_REQUEST_COOKIE_MAX_AGE_SEC,
  });
}

export async function clearRegistrationRequestCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(REG_REQUEST_COOKIE);
}

export async function submitRegistrationRequestCore(
  input: {
    fullName: string;
    phone: string;
    password?: string | null;
    teacherId?: string | null;
    groupId: string;
    ip?: string;
    userAgent?: string;
    now?: number;
  },
  dbInstance: DB = db
): Promise<
  | {
      ok: true;
      requestId: string;
      rawStatusToken: string;
      summary: RegistrationRequestSummary;
    }
  | {
      ok: false;
      errorKey: string;
      statusCode: number;
    }
> {
  const now = input.now ?? Date.now();
  const fullName = input.fullName.trim();
  const contact = normalizeContact(input.phone);

  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, errorKey: "auth.regInvalidName", statusCode: 400 };
  }
  if (!contact) {
    return { ok: false, errorKey: "auth.regInvalidPhone", statusCode: 400 };
  }
  const optionalPassword = input.password?.trim() || "";
  if (optionalPassword && (optionalPassword.length < 4 || optionalPassword.length > 128)) {
    return { ok: false, errorKey: "auth.regPasswordTooShort", statusCode: 400 };
  }

  // Basic per-IP rate limiting (max 10 requests per 30 minutes)
  if (input.ip) {
    const windowStart = now - 30 * 60_000;
    const recentByIp = await dbInstance
      .select({ id: registrationRequests.id })
      .from(registrationRequests)
      .where(
        and(
          eq(registrationRequests.ip, input.ip),
          gte(registrationRequests.createdAt, windowStart)
        )
      );
    if (recentByIp.length >= 10) {
      return { ok: false, errorKey: "auth.rateLimited", statusCode: 429 };
    }
  }

  // Verify chosen group exists and is active
  const grp = await dbInstance
    .select({ id: groups.id, name: groups.name, status: groups.status })
    .from(groups)
    .where(eq(groups.id, input.groupId))
    .get();
  if (!grp || grp.status !== "active") {
    return { ok: false, errorKey: "auth.regInvalidGroup", statusCode: 400 };
  }

  // Verify chosen teacher (if provided) exists and is active
  let teacherRow: { id: string; fullName: string } | null = null;
  if (input.teacherId) {
    const t = await dbInstance
      .select({ id: users.id, fullName: users.fullName, status: users.status, role: users.role })
      .from(users)
      .where(eq(users.id, input.teacherId))
      .get();
    if (!t || t.role !== "teacher" || t.status !== "active") {
      return { ok: false, errorKey: "auth.regInvalidTeacher", statusCode: 400 };
    }
    teacherRow = { id: t.id, fullName: t.fullName };
  } else {
    const link = await dbInstance
      .select({ teacherId: groupTeachers.teacherId })
      .from(groupTeachers)
      .where(eq(groupTeachers.groupId, grp.id))
      .get();
    if (link) {
      const t = await dbInstance
        .select({ id: users.id, fullName: users.fullName })
        .from(users)
        .where(eq(users.id, link.teacherId))
        .get();
      if (t) teacherRow = t;
    }
  }

  // Check if there is already a pending request for this contact
  const existingPending = await dbInstance
    .select({ id: registrationRequests.id })
    .from(registrationRequests)
    .where(
      and(
        eq(registrationRequests.phoneNormalized, contact.normalized),
        eq(registrationRequests.status, "pending")
      )
    )
    .get();
  if (existingPending) {
    return { ok: false, errorKey: "auth.regAlreadyPending", statusCode: 409 };
  }

  // Check if an account already exists with this phone number
  if (contact.kind === "phone") {
    const canonicalLogin = phoneToLoginId(contact.normalized);
    const existingUserByLogin = await dbInstance
      .select({ id: users.id })
      .from(users)
      .where(eq(users.loginId, canonicalLogin))
      .get();
    if (existingUserByLogin) {
      return { ok: false, errorKey: "auth.regPhoneAlreadyRegistered", statusCode: 409 };
    }
    const allProfiles = await dbInstance
      .select({ userId: studentProfiles.userId, phone: studentProfiles.phone })
      .from(studentProfiles);
    const matchingProf = allProfiles.find(
      (p) => p.phone && normalizePhone(p.phone) === contact.normalized
    );
    if (matchingProf) {
      return { ok: false, errorKey: "auth.regPhoneAlreadyRegistered", statusCode: 409 };
    }
  }

  const passwordHash = optionalPassword ? await hashPassword(optionalPassword) : "";
  const requestId = crypto.randomUUID();
  const rawStatusToken = crypto.randomBytes(24).toString("hex");
  const statusTokenHash = sha256Hex(rawStatusToken);

  await dbInstance.insert(registrationRequests).values({
    id: requestId,
    fullName,
    phone: contact.display,
    phoneNormalized: contact.normalized,
    passwordHash,
    teacherId: teacherRow?.id ?? null,
    groupId: grp.id,
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    createdUserId: null,
    statusTokenHash,
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    createdAt: now,
    updatedAt: now,
  });

  // Notify all active admins
  const admins = await dbInstance
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.status, "active")));
  for (const admin of admins) {
    await createNotification(
      {
        userId: admin.id,
        type: "registration_request",
        titleKey: "notifications.registration_request",
        params: { studentName: fullName, groupName: grp.name },
        link: "/admin/students",
        dedupeKey: `reg_req_${requestId}_${admin.id}`,
        now,
      },
      dbInstance
    );
  }

  await logActivity(
    {
      actorUserId: null,
      actorRole: "student",
      action: "auth.registration_requested",
      targetType: "registration_request",
      targetId: requestId,
      ip: input.ip,
      userAgent: input.userAgent,
      metadata: {
        fullName,
        contact: contact.display,
        contactKind: contact.kind,
        groupId: grp.id,
        teacherId: teacherRow?.id ?? null,
      },
      now,
    },
    dbInstance
  );

  return {
    ok: true,
    requestId,
    rawStatusToken,
    summary: {
      id: requestId,
      fullName,
      phone: contact.display,
      teacherId: teacherRow?.id ?? null,
      teacherName: teacherRow?.fullName ?? null,
      groupId: grp.id,
      groupName: grp.name,
      status: "pending",
      rejectionReason: null,
      createdAt: now,
    },
  };
}

export async function checkRegistrationRequestStatusCore(
  cookieValue: string | undefined | null,
  meta: { ip?: string; userAgent?: string; now?: number },
  dbInstance: DB = db
): Promise<
  | { found: false }
  | {
      found: true;
      summary: RegistrationRequestSummary;
      autoSignIn?: {
        rawToken: string;
        expiresAt: number;
        redirectTo: string;
      };
    }
> {
  if (!cookieValue) return { found: false };
  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0) return { found: false };
  const requestId = cookieValue.slice(0, dotIdx);
  const rawToken = cookieValue.slice(dotIdx + 1);
  if (!requestId || !rawToken) return { found: false };

  const reqRow = await dbInstance
    .select()
    .from(registrationRequests)
    .where(eq(registrationRequests.id, requestId))
    .get();
  if (!reqRow) return { found: false };

  const computedHash = sha256Hex(rawToken);
  const a = Buffer.from(computedHash, "utf8");
  const b = Buffer.from(reqRow.statusTokenHash, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { found: false };
  }

  const [grpRow, teacherRow] = await Promise.all([
    dbInstance
      .select({ name: groups.name })
      .from(groups)
      .where(eq(groups.id, reqRow.groupId))
      .get(),
    reqRow.teacherId
      ? dbInstance
          .select({ fullName: users.fullName })
          .from(users)
          .where(eq(users.id, reqRow.teacherId))
          .get()
      : Promise.resolve(undefined),
  ]);

  const summary: RegistrationRequestSummary = {
    id: reqRow.id,
    fullName: reqRow.fullName,
    phone: reqRow.phone,
    teacherId: reqRow.teacherId,
    teacherName: teacherRow?.fullName ?? null,
    groupId: reqRow.groupId,
    groupName: grpRow?.name ?? "—",
    status: reqRow.status,
    rejectionReason: reqRow.rejectionReason,
    createdAt: reqRow.createdAt,
  };

  if (reqRow.status === "approved" && reqRow.createdUserId) {
    const user = await dbInstance
      .select({ id: users.id, role: users.role, status: users.status })
      .from(users)
      .where(eq(users.id, reqRow.createdUserId))
      .get();

    if (user && user.role === "student" && user.status === "active") {
      const now = meta.now ?? Date.now();
      const session = await createSessionRecord(
        user.id,
        "student",
        { ip: meta.ip, userAgent: meta.userAgent, now },
        dbInstance
      );
      await dbInstance
        .update(users)
        .set({ lastLoginAt: now, updatedAt: now })
        .where(eq(users.id, user.id));

      return {
        found: true,
        summary,
        autoSignIn: {
          rawToken: session.rawToken,
          expiresAt: session.expiresAt,
          redirectTo: "/student",
        },
      };
    }
  }

  return { found: true, summary };
}

export async function approveRegistrationRequestCore(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  input: {
    requestId: string;
    groupId?: string;
    teacherId?: string | null;
    loginId?: string;
    password?: string;
    targetBand?: number;
    now?: number;
  },
  meta?: { ip?: string; userAgent?: string },
  dbInstance: DB = db
): Promise<
  | {
      ok: true;
      userId: string;
      loginId: string;
      plainPassword: string | null;
      contact: string;
      groupId: string;
      groupName: string;
    }
  | { ok: false; error: string; statusCode: number }
> {
  const now = input.now ?? Date.now();
  const reqRow = await dbInstance
    .select()
    .from(registrationRequests)
    .where(eq(registrationRequests.id, input.requestId))
    .get();
  if (!reqRow) {
    return { ok: false, error: "Registration request not found.", statusCode: 404 };
  }
  if (reqRow.status !== "pending") {
    return { ok: false, error: "This request has already been processed.", statusCode: 409 };
  }

  const finalGroupId = input.groupId?.trim() || reqRow.groupId;
  const grp = await dbInstance
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .where(eq(groups.id, finalGroupId))
    .get();
  if (!grp) {
    return { ok: false, error: "Selected group not found.", statusCode: 400 };
  }

  const finalTeacherId =
    input.teacherId !== undefined ? input.teacherId : reqRow.teacherId;

  const customLogin = input.loginId?.trim() || "";
  const finalLoginId =
    customLogin || (await generateNextLoginId("student", dbInstance, now));

  const dupLogin = await dbInstance
    .select({ id: users.id })
    .from(users)
    .where(eq(users.loginId, finalLoginId))
    .get();
  if (dupLogin) {
    return {
      ok: false,
      error: `Login ID ${finalLoginId} is already registered.`,
      statusCode: 409,
    };
  }

  const adminPassword = input.password?.trim() || "";
  if (adminPassword && adminPassword.length < 4) {
    return {
      ok: false,
      error: "Password must be at least 4 characters.",
      statusCode: 400,
    };
  }

  let finalPasswordHash: string;
  let plainPassword: string | null = null;
  if (adminPassword) {
    plainPassword = adminPassword;
    finalPasswordHash = await hashPassword(adminPassword);
  } else if (reqRow.passwordHash) {
    finalPasswordHash = reqRow.passwordHash;
  } else {
    plainPassword = generateFriendlyPassword();
    finalPasswordHash = await hashPassword(plainPassword);
  }

  const userId = crypto.randomUUID();
  await dbInstance.insert(users).values({
    id: userId,
    role: "student",
    loginId: finalLoginId,
    email: null,
    fullName: reqRow.fullName,
    passwordHash: finalPasswordHash,
    status: "active",
    locale: "uz",
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  });

  await dbInstance.insert(studentProfiles).values({
    userId,
    targetBand: input.targetBand ?? 7.0,
    phone: reqRow.phone,
  });

  await dbInstance
    .insert(groupStudents)
    .values({ groupId: finalGroupId, studentId: userId, joinedAt: now })
    .onConflictDoNothing();

  await dbInstance
    .update(registrationRequests)
    .set({
      status: "approved",
      groupId: finalGroupId,
      teacherId: finalTeacherId ?? null,
      reviewedBy: actor.id,
      reviewedAt: now,
      createdUserId: userId,
      updatedAt: now,
    })
    .where(eq(registrationRequests.id, reqRow.id));

  await logActivity(
    {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "admin.approve_registration_request",
      targetType: "registration_request",
      targetId: reqRow.id,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        createdUserId: userId,
        loginId: finalLoginId,
        groupId: finalGroupId,
      },
      now,
    },
    dbInstance
  );

  return {
    ok: true,
    userId,
    loginId: finalLoginId,
    plainPassword,
    contact: reqRow.phone,
    groupId: finalGroupId,
    groupName: grp.name,
  };
}

export async function rejectRegistrationRequestCore(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  input: {
    requestId: string;
    reason?: string | null;
    now?: number;
  },
  meta?: { ip?: string; userAgent?: string },
  dbInstance: DB = db
): Promise<
  | { ok: true }
  | { ok: false; error: string; statusCode: number }
> {
  const now = input.now ?? Date.now();
  const reqRow = await dbInstance
    .select()
    .from(registrationRequests)
    .where(eq(registrationRequests.id, input.requestId))
    .get();
  if (!reqRow) {
    return { ok: false, error: "Registration request not found.", statusCode: 404 };
  }
  if (reqRow.status !== "pending") {
    return { ok: false, error: "This request has already been processed.", statusCode: 409 };
  }

  await dbInstance
    .update(registrationRequests)
    .set({
      status: "rejected",
      reviewedBy: actor.id,
      reviewedAt: now,
      rejectionReason: input.reason?.trim() || null,
      updatedAt: now,
    })
    .where(eq(registrationRequests.id, reqRow.id));

  await logActivity(
    {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "admin.reject_registration_request",
      targetType: "registration_request",
      targetId: reqRow.id,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: { reason: input.reason?.trim() || null },
      now,
    },
    dbInstance
  );

  return { ok: true };
}

export async function listRegistrationRequestsAdmin(dbInstance: DB = db) {
  const [reqRows, grpRows, userRows] = await Promise.all([
    dbInstance
      .select()
      .from(registrationRequests)
      .orderBy(desc(registrationRequests.createdAt)),
    dbInstance.select({ id: groups.id, name: groups.name }).from(groups),
    dbInstance.select({ id: users.id, fullName: users.fullName, loginId: users.loginId }).from(users),
  ]);

  const grpMap = new Map(grpRows.map((g) => [g.id, g.name]));
  const userMap = new Map(userRows.map((u) => [u.id, u]));

  const statusRank = { pending: 0, approved: 1, rejected: 2 } as const;

  return reqRows
    .map((r) => ({
      id: r.id,
      fullName: r.fullName,
      phone: r.phone,
      phoneNormalized: r.phoneNormalized,
      teacherId: r.teacherId,
      teacherName: r.teacherId ? (userMap.get(r.teacherId)?.fullName ?? null) : null,
      groupId: r.groupId,
      groupName: grpMap.get(r.groupId) ?? "—",
      status: r.status,
      rejectionReason: r.rejectionReason,
      createdUserId: r.createdUserId,
      createdLoginId: r.createdUserId ? (userMap.get(r.createdUserId)?.loginId ?? null) : null,
      reviewedByName: r.reviewedBy ? (userMap.get(r.reviewedBy)?.fullName ?? null) : null,
      reviewedAt: r.reviewedAt,
      createdAt: r.createdAt,
    }))
    .sort((a, b) => {
      const diff = statusRank[a.status] - statusRank[b.status];
      return diff !== 0 ? diff : b.createdAt - a.createdAt;
    });
}
