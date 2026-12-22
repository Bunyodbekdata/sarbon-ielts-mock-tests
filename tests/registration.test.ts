import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { seedDefaults } from "@/server/db/seed-defaults";
import type { DB } from "@/server/db";
import { getUserFromSessionToken, loginWithPasswordCore } from "@/server/auth";
import { createManagedUser } from "@/server/admin/users";
import {
  approveRegistrationRequestCore,
  checkRegistrationRequestStatusCore,
  getPublicRegistrationOptions,
  rejectRegistrationRequestCore,
  submitRegistrationRequestCore,
} from "@/server/registration";
import { normalizePhone } from "@/lib/phone";

describe("Dual-mode student entry: direct admin creation & approval-based registration", () => {
  let tmpDir: string;
  let testDb: DB;
  let client: ReturnType<typeof createClient>;
  const now = 1_720_000_000_000;
  const adminActor = { id: "admin-1", role: "admin" as const };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sarbon-reg-test-"));
    const dbPath = path.join(tmpDir, "test.db");
    client = createClient({ url: `file:${dbPath}` });
    testDb = drizzle(client, { schema }) as unknown as DB;
    await runMigrations(testDb);
    await seedDefaults(testDb);

    await testDb.insert(schema.users).values([
      {
        id: "admin-1",
        role: "admin",
        loginId: "admin",
        fullName: "Super Admin",
        status: "active",
        locale: "en",
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "teacher-1",
        role: "teacher",
        loginId: "TCH-01",
        fullName: "Teacher Dilshod",
        status: "active",
        locale: "uz",
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await testDb.insert(schema.groups).values([
      {
        id: "group-1",
        name: "Schollars",
        level: "IELTS 7.0+",
        status: "active",
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "group-2",
        name: "Pre-IELTS A",
        level: "Pre-IELTS",
        status: "active",
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await testDb.insert(schema.groupTeachers).values({
      groupId: "group-1",
      teacherId: "teacher-1",
      role: "owner",
      assignedAt: now,
    });
  });

  afterAll(() => {
    try {
      client.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  });

  it("normalizes Uzbekistan and international phone formats consistently", () => {
    expect(normalizePhone("+998 90 123 45 67")).toBe("998901234567");
    expect(normalizePhone("90 123-45-67")).toBe("998901234567");
    expect(normalizePhone("998901234567")).toBe("998901234567");
    expect(normalizePhone("123")).toBeNull();
  });

  it("Method 1: admin adds student directly to teacher's group with immediate password", async () => {
    const created = await createManagedUser(
      adminActor,
      {
        role: "student",
        fullName: "Javohir Alimov",
        loginId: "javohir01",
        phone: "+998 90 111 22 33",
        password: "pass1234",
        groupIds: ["group-1"],
        now,
      },
      undefined,
      testDb
    );

    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.directPasswordSet).toBe(true);
    expect(created.activationCode).toBeNull();

    // Student can sign in immediately with loginId OR formatted phone number
    const loginById = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "javohir01",
        password: "pass1234",
        ip: "127.0.0.1",
        userAgent: "vitest",
        now: now + 1000,
      },
      testDb
    );
    expect(loginById.ok).toBe(true);

    const loginByPhone = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "90 111 22 33",
        password: "pass1234",
        ip: "127.0.0.1",
        userAgent: "vitest",
        now: now + 2000,
      },
      testDb
    );
    expect(loginByPhone.ok).toBe(true);
  });

  it("Method 2: student requests access, waits pending, auto-signs in on admin approval, and lands in chosen group", async () => {
    const opts = await getPublicRegistrationOptions(testDb);
    expect(opts.teachers.map((t) => t.id)).toContain("teacher-1");
    expect(opts.groups.find((g) => g.id === "group-1")?.teacherIds).toContain("teacher-1");

    const submitted = await submitRegistrationRequestCore(
      {
        fullName: "Madina Rustamova",
        phone: "+998 91 555 66 77",
        password: "mypass2026",
        teacherId: "teacher-1",
        groupId: "group-1",
        ip: "10.0.0.5",
        userAgent: "vitest",
        now: now + 5000,
      },
      testDb
    );
    expect(submitted.ok).toBe(true);
    if (!submitted.ok) return;

    // While pending, signing in with phone + valid password returns registrationPending
    const pendingLogin = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "+998 91 555 66 77",
        password: "mypass2026",
        ip: "10.0.0.5",
        userAgent: "vitest",
        now: now + 6000,
      },
      testDb
    );
    expect(pendingLogin.ok).toBe(false);
    if (!pendingLogin.ok) {
      expect(pendingLogin.errorKey).toBe("auth.registrationPending");
    }

    // Status poll while pending does not auto-sign in
    const cookieVal = `${submitted.requestId}.${submitted.rawStatusToken}`;
    const poll1 = await checkRegistrationRequestStatusCore(
      cookieVal,
      { ip: "10.0.0.5", userAgent: "vitest", now: now + 7000 },
      testDb
    );
    expect(poll1.found).toBe(true);
    if (poll1.found) {
      expect(poll1.summary.status).toBe("pending");
      expect(poll1.autoSignIn).toBeUndefined();
    }

    // Admin approves and keeps/assigns group-1
    const approved = await approveRegistrationRequestCore(
      adminActor,
      {
        requestId: submitted.requestId,
        groupId: "group-1",
        teacherId: "teacher-1",
        now: now + 8000,
      },
      undefined,
      testDb
    );
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.loginId).toBe("+998915556677");

    // Verify group membership
    const membership = await testDb
      .select()
      .from(schema.groupStudents)
      .where(eq(schema.groupStudents.studentId, approved.userId))
      .get();
    expect(membership?.groupId).toBe("group-1");

    // Status poll now auto-signs the student in with a valid session!
    const poll2 = await checkRegistrationRequestStatusCore(
      cookieVal,
      { ip: "10.0.0.5", userAgent: "vitest", now: now + 9000 },
      testDb
    );
    expect(poll2.found).toBe(true);
    if (poll2.found) {
      expect(poll2.summary.status).toBe("approved");
      expect(poll2.autoSignIn?.redirectTo).toBe("/student");
      const sessUser = await getUserFromSessionToken(
        poll2.autoSignIn?.rawToken,
        testDb,
        now + 9500
      );
      expect(sessUser?.id).toBe(approved.userId);
      expect(sessUser?.role).toBe("student");
    }

    // Also student can sign in normally from any device using phone + password
    const directLogin = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "91 555 66 77",
        password: "mypass2026",
        ip: "10.0.0.6",
        userAgent: "vitest",
        now: now + 10000,
      },
      testDb
    );
    expect(directLogin.ok).toBe(true);
  });

  it("Method 2 rejection: admin declines request and student sees rejected status", async () => {
    const submitted = await submitRegistrationRequestCore(
      {
        fullName: "Test Rejected",
        phone: "+998 93 777 88 99",
        password: "secret99",
        teacherId: "teacher-1",
        groupId: "group-2",
        ip: "10.0.0.9",
        userAgent: "vitest",
        now: now + 20000,
      },
      testDb
    );
    expect(submitted.ok).toBe(true);
    if (!submitted.ok) return;

    const rejected = await rejectRegistrationRequestCore(
      adminActor,
      { requestId: submitted.requestId, reason: "Wrong group", now: now + 21000 },
      undefined,
      testDb
    );
    expect(rejected.ok).toBe(true);

    const loginAttempt = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "+998937778899",
        password: "secret99",
        ip: "10.0.0.9",
        userAgent: "vitest",
        now: now + 22000,
      },
      testDb
    );
    expect(loginAttempt.ok).toBe(false);
    if (!loginAttempt.ok) {
      expect(loginAttempt.errorKey).toBe("auth.registrationRejected");
    }
  });
});
