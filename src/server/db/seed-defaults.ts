import {
  assessmentCriteria,
  bandTableRows,
  bandTables,
  platformSettings,
} from "./schema";
import type { DB } from "./index";

const CRITERIA_SEED = [
  {
    id: "crit_wt1_ta",
    module: "writing_task_1" as const,
    code: "task_achievement",
    nameEn: "Task Achievement",
    nameUz: "Topshiriqni bajarish",
    orderIndex: 1,
  },
  {
    id: "crit_wt1_cc",
    module: "writing_task_1" as const,
    code: "coherence_cohesion",
    nameEn: "Coherence and Cohesion",
    nameUz: "Izchillik va bogʻliqlik",
    orderIndex: 2,
  },
  {
    id: "crit_wt1_lr",
    module: "writing_task_1" as const,
    code: "lexical_resource",
    nameEn: "Lexical Resource",
    nameUz: "Leksik boylik",
    orderIndex: 3,
  },
  {
    id: "crit_wt1_gra",
    module: "writing_task_1" as const,
    code: "grammatical_range",
    nameEn: "Grammatical Range and Accuracy",
    nameUz: "Grammatik xilma-xillik va aniqlik",
    orderIndex: 4,
  },
  {
    id: "crit_wt2_tr",
    module: "writing_task_2" as const,
    code: "task_response",
    nameEn: "Task Response",
    nameUz: "Topshiriqqa javob",
    orderIndex: 1,
  },
  {
    id: "crit_wt2_cc",
    module: "writing_task_2" as const,
    code: "coherence_cohesion",
    nameEn: "Coherence and Cohesion",
    nameUz: "Izchillik va bogʻliqlik",
    orderIndex: 2,
  },
  {
    id: "crit_wt2_lr",
    module: "writing_task_2" as const,
    code: "lexical_resource",
    nameEn: "Lexical Resource",
    nameUz: "Leksik boylik",
    orderIndex: 3,
  },
  {
    id: "crit_wt2_gra",
    module: "writing_task_2" as const,
    code: "grammatical_range",
    nameEn: "Grammatical Range and Accuracy",
    nameUz: "Grammatik xilma-xillik va aniqlik",
    orderIndex: 4,
  },
  {
    id: "crit_sp_fc",
    module: "speaking" as const,
    code: "fluency_coherence",
    nameEn: "Fluency and Coherence",
    nameUz: "Ravonlik va izchillik",
    orderIndex: 1,
  },
  {
    id: "crit_sp_lr",
    module: "speaking" as const,
    code: "lexical_resource",
    nameEn: "Lexical Resource",
    nameUz: "Leksik boylik",
    orderIndex: 2,
  },
  {
    id: "crit_sp_gra",
    module: "speaking" as const,
    code: "grammatical_range",
    nameEn: "Grammatical Range and Accuracy",
    nameUz: "Grammatik xilma-xillik va aniqlik",
    orderIndex: 3,
  },
  {
    id: "crit_sp_p",
    module: "speaking" as const,
    code: "pronunciation",
    nameEn: "Pronunciation",
    nameUz: "Talaffuz",
    orderIndex: 4,
  },
];

type BandRowSpec = [number, number, number];

const LISTENING_ROWS: BandRowSpec[] = [
  [39, 40, 9.0],
  [37, 38, 8.5],
  [35, 36, 8.0],
  [32, 34, 7.5],
  [30, 31, 7.0],
  [26, 29, 6.5],
  [23, 25, 6.0],
  [18, 22, 5.5],
  [16, 17, 5.0],
  [13, 15, 4.5],
  [10, 12, 4.0],
  [8, 9, 3.5],
  [6, 7, 3.0],
  [4, 5, 2.5],
  [2, 3, 2.0],
  [1, 1, 1.0],
  [0, 0, 0.0],
];

