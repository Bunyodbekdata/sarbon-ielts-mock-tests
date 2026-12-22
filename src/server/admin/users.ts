import "server-only";
import crypto from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import {
  bandTableRows,
  bandTables,
  examAttempts,
  files,
  groupStudents,
  groupTeachers,
  groups,
  studentProfiles,
  teacherProfiles,
  tests,
  users,
} from "@/server/db/schema";
import { hashPassword, issueActivationCode, type AuthenticatedUser } from "@/server/auth";
import { lookupBand } from "@/lib/scoring/bands";
import { recomputeFullMockParent } from "@/server/exam/engine";
import { createNotification } from "@/server/notifications";
import { logActivity } from "@/server/audit";

export async function generateNextLoginId(
  role: "student" | "teacher",
  dbInstance: DB = db,
  now = Date.now()
): Promise<string> {
  const year = new Date(now).getUTCFullYear();
  const prefix = role === "student" ? `SRB-${year}-` : "TCH-";
  const existing = await dbInstance
    .select({ loginId: users.loginId })
    .from(users)
    .where(eq(users.role, role));

  let maxNum = 0;
  for (const row of existing) {
    if (!row.loginId.startsWith(prefix)) continue;
    const suffix = row.loginId.slice(prefix.length);
    const num = Number.parseInt(suffix, 10);
    if (Number.isFinite(num) && num > maxNum) {
      maxNum = num;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, "0")}`;
}

export interface CreateManagedUserInput {
  role: "student" | "teacher";
  loginId?: string;
  password?: string | null;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  targetBand?: number;
  canUploadTests?: boolean;
  locale?: "en" | "uz";
  groupIds?: string[];
  now?: number;
}

export async function createManagedUser(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  input: CreateManagedUserInput,
  meta?: { ip?: string; userAgent?: string },
  dbInstance: DB = db
): Promise<
  | {
      ok: true;
      userId: string;
      loginId: string;
      activationCode: string | null;
      expiresAt: number | null;
      directPasswordSet: boolean;
    }
  | { ok: false; error: string; statusCode: number }
> {
  const now = input.now ?? Date.now();
  const loginId = input.loginId?.trim() || (await generateNextLoginId(input.role, dbInstance, now));

  const dup = await dbInstance
    .select({ id: users.id })
    .from(users)
    .where(eq(users.loginId, loginId))
    .get();
  if (dup) {
    return {
      ok: false,
      error: `Login ID ${loginId} already exists.`,
      statusCode: 409,
    };
  }

  const emailClean = input.email?.trim() || null;
  if (emailClean) {
    const dupEmail = await dbInstance
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, emailClean))
      .get();
    if (dupEmail) {
      return {
        ok: false,
        error: `Email ${emailClean} is already registered.`,
        statusCode: 409,
      };
    }
  }

  const directPassword = input.password?.trim() || "";
  if (directPassword && directPassword.length < 4) {
    return {
      ok: false,
      error: "Password must be at least 4 characters.",
      statusCode: 400,
    };
  }
  const passwordHash = directPassword ? await hashPassword(directPassword) : null;

  const userId = crypto.randomUUID();
  await dbInstance.insert(users).values({
    id: userId,
    role: input.role,
    loginId,
    email: emailClean,
    fullName: input.fullName.trim(),
    passwordHash,
    status: passwordHash ? "active" : "pending_activation",
    locale: input.locale ?? "en",
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  });

  if (input.role === "student") {
    await dbInstance.insert(studentProfiles).values({
      userId,
      targetBand: input.targetBand ?? 7.0,
      phone: input.phone?.trim() || null,
    });
  } else {
    await dbInstance.insert(teacherProfiles).values({
      userId,
      phone: input.phone?.trim() || null,
      canUploadTests: input.canUploadTests ?? true,
    });
  }

  const groupIds = Array.from(new Set(input.groupIds ?? [])).filter(Boolean);
  if (groupIds.length > 0) {
    if (input.role === "student") {
      await dbInstance
        .insert(groupStudents)
        .values(groupIds.map((gid) => ({ groupId: gid, studentId: userId, joinedAt: now })))
        .onConflictDoNothing();
    } else {
      await dbInstance
        .insert(groupTeachers)
        .values(
          groupIds.map((gid) => ({
            groupId: gid,
            teacherId: userId,
            role: "owner" as const,
            assignedAt: now,
          }))
        )
        .onConflictDoNothing();
    }
  }

  let activationCode: string | null = null;
  let expiresAt: number | null = null;
  if (!passwordHash) {
    const issued = await issueActivationCode(
      userId,
      "activation",
      actor.id,
      dbInstance,
      now
    );
    activationCode = issued.code;
    expiresAt = issued.expiresAt;
  }

  await logActivity(
    {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `admin.create_${input.role}`,
      targetType: "user",
      targetId: userId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: { loginId, groupIds, directPasswordSet: Boolean(passwordHash) },
      now,
    },
    dbInstance
  );

  return {
    ok: true,
    userId,
    loginId,
    activationCode,
    expiresAt,
    directPasswordSet: Boolean(passwordHash),
  };
}

export interface BulkImportStudentRow {
  fullName: string;
  loginId?: string;
  email?: string;
  phone?: string;
  groupName?: string;
  targetBand?: number;
}

export async function bulkImportStudentsCore(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  rows: BulkImportStudentRow[],
  meta?: { ip?: string; userAgent?: string },
  dbInstance: DB = db,
  now = Date.now()
) {
  const existingGroups = await dbInstance.select().from(groups);
  const groupByName = new Map(
    existingGroups.map((g) => [g.name.trim().toLowerCase(), g])
  );

  const created: Array<{
    userId: string;
    loginId: string;
    fullName: string;
    groupName: string;
    activationCode: string;
  }> = [];
  const errors: Array<{ row: number; message: string }> = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowNum = i + 1;
    if (!r.fullName || !r.fullName.trim()) {
      errors.push({ row: rowNum, message: "Missing fullName" });
      continue;
    }

    let groupId: string | null = null;
    const grpLabel = r.groupName?.trim() ?? "";
    if (grpLabel) {
      const existingGrp = groupByName.get(grpLabel.toLowerCase());
      if (existingGrp) {
        groupId = existingGrp.id;
      } else {
        const newGrpId = crypto.randomUUID();
        const newGrp = {
          id: newGrpId,
          name: grpLabel,
          level: "IELTS",
          status: "active" as const,
          isDemo: false,
          createdAt: now,
          updatedAt: now,
        };
        await dbInstance.insert(groups).values(newGrp);
        groupByName.set(grpLabel.toLowerCase(), newGrp);
        groupId = newGrpId;
      }
    }

    const res = await createManagedUser(
      actor,
      {
        role: "student",
        loginId: r.loginId,
        fullName: r.fullName,
        email: r.email,
        phone: r.phone,
        targetBand: r.targetBand,
        groupIds: groupId ? [groupId] : [],
        now: now + i,
      },
      meta,
      dbInstance
    );

    if (!res.ok) {
      errors.push({ row: rowNum, message: res.error });
    } else {
      created.push({
        userId: res.userId,
        loginId: res.loginId,
        fullName: r.fullName.trim(),
        groupName: grpLabel,
        activationCode: res.activationCode ?? "",
      });
    }
  }

  await logActivity(
    {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "admin.bulk_import_students",
      targetType: "users",
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: { createdCount: created.length, errorCount: errors.length },
      now,
    },
    dbInstance
  );

  return { created, errors };
}

export async function rescoreBandTableCore(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  tableId: string,
  meta?: { ip?: string; userAgent?: string },
  dbInstance: DB = db,
  now = Date.now()
): Promise<{ ok: true; rescoredAttempts: number } | { ok: false; error: string; statusCode: number }> {
  const table = await dbInstance
    .select()
    .from(bandTables)
    .where(eq(bandTables.id, tableId))
    .get();
  if (!table) {
    return { ok: false, error: "Band table not found", statusCode: 404 };
  }

  const rows = await dbInstance
    .select()
    .from(bandTableRows)
    .where(eq(bandTableRows.tableId, tableId));
  const sortedRows = [...rows].sort((a, b) => a.minRaw - b.minRaw);

  const matchingTests = await dbInstance
    .select({ id: tests.id, module: tests.module, readingVariant: tests.readingVariant })
    .from(tests)
    .where(
      table.module === "listening"
        ? eq(tests.module, "listening")
        : eq(tests.module, "reading")
    );

  const validTestIds = new Set(
    matchingTests
      .filter((t) => {
        if (table.module === "listening") return t.module === "listening";
        if (table.module === "reading_general") return t.readingVariant === "general_training";
        return t.readingVariant !== "general_training";
      })
      .map((t) => t.id)
  );

  const candidates = await dbInstance.select().from(examAttempts);
  const toRescore = candidates.filter(
    (a) =>
      a.status !== "in_progress" &&
      a.rawScore !== null &&
      (a.bandTableIdUsed === tableId || validTestIds.has(a.testId))
  );

  const affectedParents = new Set<string>();
  for (const att of toRescore) {
    const newBand = lookupBand(att.rawScore ?? 0, sortedRows);
    await dbInstance
      .update(examAttempts)
      .set({ bandScore: newBand, bandTableIdUsed: tableId, updatedAt: now })
      .where(eq(examAttempts.id, att.id));
    if (att.parentAttemptId) {
      affectedParents.add(att.parentAttemptId);
    }
  }

  for (const parentId of affectedParents) {
    await recomputeFullMockParent(parentId, now, dbInstance);
  }

  await logActivity(
    {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "scoring.rescore",
      targetType: "band_table",
      targetId: tableId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: { rescoredAttempts: toRescore.length },
      now,
    },
    dbInstance
  );

  return { ok: true, rescoredAttempts: toRescore.length };
}

export async function purgeDemoDataCore(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  meta?: { ip?: string; userAgent?: string },
  dbInstance: DB = db,
  now = Date.now()
) {
  const demoUsers = await dbInstance
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.isDemo, true)));
  const demoUserIds = demoUsers.map((u) => u.id).filter((id) => id !== actor.id);

  // Remove uploaded generated demo PDFs/recordings linked to demo attempts first
  const demoAttemptRows = await dbInstance
    .select({ id: examAttempts.id })
    .from(examAttempts)
    .where(eq(examAttempts.isDemo, true));

  const deletedAttempts = await dbInstance
    .delete(examAttempts)
    .where(eq(examAttempts.isDemo, true));
  const deletedGroups = await dbInstance
    .delete(groups)
    .where(eq(groups.isDemo, true));
  if (demoUserIds.length > 0) {
    await dbInstance
      .delete(files)
      .where(inArray(files.ownerUserId, demoUserIds));
    await dbInstance
      .delete(users)
      .where(inArray(users.id, demoUserIds));
  }

  await logActivity(
    {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "admin.purge_demo",
      targetType: "platform",
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        deletedUsersCount: demoUserIds.length,
        deletedAttemptsCount: demoAttemptRows.length,
      },
      now,
    },
    dbInstance
  );

  return {
    deletedUsers: demoUserIds.length,
    deletedGroups: deletedGroups.rowsAffected ?? 0,
    deletedAttempts: deletedAttempts.rowsAffected ?? demoAttemptRows.length,
  };
}

export async function notifyTeachersOfGroupAssignment(
  teacherIds: string[],
  groupName: string,
  groupId: string,
  now = Date.now(),
  dbInstance: DB = db
) {
  for (const tid of teacherIds) {
    await createNotification(
      {
        userId: tid,
        type: "group_assigned",
        titleKey: "notifications.group_assigned",
        params: { groupName },
        link: `/teacher/groups/${groupId}`,
        dedupeKey: `grp_assign_${groupId}_${tid}`,
        now,
      },
      dbInstance
    );
  }
}

// Keep unused drizzle helpers cleanly referenced if needed
void isNull;
