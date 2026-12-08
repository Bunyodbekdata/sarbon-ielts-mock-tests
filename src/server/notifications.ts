import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db, type DB } from "./db";
import { groupStudents, groupTeachers, notifications } from "./db/schema";

export async function createNotification(
  input: {
    userId: string;
    type: string;
    titleKey: string;
    params?: Record<string, string | number>;
    link?: string | null;
    dedupeKey?: string | null;
    now?: number;
  },
  dbInstance: DB = db
): Promise<void> {
  await dbInstance
    .insert(notifications)
    .values({
      id: crypto.randomUUID(),
      userId: input.userId,
      type: input.type,
      titleKey: input.titleKey,
      paramsJson: JSON.stringify(input.params ?? {}),
      link: input.link ?? null,
      dedupeKey: input.dedupeKey ?? null,
      readAt: null,
      createdAt: input.now ?? Date.now(),
    })
    .onConflictDoNothing();
}

export async function notifyStudentTeachers(
  studentId: string,
  input: {
    type: string;
    titleKey: string;
    params: Record<string, string | number>;
    link: string;
    dedupePrefix?: string;
    now?: number;
  },
  dbInstance: DB = db
): Promise<void> {
  const sGroups = await dbInstance
    .select({ groupId: groupStudents.groupId })
    .from(groupStudents)
    .where(eq(groupStudents.studentId, studentId));
  if (sGroups.length === 0) return;

  const tRows = await dbInstance
    .select({ teacherId: groupTeachers.teacherId })
    .from(groupTeachers)
    .where(
      inArray(
        groupTeachers.groupId,
        sGroups.map((g) => g.groupId)
      )
    );
  const teacherIds = Array.from(new Set(tRows.map((t) => t.teacherId)));

  for (const teacherId of teacherIds) {
    await createNotification(
      {
        userId: teacherId,
        type: input.type,
        titleKey: input.titleKey,
        params: input.params,
        link: input.link,
        dedupeKey: input.dedupePrefix
          ? `${input.dedupePrefix}:${teacherId}`
          : null,
        now: input.now,
      },
      dbInstance
    );
  }
}