const READING_ACADEMIC_ROWS: BandRowSpec[] = [
  [39, 40, 9.0],
  [37, 38, 8.5],
  [35, 36, 8.0],
  [33, 34, 7.5],
  [30, 32, 7.0],
  [27, 29, 6.5],
  [23, 26, 6.0],
  [19, 22, 5.5],
  [15, 18, 5.0],
  [13, 14, 4.5],
  [10, 12, 4.0],
  [8, 9, 3.5],
  [6, 7, 3.0],
  [4, 5, 2.5],
  [2, 3, 2.0],
  [1, 1, 1.0],
  [0, 0, 0.0],
];

const READING_GENERAL_ROWS: BandRowSpec[] = [
  [40, 40, 9.0],
  [39, 39, 8.5],
  [37, 38, 8.0],
  [36, 36, 7.5],
  [34, 35, 7.0],
  [32, 33, 6.5],
  [30, 31, 6.0],
  [27, 29, 5.5],
  [23, 26, 5.0],
  [19, 22, 4.5],
  [15, 18, 4.0],
  [12, 14, 3.5],
  [9, 11, 3.0],
  [6, 8, 2.5],
  [3, 5, 2.0],
  [1, 2, 1.0],
  [0, 0, 0.0],
];

const DEFAULT_SETTINGS: Array<[string, unknown]> = [
  ["lockout_threshold", 5],
  ["lockout_minutes", 15],
  ["ip_rate_limit", { maxAttempts: 20, windowMinutes: 15 }],
  ["session_hours_student_teacher", 168],
  ["session_hours_admin", 8],
  ["assessment_rounding", "nearest_half_up"],
  ["writing_task2_weight", 2],
  ["listening_review_seconds", 120],
  ["default_durations", { reading: 3600, writing: 3600, speaking: 900 }],
  ["timezone", "Asia/Tashkent"],
  ["enabled_locales", ["en", "uz"]],
  ["default_locale", "en"],
  ["access_gate_enabled", false],
  ["access_gate_code_hash", null],
];

export async function seedDefaults(dbInstance: DB) {
  const now = Date.now();

  for (const c of CRITERIA_SEED) {
    await dbInstance
      .insert(assessmentCriteria)
      .values(c)
      .onConflictDoUpdate({
        target: assessmentCriteria.id,
        set: {
          nameEn: c.nameEn,
          nameUz: c.nameUz,
          orderIndex: c.orderIndex,
        },
      });
  }

  const tablesSpec = [
    {
      id: "bt_listening_default",
      name: "Default Listening Band Table (40Q)",
      module: "listening" as const,
      rows: LISTENING_ROWS,
    },
    {
      id: "bt_reading_academic_default",
      name: "Default Academic Reading Band Table (40Q)",
      module: "reading_academic" as const,
      rows: READING_ACADEMIC_ROWS,
    },
    {
      id: "bt_reading_general_default",
      name: "Default General Training Reading Band Table (40Q)",
      module: "reading_general" as const,
      rows: READING_GENERAL_ROWS,
    },
  ];

  for (const tbl of tablesSpec) {
    await dbInstance
      .insert(bandTables)
      .values({
        id: tbl.id,
        name: tbl.name,
        module: tbl.module,
        totalQuestions: 40,
        isDefault: true,
        notes: "Rows below band 4.0 (0-9 raw) are editable estimates.",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();

    for (let i = 0; i < tbl.rows.length; i++) {
      const [minRaw, maxRaw, band] = tbl.rows[i];
      await dbInstance
        .insert(bandTableRows)
        .values({
          id: `${tbl.id}_r${i}`,
          tableId: tbl.id,
          minRaw,
          maxRaw,
          band,
        })
        .onConflictDoNothing();
    }
  }

  for (const [key, value] of DEFAULT_SETTINGS) {
    await dbInstance
      .insert(platformSettings)
      .values({
        key,
        valueJson: JSON.stringify(value),
        updatedBy: null,
        updatedAt: now,
      })
      .onConflictDoNothing();
  }
}
