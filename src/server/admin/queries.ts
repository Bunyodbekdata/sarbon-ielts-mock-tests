import "server-only";
import { desc, eq, inArray, isNull } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import {
  activityLogs,
  assessmentResults,
  bandTableRows,
  bandTables,
  examAttempts,
  groupStudents,
  groupTeachers,
  groups,
  loginAttempts,
  registrationRequests,
  studentProfiles,
  teacherProfiles,
  tests,
  users,
} from "@/server/db/schema";
import { listRegistrationRequestsAdmin } from "@/server/registration";

export async function getAdminDashboardData(dbInstance: DB = db) {
  const nowMs = Date.now();
  const weekAgo = nowMs - 7 * 86_400_000;

  const [
    userRows,
    groupRows,
    testRows,
    attemptRows,
    publishedAssessRows,
    recentLogs,
    pendingReqRows,
  ] = await Promise.all([
    dbInstance
      .select({ id: users.id, role: users.role, fullName: users.fullName, loginId: users.loginId, isDemo: users.isDemo })
      .from(users),
    dbInstance.select({ id: groups.id, isDemo: groups.isDemo }).from(groups),
    dbInstance.select({ id: tests.id, module: tests.module, status: tests.status }).from(tests),
    dbInstance
      .select({
        id: examAttempts.id,
        testId: examAttempts.testId,
        status: examAttempts.status,
        submittedAt: examAttempts.submittedAt,
        isDemo: examAttempts.isDemo,
      })
      .from(examAttempts),
    dbInstance
      .select({ attemptId: assessmentResults.attemptId, status: assessmentResults.status })
      .from(assessmentResults),
    dbInstance
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(20),
    dbInstance
      .select({ id: registrationRequests.id })
      .from(registrationRequests)
      .where(eq(registrationRequests.status, "pending")),
  ]);

  const testMap = new Map(testRows.map((t) => [t.id, t]));
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const pubAssessSet = new Set(
    publishedAssessRows
      .filter((a) => a.status === "published")
      .map((a) => a.attemptId)
  );

  let testsThisWeek = 0;
  let pendingAssessments = 0;
  for (const a of attemptRows) {
    if (a.status === "in_progress") continue;
    if (a.submittedAt && a.submittedAt >= weekAgo) testsThisWeek += 1;
    const t = testMap.get(a.testId);
    if (t && (t.module === "writing" || t.module === "speaking") && !pubAssessSet.has(a.id)) {
      pendingAssessments += 1;
    }
  }

  const hasDemoData =
    userRows.some((u) => u.isDemo) ||
    groupRows.some((g) => g.isDemo) ||
    attemptRows.some((a) => a.isDemo);

  return {
    nowMs,
    stats: {
      totalStudents: userRows.filter((u) => u.role === "student").length,
      totalTeachers: userRows.filter((u) => u.role === "teacher").length,
      totalGroups: groupRows.length,
      totalTests: testRows.length,
      testsThisWeek,
      pendingAssessments,
      pendingRegistrationRequests: pendingReqRows.length,
    },
    hasDemoData,
    recentLogs: recentLogs.map((l) => {
      const actor = l.actorUserId ? userMap.get(l.actorUserId) : undefined;
      return {
        id: l.id,
        actorName: actor ? `${actor.fullName} (${actor.loginId})` : l.actorRole ?? "System",
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        ip: l.ip,
        createdAt: l.createdAt,
      };
    }),
  };
}

