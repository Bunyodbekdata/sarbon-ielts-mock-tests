import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { seedDefaults } from "@/server/db/seed-defaults";
import {
  activateWithCodeCore,
  hashPassword,
  issueActivationCode,
  loginWithPasswordCore,
} from "@/server/auth";
import type { DB } from "@/server/db";

describe("Authentication security, lockout & activation flow", () => {
  let tmpDir: string;
  let testDb: DB;
  let client: ReturnType<typeof createClient>;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sarbon-auth-test-"));
    const dbPath = path.join(tmpDir, "test.db");
    client = createClient({ url: `file:${dbPath}` });
    testDb = drizzle(client, { schema }) as unknown as DB;
    await runMigrations(testDb);
    await seedDefaults(testDb);

    const now = 1_700_000_000_000;
    await testDb.insert(schema.users).values([
      {
        id: "stu-1",
        role: "student",
        loginId: "SRB-2026-0001",
        fullName: "Aziza Karimova",
        passwordHash: await hashPassword("CorrectPass123!"),
        status: "active",
        locale: "en",
        failedLoginCount: 0,
        lockedUntil: null,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "stu-pending",
        role: "student",
        loginId: "SRB-2026-0002",
        fullName: "Bekzod Alimov",
        passwordHash: null,
        status: "pending_activation",
        locale: "uz",
        failedLoginCount: 0,
        lockedUntil: null,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "tch-1",
        role: "teacher",
        loginId: "TCH-0001",
        fullName: "Dilnoza Teacher",
        passwordHash: await hashPassword("TeacherPass123!"),
        status: "active",
        locale: "en",
        failedLoginCount: 0,
        lockedUntil: null,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);
  });

  afterAll(async () => {
    client.close();
    await new Promise((r) => setTimeout(r, 50));
    try {
      fs.rmSync(tmpDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100,
      });
    } catch {
      // Ignore Windows temp handle lag
    }
  });

  it("rejects wrong-portal login with a generic error", async () => {
    const t0 = 1_700_000_100_000;
    const res = await loginWithPasswordCore(
      {
        portal: "admin",
        loginId: "SRB-2026-0001",
        password: "CorrectPass123!",
        ip: "10.0.0.1",
        userAgent: "vitest",
        now: t0,
      },
      testDb
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.statusCode).toBe(401);
      expect(res.errorKey).toBe("auth.wrongPortal");
    }
  });

  it("locks account after 5 failed attempts and unlocks after 15 minutes", async () => {
    const t = 1_700_000_200_000;

    for (let i = 1; i <= 4; i++) {
      const r = await loginWithPasswordCore(
        {
          portal: "student",
          loginId: "SRB-2026-0001",
          password: "WrongPassword!",
          ip: `10.0.1.${i}`, // distinct IPs so IP rate limit isn't hit
          userAgent: "vitest",
          now: t + i * 1000,
        },
        testDb
      );
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.statusCode).toBe(401);
        expect(r.errorKey).toBe("auth.invalidCredentials");
      }
    }

    // 5th failure triggers 15-minute lockout
    const fifth = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "SRB-2026-0001",
        password: "WrongPassword!",
        ip: "10.0.1.5",
        userAgent: "vitest",
        now: t + 5000,
      },
      testDb
    );
    expect(fifth.ok).toBe(false);
    if (!fifth.ok) {
      expect(fifth.statusCode).toBe(423);
      expect(fifth.errorKey).toBe("auth.accountLocked");
    }

    // Even with the right password during lockout (14 min later), still locked
    const duringLock = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "SRB-2026-0001",
        password: "CorrectPass123!",
        ip: "10.0.1.6",
        userAgent: "vitest",
        now: t + 5000 + 14 * 60_000,
      },
      testDb
    );
    expect(duringLock.ok).toBe(false);
    if (!duringLock.ok) {
      expect(duringLock.statusCode).toBe(423);
      expect(duringLock.errorKey).toBe("auth.accountLocked");
    }

    // After 15 minutes + 1s, correct password succeeds and resets counter
    const afterUnlock = await loginWithPasswordCore(
      {
        portal: "student",
        loginId: "SRB-2026-0001",
        password: "CorrectPass123!",
        ip: "10.0.1.7",
        userAgent: "vitest",
        now: t + 5000 + 15 * 60_000 + 1000,
      },
      testDb
    );
    expect(afterUnlock.ok).toBe(true);
    if (afterUnlock.ok) {
      expect(afterUnlock.user.loginId).toBe("SRB-2026-0001");
      expect(afterUnlock.redirectTo).toBe("/student");
    }
  });

  it("activates a pending student with an issued code and prevents code reuse", async () => {
    const t = 1_700_001_500_000;
    const { code } = await issueActivationCode(
      "stu-pending",
      "activation",
      null,
      testDb,
      t
    );
    expect(code).toHaveLength(10);

    const activated = await activateWithCodeCore(
      {
        portal: "student",
        loginId: "SRB-2026-0002",
        code,
        newPassword: "NewStudentPass99!",
        ip: "10.0.2.1",
        userAgent: "vitest",
        now: t + 10_000,
      },
      testDb
    );
    expect(activated.ok).toBe(true);
    if (activated.ok) {
      expect(activated.user.status).toBe("active");
      expect(activated.redirectTo).toBe("/student");
    }

    // Reusing the same code must fail
    const reused = await activateWithCodeCore(
      {
        portal: "student",
        loginId: "SRB-2026-0002",
        code,
        newPassword: "AnotherPass99!",
        ip: "10.0.2.2",
        userAgent: "vitest",
        now: t + 20_000,
      },
      testDb
    );
    expect(reused.ok).toBe(false);
    if (!reused.ok) {
      expect(reused.errorKey).toBe("auth.invalidActivationCode");
    }
  });
});
