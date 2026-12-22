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
import { activateWithCodeCore, loginWithPasswordCore } from "@/server/auth";
import {
  bulkImportStudentsCore,
  createManagedUser,
  purgeDemoDataCore,
  rescoreBandTableCore,
} from "@/server/admin/users";

describe("Super Admin user creation, bulk import, rescoring & demo purge", () => {
  let tmpDir: string;
  let testDb: DB;
  let client: ReturnType<typeof createClient>;
  const now = 1_720_000_000_000;
  const adminActor = { id: "admin-1", role: "admin" as const };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sarbon-admin-test-"));
    const dbPath = path.join(tmpDir, "test.db");
    client = createClient({ url: `file:${dbPath}` });
    testDb = drizzle(client, { schema }) as unknown as DB;
    await runMigrations(testDb);
    await seedDefaults(testDb);

    await testDb.insert(schema.users).values({
      id: "admin-1",
      role: "admin",
      loginId: "admin",
      fullName: "Super Admin",
      status: "active",
      locale: "en",
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });
  });

  afterAll(() => {
    try {
      client.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Windows libsql file handle release tolerance
    }
  });

  it("creates student with sequential SRB-YYYY-NNNN ID + one-time activation code and completes activation", async () => {
    const created = await createManagedUser(
      adminActor,
      {
        role: "student",
        fullName: "Malika Karimova",
        targetBand: 7.5,
        now,
      },
      undefined,
      testDb
    );

    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const expectedPrefix = `SRB-${new Date(now).getUTCFullYear()}-0001`;
    expect(created.loginId).toBe(expectedPrefix);
    expect(created.activationCode).toHaveLength(10);
    if (!created.activationCode) return;

    const activated = await activateWithCodeCore(
      {
        portal: "student",
        loginId: created.loginId,
        code: created.activationCode,
        newPassword: "StrongPassword123!",
        ip: "127.0.0.1",
        userAgent: "vitest",
        now: now + 1000,
      },
      testDb
    );
    expect(activated.ok).toBe(true);

    const loginRes = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: created.loginId,
        password: "StrongPassword123!",
        ip: "127.0.0.1",
        userAgent: "vitest",
        now: now + 2000,
      },
      testDb
    );
    expect(loginRes.ok).toBe(true);
  });

  it("bulk imports students creating missing groups and reports invalid rows cleanly", async () => {
    const result = await bulkImportStudentsCore(
      adminActor,
      [
        { fullName: "Student One", groupName: "IELTS B2 Morning", targetBand: 7.0 },
        { fullName: "", groupName: "IELTS B2 Morning" },
        { fullName: "Student Two", groupName: "IELTS B2 Morning", email: "two@sarbon.uz" },
      ],
      undefined,
      testDb,
      now + 5000
    );

    expect(result.created).toHaveLength(2);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.row).toBe(2);

    const grp = await testDb
      .select()
      .from(schema.groups)
      .where(eq(schema.groups.name, "IELTS B2 Morning"))
      .get();
    expect(grp).toBeDefined();
  });

  it("rescores submitted objective attempts after editing band table", async () => {
    const table = await testDb
      .select()
      .from(schema.bandTables)
      .where(eq(schema.bandTables.module, "listening"))
      .get();
    expect(table).toBeDefined();
    if (!table) return;

    await testDb.insert(schema.tests).values({
      id: "l-rescore",
      title: "Rescore Listening",
      module: "listening",
      durationSeconds: 1800,
      status: "published",
      source: "custom",
      createdAt: now,
      updatedAt: now,
    });
    const stu = await createManagedUser(
      adminActor,
      { role: "student", fullName: "Rescore Stu", now },
      undefined,
      testDb
    );
    if (!stu.ok) throw new Error("stu failed");

    await testDb.insert(schema.testAssignments).values({
      id: "asg-rescore",
      testId: "l-rescore",
      studentId: stu.userId,
      opensAt: now - 1000,
      closesAt: now + 100_000,
      maxAttempts: 1,
      createdAt: now,
    });
    await testDb.insert(schema.examAttempts).values({
      id: "att-rescore",
      assignmentId: "asg-rescore",
      testId: "l-rescore",
      studentId: stu.userId,
      attemptNo: 1,
      status: "submitted",
      rawScore: 30,
      bandScore: 7.0,
      bandTableIdUsed: table.id,
      startedAt: now,
      submittedAt: now + 500,
      createdAt: now,
      updatedAt: now,
    });

    // Update listening row containing raw 30 -> bump band from 7.0 to 7.5
    const rows = await testDb
      .select()
      .from(schema.bandTableRows)
      .where(eq(schema.bandTableRows.tableId, table.id));
    for (const r of rows) {
      if (r.minRaw <= 30 && r.maxRaw >= 30) {
        await testDb
          .update(schema.bandTableRows)
          .set({ band: 7.5 })
          .where(eq(schema.bandTableRows.id, r.id));
      }
    }

    const rescoreRes = await rescoreBandTableCore(
      adminActor,
      table.id,
      undefined,
      testDb,
      now + 10_000
    );
    expect(rescoreRes.ok).toBe(true);
    if (rescoreRes.ok) expect(rescoreRes.rescoredAttempts).toBe(1);

    const updated = await testDb
      .select()
      .from(schema.examAttempts)
      .where(eq(schema.examAttempts.id, "att-rescore"))
      .get();
    expect(updated?.bandScore).toBe(7.5);
  });

  it("purges only isDemo users, groups, and attempts while preserving non-demo records", async () => {
    await testDb.insert(schema.users).values({
      id: "demo-stu-purge",
      role: "student",
      loginId: "SRB-DEMO-PURGE",
      fullName: "Demo Purge",
      status: "active",
      locale: "en",
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
    await testDb.insert(schema.groups).values({
      id: "demo-grp-purge",
      name: "Demo Purge Group",
      level: "B2",
      status: "active",
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });

    const res = await purgeDemoDataCore(adminActor, undefined, testDb, now + 20_000);
    expect(res.deletedUsers).toBe(1);

    const goneUser = await testDb
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, "demo-stu-purge"))
      .get();
    expect(goneUser).toBeUndefined();

    const keptAdmin = await testDb
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, "admin-1"))
      .get();
    expect(keptAdmin).toBeDefined();
  });
});