export async function getAdminStudentsList(
  filters?: { search?: string; groupId?: string; status?: string },
  dbInstance: DB = db
) {
  const nowMs = Date.now();
  const [stuUsers, tchUsers, profiles, allGroups, gsRows, gtRows, regRequests] = await Promise.all([
    dbInstance
      .select({
        id: users.id,
        loginId: users.loginId,
        fullName: users.fullName,
        email: users.email,
        status: users.status,
        locale: users.locale,
        lockedUntil: users.lockedUntil,
        failedLoginCount: users.failedLoginCount,
        lastLoginAt: users.lastLoginAt,
        isDemo: users.isDemo,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.role, "student"))
      .orderBy(desc(users.createdAt)),
    dbInstance
      .select({
        id: users.id,
        loginId: users.loginId,
        fullName: users.fullName,
        status: users.status,
      })
      .from(users)
      .where(eq(users.role, "teacher"))
      .orderBy(users.fullName),
    dbInstance.select().from(studentProfiles),
    dbInstance.select().from(groups).orderBy(groups.name),
    dbInstance.select().from(groupStudents),
    dbInstance.select().from(groupTeachers),
    listRegistrationRequestsAdmin(dbInstance),
  ]);

  const profMap = new Map(profiles.map((p) => [p.userId, p]));
  const groupMap = new Map(allGroups.map((g) => [g.id, g]));
  const tchMap = new Map(tchUsers.map((t) => [t.id, t]));
  const groupTeacherIds = new Map<string, string[]>();
  const teacherGroupIds = new Map<string, string[]>();
  for (const gt of gtRows) {
    const tArr = groupTeacherIds.get(gt.groupId) ?? [];
    tArr.push(gt.teacherId);
    groupTeacherIds.set(gt.groupId, tArr);
    const gArr = teacherGroupIds.get(gt.teacherId) ?? [];
    gArr.push(gt.groupId);
    teacherGroupIds.set(gt.teacherId, gArr);
  }

  const stuGroupIds = new Map<string, string[]>();
  for (const gs of gsRows) {
    const arr = stuGroupIds.get(gs.studentId) ?? [];
    arr.push(gs.groupId);
    stuGroupIds.set(gs.studentId, arr);
  }

  const q = filters?.search?.trim().toLowerCase() ?? "";
  const list = stuUsers
    .map((u) => {
      const prof = profMap.get(u.id);
      const gIds = stuGroupIds.get(u.id) ?? [];
      const gNames = gIds
        .map((gid) => groupMap.get(gid)?.name)
        .filter((x): x is string => Boolean(x));
      const tIds = Array.from(
        new Set(gIds.flatMap((gid) => groupTeacherIds.get(gid) ?? []))
      );
      const tNames = tIds
        .map((tid) => tchMap.get(tid)?.fullName)
        .filter((x): x is string => Boolean(x));
      return {
        id: u.id,
        loginId: u.loginId,
        fullName: u.fullName,
        email: u.email,
        status: u.status,
        locale: u.locale,
        isLocked: Boolean(u.lockedUntil && u.lockedUntil > nowMs),
        lastLoginAt: u.lastLoginAt,
        isDemo: u.isDemo,
        targetBand: prof?.targetBand ?? 7.0,
        phone: prof?.phone ?? "",
        groupIds: gIds,
        groupNames: gNames,
        teacherIds: tIds,
        teacherNames: tNames,
      };
    })
    .filter((row) => {
      if (filters?.status && filters.status !== "all" && row.status !== filters.status) {
        return false;
      }
      if (filters?.groupId && !row.groupIds.includes(filters.groupId)) {
        return false;
      }
      if (q) {
        const hay = `${row.fullName} ${row.loginId} ${row.phone} ${row.email ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  return {
    students: list,
    groups: allGroups.map((g) => {
      const tIds = groupTeacherIds.get(g.id) ?? [];
      return {
        id: g.id,
        name: g.name,
        level: g.level,
        status: g.status,
        teacherIds: tIds,
        teacherNames: tIds
          .map((tid) => tchMap.get(tid)?.fullName)
          .filter((x): x is string => Boolean(x)),
      };
    }),
    teachers: tchUsers
      .filter((t) => t.status === "active")
      .map((t) => ({
        id: t.id,
        loginId: t.loginId,
        fullName: t.fullName,
        groupIds: teacherGroupIds.get(t.id) ?? [],
      })),
    registrationRequests: regRequests,
  };
}

export async function getAdminTeachersList(
  filters?: { search?: string; status?: string },
  dbInstance: DB = db
) {
  const nowMs = Date.now();
  const [tchUsers, profiles, allGroups, gtRows] = await Promise.all([
    dbInstance
      .select({
        id: users.id,
        loginId: users.loginId,
        fullName: users.fullName,
        email: users.email,
        status: users.status,
        lockedUntil: users.lockedUntil,
        lastLoginAt: users.lastLoginAt,
        isDemo: users.isDemo,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.role, "teacher"))
      .orderBy(desc(users.createdAt)),
    dbInstance.select().from(teacherProfiles),
    dbInstance.select().from(groups).orderBy(groups.name),
    dbInstance.select().from(groupTeachers),
  ]);

  const profMap = new Map(profiles.map((p) => [p.userId, p]));
  const groupMap = new Map(allGroups.map((g) => [g.id, g]));
  const tchGroupIds = new Map<string, string[]>();
  for (const gt of gtRows) {
    const arr = tchGroupIds.get(gt.teacherId) ?? [];
    arr.push(gt.groupId);
    tchGroupIds.set(gt.teacherId, arr);
  }

  const q = filters?.search?.trim().toLowerCase() ?? "";
  const list = tchUsers
    .map((u) => {
      const prof = profMap.get(u.id);
      const gIds = tchGroupIds.get(u.id) ?? [];
      return {
        id: u.id,
        loginId: u.loginId,
        fullName: u.fullName,
        email: u.email,
        status: u.status,
        isLocked: Boolean(u.lockedUntil && u.lockedUntil > nowMs),
        lastLoginAt: u.lastLoginAt,
        isDemo: u.isDemo,
        phone: prof?.phone ?? "",
        canUploadTests: prof?.canUploadTests ?? true,
        groupIds: gIds,
        groupNames: gIds
          .map((gid) => groupMap.get(gid)?.name)
          .filter((x): x is string => Boolean(x)),
      };
    })
    .filter((row) => {
      if (filters?.status && filters.status !== "all" && row.status !== filters.status) {
        return false;
      }
      if (q) {
        const hay = `${row.fullName} ${row.loginId} ${row.email ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  return {
    teachers: list,
    groups: allGroups.map((g) => ({ id: g.id, name: g.name, level: g.level, status: g.status })),
  };
}

export async function getAdminGroupsData(dbInstance: DB = db) {
  const [allGroups, allUsers, gtRows, gsRows] = await Promise.all([
    dbInstance.select().from(groups).orderBy(groups.name),
    dbInstance
      .select({
        id: users.id,
        role: users.role,
        fullName: users.fullName,
        loginId: users.loginId,
        status: users.status,
      })
      .from(users)
      .orderBy(users.fullName),
    dbInstance.select().from(groupTeachers),
    dbInstance.select().from(groupStudents),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const teachersByGroup = new Map<string, string[]>();
  const studentsByGroup = new Map<string, string[]>();

  for (const r of gtRows) {
    const arr = teachersByGroup.get(r.groupId) ?? [];
    arr.push(r.teacherId);
    teachersByGroup.set(r.groupId, arr);
  }
  for (const r of gsRows) {
    const arr = studentsByGroup.get(r.groupId) ?? [];
    arr.push(r.studentId);
    studentsByGroup.set(r.groupId, arr);
  }

  return {
    groups: allGroups.map((g) => {
      const tIds = teachersByGroup.get(g.id) ?? [];
      const sIds = studentsByGroup.get(g.id) ?? [];
      return {
        ...g,
        teacherIds: tIds,
        studentIds: sIds,
        teachers: tIds
          .map((id) => userMap.get(id))
          .filter((u): u is NonNullable<typeof u> => Boolean(u))
          .map((u) => ({ id: u.id, fullName: u.fullName, loginId: u.loginId })),
        students: sIds
          .map((id) => userMap.get(id))
          .filter((u): u is NonNullable<typeof u> => Boolean(u))
          .map((u) => ({ id: u.id, fullName: u.fullName, loginId: u.loginId })),
      };
    }),
    allTeachers: allUsers.filter((u) => u.role === "teacher" && u.status !== "deactivated"),
    allStudents: allUsers.filter((u) => u.role === "student" && u.status !== "deactivated"),
  };
}

export async function getAdminAllResults(
  filters?: { module?: string; status?: string; groupId?: string; search?: string },
  dbInstance: DB = db
) {
  const [attemptRows, stuUsers, allTests, allGroups, gsRows, arRows] =
    await Promise.all([
      dbInstance
        .select()
        .from(examAttempts)
        .where(isNull(examAttempts.parentAttemptId))
        .orderBy(desc(examAttempts.submittedAt), desc(examAttempts.updatedAt)),
      dbInstance
        .select({ id: users.id, fullName: users.fullName, loginId: users.loginId })
        .from(users)
        .where(eq(users.role, "student")),
      dbInstance.select({ id: tests.id, title: tests.title, module: tests.module }).from(tests),
      dbInstance.select({ id: groups.id, name: groups.name }).from(groups),
      dbInstance.select().from(groupStudents),
      dbInstance.select().from(assessmentResults),
    ]);

  const stuMap = new Map(stuUsers.map((s) => [s.id, s]));
  const testMap = new Map(allTests.map((t) => [t.id, t]));
  const groupMap = new Map(allGroups.map((g) => [g.id, g.name]));
  const arMap = new Map(arRows.map((ar) => [ar.attemptId, ar]));
  const stuGroupIds = new Map<string, string[]>();
  for (const r of gsRows) {
    const arr = stuGroupIds.get(r.studentId) ?? [];
    arr.push(r.groupId);
    stuGroupIds.set(r.studentId, arr);
  }

  const q = filters?.search?.trim().toLowerCase() ?? "";

  const results = attemptRows
    .filter((a) => a.status !== "in_progress")
    .map((a) => {
      const stu = stuMap.get(a.studentId);
      const t = testMap.get(a.testId);
      const ar = arMap.get(a.id);
      const gIds = stuGroupIds.get(a.studentId) ?? [];
      return {
        attemptId: a.id,
        studentId: a.studentId,
        studentName: stu?.fullName ?? "Student",
        studentLoginId: stu?.loginId ?? "",
        groupIds: gIds,
        groupNames: gIds.map((id) => groupMap.get(id)).filter((x): x is string => Boolean(x)),
        testId: a.testId,
        testTitle: t?.title ?? "IELTS Test",
        module: t?.module ?? "reading",
        status: a.status,
        rawScore: a.rawScore,
        bandScore:
          t?.module === "full_mock" ? a.overallBand : ar?.band ?? a.bandScore,
        submittedAt: a.submittedAt ?? a.updatedAt,
      };
    })
    .filter((r) => {
      if (filters?.module && filters.module !== "all" && r.module !== filters.module) {
        return false;
      }
      if (filters?.status && filters.status !== "all" && r.status !== filters.status) {
        return false;
      }
      if (filters?.groupId && !r.groupIds.includes(filters.groupId)) {
        return false;
      }
      if (q) {
        const hay = `${r.studentName} ${r.studentLoginId} ${r.testTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  return {
    results,
    groups: allGroups,
  };
}

export async function getAdminScoringTables(dbInstance: DB = db) {
  const [tables, rows] = await Promise.all([
    dbInstance.select().from(bandTables).orderBy(bandTables.module),
    dbInstance
      .select()
      .from(bandTableRows)
      .orderBy(bandTableRows.minRaw),
  ]);

  const rowsByTable = new Map<string, typeof rows>();
  for (const r of rows) {
    const arr = rowsByTable.get(r.tableId) ?? [];
    arr.push(r);
    rowsByTable.set(r.tableId, arr);
  }

  return tables.map((tbl) => ({
    ...tbl,
    rows: (rowsByTable.get(tbl.id) ?? []).sort((a, b) => a.minRaw - b.minRaw),
  }));
}

export async function getAdminLogsData(
  filters?: { action?: string; portal?: string },
  dbInstance: DB = db
) {
  const [logs, logins] = await Promise.all([
    dbInstance
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(120),
    dbInstance
      .select()
      .from(loginAttempts)
      .orderBy(desc(loginAttempts.createdAt))
      .limit(120),
  ]);

  const actorIds = Array.from(
    new Set(logs.map((l) => l.actorUserId).filter((x): x is string => Boolean(x)))
  );
  const actors =
    actorIds.length > 0
      ? await dbInstance
          .select({ id: users.id, fullName: users.fullName, loginId: users.loginId })
          .from(users)
          .where(inArray(users.id, actorIds))
      : [];
  const actorMap = new Map(actors.map((a) => [a.id, a]));

  const actionQuery = filters?.action?.trim().toLowerCase() ?? "";

  return {
    activityLogs: logs
      .filter((l) =>
        actionQuery ? l.action.toLowerCase().includes(actionQuery) : true
      )
      .map((l) => {
        const actor = l.actorUserId ? actorMap.get(l.actorUserId) : undefined;
        return {
          ...l,
          actorLabel: actor
            ? `${actor.fullName} (${actor.loginId})`
            : l.actorRole ?? "System",
        };
      }),
    loginAttempts: logins.filter((la) =>
      filters?.portal && filters.portal !== "all" ? la.portal === filters.portal : true
    ),
  };
}
