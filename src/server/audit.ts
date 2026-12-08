import "server-only";
import { db } from "./db";
import { activityLogs } from "./db/schema";

export interface LogActivityInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
  now?: number;
}

export async function logActivity(
  input: LogActivityInput,
  dbInstance = db
): Promise<void> {
  await dbInstance.insert(activityLogs).values({
    id: crypto.randomUUID(),
    actorUserId: input.actorUserId ?? null,
    actorRole: input.actorRole ?? null,
    action: input.action,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    metadataJson: JSON.stringify(input.metadata ?? {}),
    createdAt: input.now ?? Date.now(),
  });
}
