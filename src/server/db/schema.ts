import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  real,
  primaryKey,
  uniqueIndex,
  index,
  check,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

// ============================================================================
// 1. ACCOUNTS, PROFILES & SESSIONS
// ============================================================================

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    role: text("role", { enum: ["student", "teacher", "admin"] }).notNull(),
    loginId: text("login_id").notNull(),
    email: text("email"),
    fullName: text("full_name").notNull(),
    passwordHash: text("password_hash"),
    status: text("status", {
      enum: ["pending_activation", "active", "deactivated"],
    })
      .notNull()
      .default("pending_activation"),
    locale: text("locale", { enum: ["en", "uz"] }).notNull().default("en"),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: integer("locked_until"),
    lastLoginAt: integer("last_login_at"),
    isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("users_login_id_uq").on(t.loginId),
    uniqueIndex("users_email_uq").on(t.email),
    index("users_role_status_idx").on(t.role, t.status),
  ]
);

export const activationTokens = sqliteTable(
  "activation_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    purpose: text("purpose", { enum: ["activation", "password_reset"] }).notNull(),
    expiresAt: integer("expires_at").notNull(),
    usedAt: integer("used_at"),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("activation_tokens_user_idx").on(t.userId),
    index("activation_tokens_hash_idx").on(t.tokenHash),
  ]
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(), // sha256(token)
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("sessions_user_idx").on(t.userId),
    index("sessions_expires_idx").on(t.expiresAt),
  ]
);

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: text("id").primaryKey(),
    loginId: text("login_id").notNull(),
    ip: text("ip").notNull(),
    portal: text("portal", { enum: ["student", "teacher", "admin"] }).notNull(),
    success: integer("success", { mode: "boolean" }).notNull(),
    reason: text("reason"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("login_attempts_login_created_idx").on(t.loginId, t.createdAt),
    index("login_attempts_ip_created_idx").on(t.ip, t.createdAt),
  ]
);

export const studentProfiles = sqliteTable("student_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  targetBand: real("target_band").notNull().default(7.0),
  phone: text("phone"),
  notes: text("notes"),
});

export const teacherProfiles = sqliteTable("teacher_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  phone: text("phone"),
  canUploadTests: integer("can_upload_tests", { mode: "boolean" })
    .notNull()
    .default(true),
});

// ============================================================================
// 2. GROUPS & MEMBERSHIPS
// ============================================================================

export const groups = sqliteTable("groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  level: text("level").notNull().default("IELTS"),
  status: text("status", { enum: ["active", "archived"] })
    .notNull()
    .default("active"),
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const groupStudents = sqliteTable(
  "group_students",
  {
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: integer("joined_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.studentId] }),
    index("group_students_student_idx").on(t.studentId),
  ]
);

export const groupTeachers = sqliteTable(
  "group_teachers",
  {
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "assistant", "viewer"] })
      .notNull()
      .default("owner"),
    assignedAt: integer("assigned_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.teacherId] }),
    index("group_teachers_teacher_idx").on(t.teacherId),
  ]
);

// ============================================================================
// 3. FILES & SCORING TABLES
// ============================================================================

