import "server-only";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db, type DB } from "./db";
import {
  assessmentResults,
  audioRecordings,
  examAttempts,
  files,
  groupStudents,
  groupTeachers,
  questionGroups,
  readingPassages,
  speakingSubmissions,
  testAssignments,
  testSections,
  tests,
  writingSubmissions,
} from "./db/schema";
import {
  getCurrentUser,
  type AuthenticatedUser,
  type UserRole,
} from "./auth";

export class AuthError extends Error {
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN";
  constructor(code: "UNAUTHENTICATED" | "FORBIDDEN", message?: string) {
    super(message || code);
    this.code = code;
  }
}

export async function requireRole(
  allowed: UserRole | UserRole[]
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("UNAUTHENTICATED");
  }
  const roles = Array.isArray(allowed) ? allowed : [allowed];
  if (!roles.includes(user.role)) {
    throw new AuthError("FORBIDDEN");
  }
  return user;
}

export async function requirePortalRole(
  portalRole: UserRole
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/${portalRole}/login`);
  }
  if (user.role !== portalRole) {
    redirect(`/${user.role}`);
  }
  return user;
}

export async function getTeacherGroupIds(
  teacherId: string,
  dbInstance: DB = db
): Promise<string[]> {
  const rows = await dbInstance
    .select({ groupId: groupTeachers.groupId })
    .from(groupTeachers)
    .where(eq(groupTeachers.teacherId, teacherId));
  return rows.map((r) => r.groupId);
}

export async function canAccessGroup(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  groupId: string,
  dbInstance: DB = db
): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.role === "teacher") {
    const row = await dbInstance
      .select({ groupId: groupTeachers.groupId })
      .from(groupTeachers)
      .where(
        and(
          eq(groupTeachers.groupId, groupId),
          eq(groupTeachers.teacherId, actor.id)
        )
      )
      .get();
    return Boolean(row);
  }
  const row = await dbInstance
    .select({ groupId: groupStudents.groupId })
    .from(groupStudents)
    .where(
      and(
        eq(groupStudents.groupId, groupId),
        eq(groupStudents.studentId, actor.id)
      )
    )
    .get();
  return Boolean(row);
}

export async function canAccessStudent(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  studentId: string,
  dbInstance: DB = db
): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.role === "student") return actor.id === studentId;

  const teacherGroups = await getTeacherGroupIds(actor.id, dbInstance);
  if (teacherGroups.length === 0) return false;

  const match = await dbInstance
    .select({ studentId: groupStudents.studentId })
    .from(groupStudents)
    .where(
      and(
        eq(groupStudents.studentId, studentId),
        inArray(groupStudents.groupId, teacherGroups)
      )
    )
    .get();
  return Boolean(match);
}

export async function canAccessAttempt(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  attemptId: string,
  dbInstance: DB = db
): Promise<boolean> {
  if (actor.role === "admin") return true;
  const attempt = await dbInstance
    .select({
      id: examAttempts.id,
      studentId: examAttempts.studentId,
    })
    .from(examAttempts)
    .where(eq(examAttempts.id, attemptId))
    .get();
  if (!attempt) return false;

  if (actor.role === "student") {
    return attempt.studentId === actor.id;
  }
  return canAccessStudent(actor, attempt.studentId, dbInstance);
}

export async function canEditTest(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  testId: string,
  dbInstance: DB = db
): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.role !== "teacher") return false;
  const test = await dbInstance
    .select({ id: tests.id, createdBy: tests.createdBy })
    .from(tests)
    .where(eq(tests.id, testId))
    .get();
  return Boolean(test && test.createdBy === actor.id);
}

export async function canAccessFile(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  fileId: string,
  dbInstance: DB = db
): Promise<boolean> {
  if (actor.role === "admin") return true;

  const file = await dbInstance
    .select()
    .from(files)
    .where(eq(files.id, fileId))
    .get();
  if (!file) return false;

  if (file.kind !== "checked_pdf" && file.ownerUserId === actor.id) return true;

  // Test assets (audio, images, pdfs)
  if (
    file.kind === "test_audio" ||
    file.kind === "test_image" ||
    file.kind === "test_pdf"
  ) {
    let resolvedTestId = file.testId;
    if (!resolvedTestId) {
      const sec = await dbInstance
        .select({ testId: testSections.testId })
        .from(testSections)
        .where(eq(testSections.audioFileId, fileId))
        .get();
      if (sec) resolvedTestId = sec.testId;
    }
    if (!resolvedTestId) {
      const passage = await dbInstance
        .select({ testId: testSections.testId })
        .from(readingPassages)
        .innerJoin(testSections, eq(readingPassages.sectionId, testSections.id))
        .where(eq(readingPassages.imageFileId, fileId))
        .get();
      if (passage) resolvedTestId = passage.testId;
    }
    if (!resolvedTestId) {
      const qg = await dbInstance
        .select({ testId: testSections.testId })
        .from(questionGroups)
        .innerJoin(testSections, eq(questionGroups.sectionId, testSections.id))
        .where(eq(questionGroups.imageFileId, fileId))
        .get();
      if (qg) resolvedTestId = qg.testId;
    }

    if (actor.role === "teacher") {
      if (!resolvedTestId) {
        return false;
      }
      const t = await dbInstance
        .select({ createdBy: tests.createdBy, status: tests.status })
        .from(tests)
        .where(eq(tests.id, resolvedTestId))
        .get();
      if (!t) return false;
      return t.createdBy === actor.id || t.status === "published";
    }

    // Student can access test images/audio only if assigned or attempted
    if (!resolvedTestId) return false;

    const directAttempt = await dbInstance
      .select({ id: examAttempts.id })
      .from(examAttempts)
      .where(
        and(
          eq(examAttempts.studentId, actor.id),
          eq(examAttempts.testId, resolvedTestId)
        )
      )
      .get();
    if (directAttempt) return true;

    const studentGroups = await dbInstance
      .select({ groupId: groupStudents.groupId })
      .from(groupStudents)
      .where(eq(groupStudents.studentId, actor.id));
    const gIds = studentGroups.map((g) => g.groupId);

    const directAssignment = await dbInstance
      .select({ id: testAssignments.id })
      .from(testAssignments)
      .where(
        and(
          eq(testAssignments.testId, resolvedTestId),
          eq(testAssignments.studentId, actor.id)
        )
      )
      .get();
    if (directAssignment) return true;

    if (gIds.length > 0) {
      const groupAssignment = await dbInstance
        .select({ id: testAssignments.id })
        .from(testAssignments)
        .where(
          and(
            eq(testAssignments.testId, resolvedTestId),
            inArray(testAssignments.groupId, gIds)
          )
        )
        .get();
      if (groupAssignment) return true;
    }

    return false;
  }

  // Speaking audio: owner student or assigned teacher
  if (file.kind === "speaking_audio") {
    const rec = await dbInstance
      .select({ studentId: examAttempts.studentId })
      .from(audioRecordings)
      .innerJoin(
        speakingSubmissions,
        eq(audioRecordings.submissionId, speakingSubmissions.id)
      )
      .innerJoin(
        examAttempts,
        eq(speakingSubmissions.attemptId, examAttempts.id)
      )
      .where(eq(audioRecordings.fileId, fileId))
      .get();
    if (!rec) return false;
    return canAccessStudent(actor, rec.studentId, dbInstance);
  }

  // Writing PDF: student owner or assigned teacher
  if (file.kind === "writing_pdf") {
    const sub = await dbInstance
      .select({ studentId: examAttempts.studentId })
      .from(writingSubmissions)
      .innerJoin(examAttempts, eq(writingSubmissions.attemptId, examAttempts.id))
      .where(eq(writingSubmissions.pdfFileId, fileId))
      .get();
    if (!sub) return false;
    return canAccessStudent(actor, sub.studentId, dbInstance);
  }

  // Checked PDF / Result PDF: student owner (only when published for checked_pdf) or assigned teacher
  if (file.kind === "checked_pdf") {
    const res = await dbInstance
      .select({
        studentId: examAttempts.studentId,
        status: assessmentResults.status,
      })
      .from(assessmentResults)
      .innerJoin(examAttempts, eq(assessmentResults.attemptId, examAttempts.id))
      .where(eq(assessmentResults.checkedPdfFileId, fileId))
      .get();
    if (!res) return false;
    if (actor.role === "student") {
      return res.studentId === actor.id && res.status === "published";
    }
    return canAccessStudent(actor, res.studentId, dbInstance);
  }

  if (file.kind === "result_pdf") {
    if (!file.ownerUserId) return false;
    return canAccessStudent(actor, file.ownerUserId, dbInstance);
  }

  return false;
}
