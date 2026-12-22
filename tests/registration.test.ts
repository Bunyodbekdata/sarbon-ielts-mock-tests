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
import { normalizeContact, normalizePhone } from "@/lib/phone";

describe("Dual-mode student entry: direct admin creation & simplified approval-based registration", () => {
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

  it("normalizes phone numbers and Telegram usernames consistently", () => {
    expect(normalizePhone("+998 90 123 45 67")).toBe("998901234567");
    expect(normalizePhone("90 123-45-67")).toBe("998901234567");
    expect(normalizePhone("123")).toBeNull();

    expect(normalizeContact("+998 90 123 45 67")).toEqual({
      kind: "phone",
      normalized: "998901234567",
      display: "+998 90 123 45 67",
    });
    expect(normalizeContact("@Azizbek_IELTS")).toEqual({
      kind: "telegram",
      normalized: "@azizbek_ielts",
      display: "@azizbek_ielts",
    });
    expect(normalizeContact("https://t.me/madina_99")).toEqual({
      kind: "telegram",
      normalized: "@madina_99",
      display: "@madina_99",
    });
    expect(normalizeContact("ab")).toBeNull();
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

  it("Method 2 (Telegram): passwordless request -> admin assigns Login & Password -> student signs in & auto-enters group", async () => {
    const opts = await getPublicRegistrationOptions(testDb);
    expect(opts.teachers.map((t) => t.id)).toContain("teacher-1");
    expect(opts.groups.find((g) => g.id === "group-1")?.teacherIds).toContain("teacher-1");

    const submitted = await submitRegistrationRequestCore(
      {
        fullName: "Madina Rustamova",
        phone: "@madina_ielts",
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
    expect(submitted.summary.phone).toBe("@madina_ielts");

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

    // Admin approves and sets Login & Password (or leaves blank to auto-generate)
    const approved = await approveRegistrationRequestCore(
      adminActor,
      {
        requestId: submitted.requestId,
        groupId: "group-1",
        teacherId: "teacher-1",
        loginId: "madina01",
        password: "srb2026",
        now: now + 8000,
      },
      undefined,
      testDb
    );
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.loginId).toBe("madina01");
    expect(approved.plainPassword).toBe("srb2026");
    expect(approved.contact).toBe("@madina_ielts");

    const membership = await testDb
      .select()
      .from(schema.groupStudents)
      .where(eq(schema.groupStudents.studentId, approved.userId))
      .get();
    expect(membership?.groupId).toBe("group-1");

    // Status poll auto-signs student in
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
    }

    // Student signs in with the admin-sent Login & Password
    const directLogin = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "madina01",
        password: "srb2026",
        ip: "10.0.0.6",
        userAgent: "vitest",
        now: now + 10000,
      },
      testDb
    );
    expect(directLogin.ok).toBe(true);
  });

  it("Method 2 (auto-credentials & rejection): auto-generates Login & Password when blank, and handles rejection", async () => {
    const req1 = await submitRegistrationRequestCore(
      {
        fullName: "Sardorbek Auto",
        phone: "+998 93 777 88 99",
        teacherId: "teacher-1",
        groupId: "group-1",
        ip: "10.0.0.9",
        userAgent: "vitest",
        now: now + 20000,
      },
      testDb
    );
    expect(req1.ok).toBe(true);
    if (!req1.ok) return;

    const approved = await approveRegistrationRequestCore(
      adminActor,
      { requestId: req1.requestId, groupId: "group-1", now: now + 21000 },
      undefined,
      testDb
    );
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.loginId).toMatch(/^SRB-\d{4}-\d{4}$/);
    expect(approved.plainPassword).toMatch(/^srb\d{4}$/);

    const loginAuto = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: approved.loginId,
        password: approved.plainPassword!,
        ip: "10.0.0.9",
        userAgent: "vitest",
        now: now + 22000,
      },
      testDb
    );
    expect(loginAuto.ok).toBe(true);

    const req2 = await submitRegistrationRequestCore(
      {
        fullName: "Test Rejected",
        phone: "@rejected_user",
        teacherId: "teacher-1",
        groupId: "group-2",
        ip: "10.0.0.10",
        userAgent: "vitest",
        now: now + 23000,
      },
      testDb
    );
    expect(req2.ok).toBe(true);
    if (!req2.ok) return;

    const rejected = await rejectRegistrationRequestCore(
      adminActor,
      { requestId: req2.requestId, reason: "Wrong group", now: now + 24000 },
      undefined,
      testDb
    );
    expect(rejected.ok).toBe(true);
  });
});
