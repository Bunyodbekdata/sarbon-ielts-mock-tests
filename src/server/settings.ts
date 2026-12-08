import "server-only";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { platformSettings } from "./db/schema";

export interface PlatformSettingsMap {
  lockout_threshold: number;
  lockout_minutes: number;
  ip_rate_limit: { maxAttempts: number; windowMinutes: number };
  session_hours_student_teacher: number;
  session_hours_admin: number;
  assessment_rounding: "nearest_half_up" | "down_to_half";
  writing_task2_weight: number;
  listening_review_seconds: number;
  default_durations: { reading: number; writing: number; speaking: number };
  timezone: string;
  enabled_locales: string[];
  default_locale: "en" | "uz";
  access_gate_enabled: boolean;
  access_gate_code_hash: string | null;
}

const DEFAULTS: PlatformSettingsMap = {
  lockout_threshold: 5,
  lockout_minutes: 15,
  ip_rate_limit: { maxAttempts: 20, windowMinutes: 15 },
  session_hours_student_teacher: 168,
  session_hours_admin: 8,
  assessment_rounding: "nearest_half_up",
  writing_task2_weight: 2,
  listening_review_seconds: 120,
  default_durations: { reading: 3600, writing: 3600, speaking: 900 },
  timezone: "Asia/Tashkent",
  enabled_locales: ["en", "uz"],
  default_locale: "en",
  access_gate_enabled: false,
  access_gate_code_hash: null,
};

export async function getSetting<K extends keyof PlatformSettingsMap>(
  key: K,
  dbInstance = db
): Promise<PlatformSettingsMap[K]> {
  const row = await dbInstance
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, key))
    .get();
  if (!row) return DEFAULTS[key];
  try {
    return JSON.parse(row.valueJson) as PlatformSettingsMap[K];
  } catch {
    return DEFAULTS[key];
  }
}

export async function getAllSettings(
  dbInstance = db
): Promise<PlatformSettingsMap> {
  const rows = await dbInstance.select().from(platformSettings);
  const result: PlatformSettingsMap = { ...DEFAULTS };
  for (const row of rows) {
    if (row.key in result) {
      try {
        (result as unknown as Record<string, unknown>)[row.key] = JSON.parse(
          row.valueJson
        );
      } catch {
        // Keep default
      }
    }
  }
  return result;
}
