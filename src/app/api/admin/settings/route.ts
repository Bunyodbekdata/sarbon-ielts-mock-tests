import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { hashPassword } from "@/server/auth";
import { db } from "@/server/db";
import { platformSettings } from "@/server/db/schema";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { getAllSettings } from "@/server/settings";
import { logActivity } from "@/server/audit";

const updateSettingsSchema = z.object({
  lockout_threshold: z.number().int().min(1).max(50).optional(),
  lockout_minutes: z.number().int().min(1).max(1440).optional(),
  ip_rate_limit: z
    .object({
      maxAttempts: z.number().int().min(3).max(500),
      windowMinutes: z.number().int().min(1).max(120),
    })
    .optional(),
  session_hours_student_teacher: z.number().int().min(1).max(720).optional(),
  session_hours_admin: z.number().int().min(1).max(720).optional(),
  writing_task2_weight: z.number().min(1).max(4).optional(),
  assessment_rounding: z.enum(["nearest_half_up", "down_to_half"]).optional(),
  listening_review_seconds: z.number().int().min(0).max(600).optional(),
  default_durations: z
    .object({
      reading: z.number().int().min(60).max(14400),
      writing: z.number().int().min(60).max(14400),
      speaking: z.number().int().min(60).max(7200),
    })
    .optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  default_locale: z.enum(["en", "uz"]).optional(),
  enabled_locales: z.array(z.enum(["en", "uz"])).min(1).optional(),
  access_gate_enabled: z.boolean().optional(),
  newAccessGateCode: z.string().trim().min(4).max(64).optional().or(z.literal("")),
});

export async function GET() {
  try {
    await requireRole("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await getAllSettings();
  const { access_gate_code_hash, ...safeSettings } = settings;
  return NextResponse.json({
    ok: true,
    settings: {
      ...safeSettings,
      hasAccessGateCode: Boolean(access_gate_code_hash),
    },
  });
}

export async function PUT(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings payload" },
      { status: 400 }
    );
  }

  const { newAccessGateCode, ...directKeys } = parsed.data;
  const now = Date.now();
  const updates: Array<[string, unknown]> = Object.entries(directKeys).filter(
    ([, v]) => v !== undefined
  );

  if (newAccessGateCode && newAccessGateCode.trim().length > 0) {
    const hashed = await hashPassword(newAccessGateCode.trim());
    updates.push(["access_gate_code_hash", hashed]);
  }

  for (const [key, val] of updates) {
    await db
      .insert(platformSettings)
      .values({
        key,
        valueJson: JSON.stringify(val),
        updatedBy: actor.id,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          valueJson: JSON.stringify(val),
          updatedBy: actor.id,
          updatedAt: now,
        },
      });
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: actor.id,
    actorRole: actor.role,
    action: "admin.update_settings",
    targetType: "platform_settings",
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { keys: updates.map(([k]) => k) },
    now,
  });

  return NextResponse.json({ ok: true });
}