export const files = sqliteTable(
  "files",
  {
    id: text("id").primaryKey(),
    storageKey: text("storage_key").notNull(),
    originalName: text("original_name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256"),
    kind: text("kind", {
      enum: [
        "test_audio",
        "test_image",
        "test_pdf",
        "speaking_audio",
        "writing_pdf",
        "result_pdf",
        "checked_pdf",
        "import",
      ],
    }).notNull(),
    ownerUserId: text("owner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    testId: text("test_id"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("files_kind_idx").on(t.kind),
    index("files_owner_idx").on(t.ownerUserId),
    index("files_test_idx").on(t.testId),
  ]
);

export const bandTables = sqliteTable("band_tables", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  module: text("module", {
    enum: ["listening", "reading_academic", "reading_general"],
  }).notNull(),
  totalQuestions: integer("total_questions").notNull().default(40),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  notes: text("notes"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const bandTableRows = sqliteTable(
  "band_table_rows",
  {
    id: text("id").primaryKey(),
    tableId: text("table_id")
      .notNull()
      .references(() => bandTables.id, { onDelete: "cascade" }),
    minRaw: integer("min_raw").notNull(),
    maxRaw: integer("max_raw").notNull(),
    band: real("band").notNull(),
  },
  (t) => [index("band_table_rows_table_idx").on(t.tableId)]
);

// ============================================================================
// 4. TESTS & QUESTIONS
// ============================================================================

export const tests = sqliteTable(
  "tests",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    module: text("module", {
      enum: ["listening", "reading", "writing", "speaking", "full_mock"],
    }).notNull(),
    readingVariant: text("reading_variant", {
      enum: ["academic", "general_training"],
    }),
    description: text("description"),
    durationSeconds: integer("duration_seconds").notNull(),
    status: text("status", { enum: ["draft", "published", "archived"] })
      .notNull()
      .default("draft"),
    source: text("source").notNull().default("custom"),
    sourceRef: text("source_ref"),
    bandTableId: text("band_table_id").references(() => bandTables.id, {
      onDelete: "set null",
    }),
    settingsJson: text("settings_json").notNull().default("{}"),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    version: integer("version").notNull().default(1),
    isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
    publishedAt: integer("published_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    index("tests_module_status_idx").on(t.module, t.status),
    uniqueIndex("tests_source_ref_uq").on(t.sourceRef),
  ]
);

export const fullMockComponents = sqliteTable(
  "full_mock_components",
  {
    id: text("id").primaryKey(),
    fullMockTestId: text("full_mock_test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    componentTestId: text("component_test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "restrict" }),
    orderIndex: integer("order_index").notNull(),
    breakSecondsAfter: integer("break_seconds_after").notNull().default(0),
  },
  (t) => [
    uniqueIndex("full_mock_order_uq").on(t.fullMockTestId, t.orderIndex),
  ]
);

export const testSections = sqliteTable(
  "test_sections",
  {
    id: text("id").primaryKey(),
    testId: text("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull(),
    kind: text("kind", {
      enum: [
        "listening_part",
        "reading_passage",
        "writing_task",
        "speaking_part",
      ],
    }).notNull(),
    title: text("title").notNull(),
    instructions: text("instructions"),
    audioFileId: text("audio_file_id").references(() => files.id, {
      onDelete: "set null",
    }),
    audioDurationMs: integer("audio_duration_ms"),
    recommendedMinutes: integer("recommended_minutes"),
    minWords: integer("min_words"),
    prepSeconds: integer("prep_seconds"),
    speakSeconds: integer("speak_seconds"),
    contentJson: text("content_json").notNull().default("{}"),
  },
  (t) => [uniqueIndex("test_sections_order_uq").on(t.testId, t.orderIndex)]
);

export const readingPassages = sqliteTable("reading_passages", {
  id: text("id").primaryKey(),
  sectionId: text("section_id")
    .notNull()
    .references(() => testSections.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  intro: text("intro"),
  paragraphsJson: text("paragraphs_json").notNull().default("[]"),
  imageFileId: text("image_file_id").references(() => files.id, {
    onDelete: "set null",
  }),
});

export const questionGroups = sqliteTable(
  "question_groups",
  {
    id: text("id").primaryKey(),
    sectionId: text("section_id")
      .notNull()
      .references(() => testSections.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull(),
    type: text("type", {
      enum: [
        "mcq_single",
        "mcq_multi",
        "tfng",
        "ynng",
        "matching",
        "matching_headings",
        "completion",
        "summary_word_bank",
        "map_labelling",
        "diagram_labelling",
        "short_answer",
      ],
    }).notNull(),
    instructions: text("instructions").notNull(),
    layout: text("layout").default("default"),
    contentJson: text("content_json").notNull().default("{}"),
    imageFileId: text("image_file_id").references(() => files.id, {
      onDelete: "set null",
    }),
  },
  (t) => [index("question_groups_section_idx").on(t.sectionId, t.orderIndex)]
);

export const questions = sqliteTable(
  "questions",
  {
    id: text("id").primaryKey(),
    testId: text("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    sectionId: text("section_id")
      .notNull()
      .references(() => testSections.id, { onDelete: "cascade" }),
    groupId: text("group_id")
      .notNull()
      .references(() => questionGroups.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    type: text("type").notNull(),
    prompt: text("prompt").notNull(),
    metadataJson: text("metadata_json").notNull().default("{}"),
  },
  (t) => [
    uniqueIndex("questions_test_number_uq").on(t.testId, t.number),
    index("questions_group_idx").on(t.groupId),
  ]
);

export const questionOptions = sqliteTable(
  "question_options",
  {
    id: text("id").primaryKey(),
    questionId: text("question_id").references(() => questions.id, {
      onDelete: "cascade",
    }),
    groupId: text("group_id").references(() => questionGroups.id, {
      onDelete: "cascade",
    }),
    label: text("label").notNull(),
    text: text("text").notNull(),
    orderIndex: integer("order_index").notNull(),
  },
  (t) => [
    index("question_options_q_idx").on(t.questionId),
    index("question_options_g_idx").on(t.groupId),
  ]
);

export const answerKeys = sqliteTable(
  "answer_keys",
  {
    id: text("id").primaryKey(),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    originalKey: text("original_key").notNull(),
    acceptedJson: text("accepted_json").notNull().default("[]"),
    matchMode: text("match_mode", {
      enum: ["text", "option", "multi_any_order"],
    })
      .notNull()
      .default("text"),
  },
  (t) => [uniqueIndex("answer_keys_question_uq").on(t.questionId)]
);

// ============================================================================
// 5. ASSIGNMENTS & EXAM ATTEMPTS
// ============================================================================

export const testAssignments = sqliteTable(
  "test_assignments",
  {
    id: text("id").primaryKey(),
    testId: text("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    groupId: text("group_id").references(() => groups.id, {
      onDelete: "cascade",
    }),
    studentId: text("student_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    opensAt: integer("opens_at").notNull(),
    closesAt: integer("closes_at").notNull(),
    maxAttempts: integer("max_attempts").notNull().default(1),
    settingsJson: text("settings_json").notNull().default("{}"),
    assignedBy: text("assigned_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    check(
      "assignment_target_check",
      sql`((${t.groupId} IS NOT NULL AND ${t.studentId} IS NULL) OR (${t.groupId} IS NULL AND ${t.studentId} IS NOT NULL))`
    ),
    index("test_assignments_group_idx").on(t.groupId),
    index("test_assignments_student_idx").on(t.studentId),
    index("test_assignments_test_idx").on(t.testId),
  ]
);

export const examAttempts = sqliteTable(
  "exam_attempts",
  {
    id: text("id").primaryKey(),
    assignmentId: text("assignment_id")
      .notNull()
      .references(() => testAssignments.id, { onDelete: "cascade" }),
    testId: text("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "restrict" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentAttemptId: text("parent_attempt_id").references(
      (): AnySQLiteColumn => examAttempts.id,
      { onDelete: "cascade" }
    ),
    attemptNo: integer("attempt_no").notNull().default(1),
    currentComponentIndex: integer("current_component_index").default(0),
    nextComponentDeadline: integer("next_component_deadline"),
    status: text("status", {
      enum: [
        "in_progress",
        "submitted",
        "auto_submitted",
        "awaiting_review",
        "partially_graded",
        "completed",
      ],
    })
      .notNull()
      .default("in_progress"),
    submitReason: text("submit_reason"),
    startedAt: integer("started_at").notNull(),
    expiresAt: integer("expires_at"),
    submittedAt: integer("submitted_at"),
    audioStartedAt: integer("audio_started_at"),
    clientSessionId: text("client_session_id"),
    rawScore: integer("raw_score"),
    bandScore: real("band_score"),
    bandTableIdUsed: text("band_table_id_used").references(
      () => bandTables.id,
      { onDelete: "set null" }
    ),
    overallBand: real("overall_band"),
    isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("exam_attempts_unique_no").on(
      t.assignmentId,
      t.testId,
      t.studentId,
      t.attemptNo
    ),
    index("exam_attempts_student_idx").on(t.studentId, t.status),
    index("exam_attempts_parent_idx").on(t.parentAttemptId),
  ]
);

export const studentAnswers = sqliteTable(
  "student_answers",
  {
    id: text("id").primaryKey(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    answerJson: text("answer_json").notNull().default("null"),
    flagged: integer("flagged", { mode: "boolean" }).notNull().default(false),
    clientSeq: integer("client_seq").notNull().default(0),
    isCorrect: integer("is_correct", { mode: "boolean" }),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [uniqueIndex("student_answers_attempt_q_uq").on(t.attemptId, t.questionId)]
);

export const attemptAnnotations = sqliteTable(
  "attempt_annotations",
  {
    id: text("id").primaryKey(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    sectionId: text("section_id")
      .notNull()
      .references(() => testSections.id, { onDelete: "cascade" }),
    highlightsJson: text("highlights_json").notNull().default("[]"),
    notesJson: text("notes_json").notNull().default("[]"),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("attempt_annotations_uq").on(t.attemptId, t.sectionId),
  ]
);

export const attemptEvents = sqliteTable(
  "attempt_events",
  {
    id: text("id").primaryKey(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    type: text("type", {
      enum: [
        "visibility_hidden",
        "resume",
        "reconnect",
        "seek_blocked",
        "pause_blocked",
        "device_change",
        "recording_interrupted",
        "paste",
      ],
    }).notNull(),
    metaJson: text("meta_json").notNull().default("{}"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("attempt_events_attempt_idx").on(t.attemptId, t.createdAt)]
);

// ============================================================================
// 6. WRITING & SPEAKING SUBMISSIONS
// ============================================================================

export const writingSubmissions = sqliteTable(
  "writing_submissions",
  {
    id: text("id").primaryKey(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    sectionId: text("section_id")
      .notNull()
      .references(() => testSections.id, { onDelete: "cascade" }),
    taskNumber: integer("task_number").notNull(),
    responseText: text("response_text").notNull().default(""),
    wordCount: integer("word_count").notNull().default(0),
    submittedAt: integer("submitted_at"),
    pdfFileId: text("pdf_file_id").references(() => files.id, {
      onDelete: "set null",
    }),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [uniqueIndex("writing_submissions_uq").on(t.attemptId, t.taskNumber)]
);

export const speakingSubmissions = sqliteTable(
  "speaking_submissions",
  {
    id: text("id").primaryKey(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["recording", "submitted"] })
      .notNull()
      .default("recording"),
    submittedAt: integer("submitted_at"),
  },
  (t) => [uniqueIndex("speaking_submissions_attempt_uq").on(t.attemptId)]
);

export const audioRecordings = sqliteTable(
  "audio_recordings",
  {
    id: text("id").primaryKey(),
    submissionId: text("submission_id")
      .notNull()
      .references(() => speakingSubmissions.id, { onDelete: "cascade" }),
    sectionId: text("section_id")
      .notNull()
      .references(() => testSections.id, { onDelete: "cascade" }),
    questionIndex: integer("question_index").notNull(),
    fileId: text("file_id")
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    durationMs: integer("duration_ms"),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    uploadStatus: text("upload_status", { enum: ["uploaded", "failed"] })
      .notNull()
      .default("uploaded"),
    sha256: text("sha256"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("audio_recordings_slot_uq").on(
      t.submissionId,
      t.sectionId,
      t.questionIndex
    ),
  ]
);

// ============================================================================
// 7. ASSESSMENT & FEEDBACK
// ============================================================================

export const assessmentCriteria = sqliteTable("assessment_criteria", {
  id: text("id").primaryKey(),
  module: text("module", {
    enum: ["writing_task_1", "writing_task_2", "speaking"],
  }).notNull(),
  code: text("code").notNull(),
  nameEn: text("name_en").notNull(),
  nameUz: text("name_uz").notNull(),
  orderIndex: integer("order_index").notNull(),
});

export const assessmentResults = sqliteTable(
  "assessment_results",
  {
    id: text("id").primaryKey(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    module: text("module", { enum: ["writing", "speaking"] }).notNull(),
    assessorId: text("assessor_id").references(() => users.id, {
      onDelete: "set null",
    }),
    status: text("status", { enum: ["draft", "published"] })
      .notNull()
      .default("draft"),
    task1Band: real("task1_band"),
    task2Band: real("task2_band"),
    band: real("band"),
    overrideReason: text("override_reason"),
    comments: text("comments"),
    strengths: text("strengths"),
    improvements: text("improvements"),
    checkedPdfFileId: text("checked_pdf_file_id").references(() => files.id, {
      onDelete: "set null",
    }),
    publishedAt: integer("published_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [uniqueIndex("assessment_results_uq").on(t.attemptId, t.module)]
);

export const assessmentScores = sqliteTable(
  "assessment_scores",
  {
    id: text("id").primaryKey(),
    assessmentId: text("assessment_id")
      .notNull()
      .references(() => assessmentResults.id, { onDelete: "cascade" }),
    criterionId: text("criterion_id")
      .notNull()
      .references(() => assessmentCriteria.id, { onDelete: "cascade" }),
    score: integer("score").notNull(), // 0-9
  },
  (t) => [
    uniqueIndex("assessment_scores_uq").on(t.assessmentId, t.criterionId),
  ]
);

export const teacherFeedback = sqliteTable(
  "teacher_feedback",
  {
    id: text("id").primaryKey(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    module: text("module").notNull(),
    body: text("body").notNull(),
    published: integer("published", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("teacher_feedback_student_idx").on(t.studentId, t.published)]
);

// ============================================================================
// 8. NOTIFICATIONS, LOGS & PLATFORM SETTINGS
// ============================================================================

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    titleKey: text("title_key").notNull(),
    paramsJson: text("params_json").notNull().default("{}"),
    link: text("link"),
    dedupeKey: text("dedupe_key"),
    readAt: integer("read_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("notifications_dedupe_uq").on(t.dedupeKey),
    index("notifications_user_read_idx").on(t.userId, t.readAt, t.createdAt),
  ]
);

export const activityLogs = sqliteTable(
  "activity_logs",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorRole: text("actor_role"),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("activity_logs_created_idx").on(t.createdAt),
    index("activity_logs_action_idx").on(t.action),
  ]
);

export const platformSettings = sqliteTable("platform_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  updatedBy: text("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: integer("updated_at").notNull(),
});

// ============================================================================
// 9. STUDENT SELF-REGISTRATION REQUESTS (ADMIN APPROVAL FLOW)
// ============================================================================

export const registrationRequests = sqliteTable(
  "registration_requests",
  {
    id: text("id").primaryKey(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    phoneNormalized: text("phone_normalized").notNull(),
    passwordHash: text("password_hash").notNull(),
    teacherId: text("teacher_id").references(() => users.id, {
      onDelete: "set null",
    }),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["pending", "approved", "rejected"] })
      .notNull()
      .default("pending"),
    reviewedBy: text("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: integer("reviewed_at"),
    rejectionReason: text("rejection_reason"),
    createdUserId: text("created_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    statusTokenHash: text("status_token_hash").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    index("reg_requests_status_idx").on(t.status, t.createdAt),
    index("reg_requests_phone_idx").on(t.phoneNormalized),
  ]
);

// ============================================================================
// 10. STUDENT STUDY TIME TRACKING (DAILY AGGREGATED BUCKETS)
// ============================================================================

export const studentStudyDaily = sqliteTable(
  "student_study_daily",
  {
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dateKey: text("date_key").notNull(), // YYYY-MM-DD (Asia/Tashkent)
    category: text("category", {
      enum: ["mock", "practice", "review", "general"],
    }).notNull(),
    activeSeconds: integer("active_seconds").notNull().default(0),
    lastActiveAt: integer("last_active_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.studentId, t.dateKey, t.category] }),
    index("student_study_daily_date_idx").on(t.dateKey),
  ]
);

export const studentActivitySessions = sqliteTable(
  "student_activity_sessions",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dateKey: text("date_key").notNull(), // YYYY-MM-DD (Asia/Tashkent)
    category: text("category", {
      enum: ["mock", "practice", "review", "general"],
    }).notNull(),
    module: text("module", {
      enum: ["listening", "reading", "writing", "speaking"],
    }),
    attemptId: text("attempt_id"),
    testTitle: text("test_title"),
    sectionId: text("section_id"),
    sectionTitle: text("section_title"),
    startedAt: integer("started_at").notNull(),
    endedAt: integer("ended_at").notNull(),
    totalSeconds: integer("total_seconds").notNull().default(0),
    activeSeconds: integer("active_seconds").notNull().default(0),
    idleSeconds: integer("idle_seconds").notNull().default(0),
    actionsCount: integer("actions_count").notNull().default(0),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    index("sas_student_date_idx").on(t.studentId, t.dateKey, t.startedAt),
    index("sas_student_started_idx").on(t.studentId, t.startedAt),
  ]
);
