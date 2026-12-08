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
  canAccessAttempt,
  canAccessFile,
  canAccessGroup,
  canAccessStudent,
  canEditTest,
} from "@/server/authz";
import type { DB } from "@/server/db";

describe("Authorization permission matrix", () => {
  let tmpDir: string;
  let testDb: DB;
  let client: ReturnType<typeof createClient>;

  const studentA = { id: "stu-a", role: "student" as const };
  const studentB = { id: "stu-b", role: "student" as const };
  const teacherX = { id: "tch-x", role: "teacher" as const };
  const admin = { id: "adm-1", role: "admin" as const };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sarbon-authz-test-"));
    const dbPath = path.join(tmpDir, "test.db");
    client = createClient({ url: `file:${dbPath}` });
    testDb = drizzle(client, { schema }) as unknown as DB;
    await runMigrations(testDb);
    await seedDefaults(testDb);

    const now = 1_700_000_000_000;
    await testDb.insert(schema.users).values([
      {
        id: "stu-a",
        role: "student",
        loginId: "SRB-A",
        fullName: "Student A",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "stu-b",
        role: "student",
        loginId: "SRB-B",
        fullName: "Student B",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "tch-x",
        role: "teacher",
        loginId: "TCH-X",
        fullName: "Teacher X",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "tch-y",
        role: "teacher",
        loginId: "TCH-Y",
        fullName: "Teacher Y",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "adm-1",
        role: "admin",
        loginId: "admin",
        fullName: "Super Admin",
        status: "active",
        locale: "en",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await testDb.insert(schema.groups).values([
      { id: "grp-x", name: "Group X", level: "B2", status: "active", createdAt: now, updatedAt: now },
      { id: "grp-y", name: "Group Y", level: "C1", status: "active", createdAt: now, updatedAt: now },
    ]);

    await testDb.insert(schema.groupTeachers).values([
      { groupId: "grp-x", teacherId: "tch-x", role: "owner", assignedAt: now },
      { groupId: "grp-y", teacherId: "tch-y", role: "owner", assignedAt: now },
    ]);

    await testDb.insert(schema.groupStudents).values([
      { groupId: "grp-x", studentId: "stu-a", joinedAt: now },
      { groupId: "grp-y", studentId: "stu-b", joinedAt: now },
    ]);

    await testDb.insert(schema.tests).values({
      id: "test-1",
      title: "Sample Reading",
      module: "reading",
      readingVariant: "academic",
      durationSeconds: 3600,
      status: "published",
      source: "custom",
      createdBy: "tch-y",
      createdAt: now,
      updatedAt: now,
    });

    await testDb.insert(schema.testAssignments).values({
      id: "asg-b",
      testId: "test-1",
      studentId: "stu-b",
      opensAt: now - 1000,
      closesAt: now + 100_000,
      assignedBy: "adm-1",
      createdAt: now,
    });

    await testDb.insert(schema.examAttempts).values({
      id: "att-b",
      assignmentId: "asg-b",
      testId: "test-1",
      studentId: "stu-b",
      attemptNo: 1,
      status: "in_progress",
      startedAt: now,
      expiresAt: now + 3600_000,
      createdAt: now,
      updatedAt: now,
    });

    await testDb.insert(schema.files).values({
      id: "file-res-b",
      storageKey: "results/b.pdf",
      originalName: "result-b.pdf",
      mime: "application/pdf",
      size: 1024,
      kind: "result_pdf",
      ownerUserId: "stu-b",
      createdAt: now,
    });
  });

  afterAll(async () => {
    client.close();
    await new Promise((r) => setTimeout(r, 50));
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {}
  });

  it("isolates students from other students' attempts, profiles, and files", async () => {
    expect(await canAccessStudent(studentA, "stu-a", testDb)).toBe(true);
    expect(await canAccessStudent(studentA, "stu-b", testDb)).toBe(false);
    expect(await canAccessAttempt(studentA, "att-b", testDb)).toBe(false);
    expect(await canAccessAttempt(studentB, "att-b", testDb)).toBe(true);
    expect(await canAccessFile(studentA, "file-res-b", testDb)).toBe(false);
    expect(await canAccessFile(studentB, "file-res-b", testDb)).toBe(true);
  });

  it("restricts teachers to assigned groups unless explicitly granted", async () => {
    expect(await canAccessGroup(teacherX, "grp-x", testDb)).toBe(true);
    expect(await canAccessGroup(teacherX, "grp-y", testDb)).toBe(false);
    expect(await canAccessStudent(teacherX, "stu-a", testDb)).toBe(true);
    expect(await canAccessStudent(teacherX, "stu-b", testDb)).toBe(false);
    expect(await canAccessAttempt(teacherX, "att-b", testDb)).toBe(false);
    expect(await canEditTest(teacherX, "test-1", testDb)).toBe(false);

    // Explicitly grant Teacher X viewer access to Group Y
    await testDb.insert(schema.groupTeachers).values({
      groupId: "grp-y",
      teacherId: "tch-x",
      role: "viewer",
      assignedAt: 1_700_000_001_000,
    });
    expect(await canAccessGroup(teacherX, "grp-y", testDb)).toBe(true);
    expect(await canAccessStudent(teacherX, "stu-b", testDb)).toBe(true);
    expect(await canAccessAttempt(teacherX, "att-b", testDb)).toBe(true);
  });

  it("grants Super Admin universal access", async () => {
    expect(await canAccessGroup(admin, "grp-y", testDb)).toBe(true);
    expect(await canAccessStudent(admin, "stu-b", testDb)).toBe(true);
    expect(await canAccessAttempt(admin, "att-b", testDb)).toBe(true);
    expect(await canAccessFile(admin, "file-res-b", testDb)).toBe(true);
    expect(await canEditTest(admin, "test-1", testDb)).toBe(true);
  });

  it("blocks students from unpublished draft checked_pdf and blocks teachers from other teachers' draft assets", async () => {
    const now = 1_700_000_002_000;
    const { eq } = await import("drizzle-orm");
    const teacherY = { id: "tch-y", role: "teacher" as const };

    // Unpublished draft checked_pdf (even if legacy ownerUserId === studentId)
    await testDb.insert(schema.files).values({
      id: "file-checked-draft",
      storageKey: "checked-pdfs/draft.pdf",
      originalName: "checked-draft.pdf",
      mime: "application/pdf",
      size: 512,
      kind: "checked_pdf",
      ownerUserId: "stu-b",
      testId: "test-1",
      createdAt: now,
    });
    await testDb.insert(schema.assessmentResults).values({
      id: "ar-checked-draft",
      attemptId: "att-b",
      module: "writing",
      assessorId: "tch-y",
      status: "draft",
      checkedPdfFileId: "file-checked-draft",
      createdAt: now,
      updatedAt: now,
    });

    // Student B must NOT be able to download draft checked PDF
    expect(await canAccessFile(studentB, "file-checked-draft", testDb)).toBe(false);
    // Teacher Y (assigned to Group Y) and Admin CAN access draft checked PDF
    expect(await canAccessFile(teacherY, "file-checked-draft", testDb)).toBe(true);
    expect(await canAccessFile(admin, "file-checked-draft", testDb)).toBe(true);

    // Once published, Student B CAN access it (Student A still cannot)
    await testDb
      .update(schema.assessmentResults)
      .set({ status: "published", publishedAt: now + 100 })
      .where(eq(schema.assessmentResults.id, "ar-checked-draft"));
    expect(await canAccessFile(studentB, "file-checked-draft", testDb)).toBe(true);
    expect(await canAccessFile(studentA, "file-checked-draft", testDb)).toBe(false);

    // Unpublished draft test owned by Teacher Y with test_audio asset
    await testDb.insert(schema.tests).values({
      id: "test-draft-y",
      title: "Teacher Y Secret Draft",
      module: "listening",
      durationSeconds: 1800,
      status: "draft",
      source: "custom",
      createdBy: "tch-y",
      createdAt: now,
      updatedAt: now,
    });
    await testDb.insert(schema.files).values({
      id: "file-draft-audio-y",
      storageKey: "test-assets/draft-y.mp3",
      originalName: "secret.mp3",
      mime: "audio/mpeg",
      size: 2048,
      kind: "test_audio",
      ownerUserId: "tch-y",
      testId: "test-draft-y",
      createdAt: now,
    });

    // Teacher X must NOT access Teacher Y's draft test audio
    expect(await canAccessFile(teacherX, "file-draft-audio-y", testDb)).toBe(false);
    // Teacher Y (creator) and Admin CAN access it
    expect(await canAccessFile(teacherY, "file-draft-audio-y", testDb)).toBe(true);
    expect(await canAccessFile(admin, "file-draft-audio-y", testDb)).toBe(true);
  });
});
