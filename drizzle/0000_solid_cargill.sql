CREATE TABLE `activation_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`purpose` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `activation_tokens_user_idx` ON `activation_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `activation_tokens_hash_idx` ON `activation_tokens` (`token_hash`);--> statement-breakpoint
CREATE TABLE `activity_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_user_id` text,
	`actor_role` text,
	`action` text NOT NULL,
	`target_type` text,
	`target_id` text,
	`ip` text,
	`user_agent` text,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `activity_logs_created_idx` ON `activity_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `activity_logs_action_idx` ON `activity_logs` (`action`);--> statement-breakpoint
CREATE TABLE `answer_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`question_id` text NOT NULL,
	`original_key` text NOT NULL,
	`accepted_json` text DEFAULT '[]' NOT NULL,
	`match_mode` text DEFAULT 'text' NOT NULL,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `answer_keys_question_uq` ON `answer_keys` (`question_id`);--> statement-breakpoint
CREATE TABLE `assessment_criteria` (
	`id` text PRIMARY KEY NOT NULL,
	`module` text NOT NULL,
	`code` text NOT NULL,
	`name_en` text NOT NULL,
	`name_uz` text NOT NULL,
	`order_index` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `assessment_results` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`module` text NOT NULL,
	`assessor_id` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`task1_band` real,
	`task2_band` real,
	`band` real,
	`override_reason` text,
	`comments` text,
	`strengths` text,
	`improvements` text,
	`checked_pdf_file_id` text,
	`published_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assessor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`checked_pdf_file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assessment_results_uq` ON `assessment_results` (`attempt_id`,`module`);--> statement-breakpoint
CREATE TABLE `assessment_scores` (
	`id` text PRIMARY KEY NOT NULL,
	`assessment_id` text NOT NULL,
	`criterion_id` text NOT NULL,
	`score` integer NOT NULL,
	FOREIGN KEY (`assessment_id`) REFERENCES `assessment_results`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`criterion_id`) REFERENCES `assessment_criteria`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assessment_scores_uq` ON `assessment_scores` (`assessment_id`,`criterion_id`);--> statement-breakpoint
CREATE TABLE `attempt_annotations` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`section_id` text NOT NULL,
	`highlights_json` text DEFAULT '[]' NOT NULL,
	`notes_json` text DEFAULT '[]' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `test_sections`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `attempt_annotations_uq` ON `attempt_annotations` (`attempt_id`,`section_id`);--> statement-breakpoint
CREATE TABLE `attempt_events` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`type` text NOT NULL,
	`meta_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `attempt_events_attempt_idx` ON `attempt_events` (`attempt_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `audio_recordings` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`section_id` text NOT NULL,
	`question_index` integer NOT NULL,
	`file_id` text NOT NULL,
	`duration_ms` integer,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`upload_status` text DEFAULT 'uploaded' NOT NULL,
	`sha256` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `speaking_submissions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `test_sections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `audio_recordings_slot_uq` ON `audio_recordings` (`submission_id`,`section_id`,`question_index`);--> statement-breakpoint
CREATE TABLE `band_table_rows` (
	`id` text PRIMARY KEY NOT NULL,
	`table_id` text NOT NULL,
	`min_raw` integer NOT NULL,
	`max_raw` integer NOT NULL,
	`band` real NOT NULL,
	FOREIGN KEY (`table_id`) REFERENCES `band_tables`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `band_table_rows_table_idx` ON `band_table_rows` (`table_id`);--> statement-breakpoint
CREATE TABLE `band_tables` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`module` text NOT NULL,
	`total_questions` integer DEFAULT 40 NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `exam_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`assignment_id` text NOT NULL,
	`test_id` text NOT NULL,
	`student_id` text NOT NULL,
	`parent_attempt_id` text,
	`attempt_no` integer DEFAULT 1 NOT NULL,
	`current_component_index` integer DEFAULT 0,
	`next_component_deadline` integer,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`submit_reason` text,
	`started_at` integer NOT NULL,
	`expires_at` integer,
	`submitted_at` integer,
	`audio_started_at` integer,
	`client_session_id` text,
	`raw_score` integer,
	`band_score` real,
	`band_table_id_used` text,
	`overall_band` real,
	`is_demo` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`assignment_id`) REFERENCES `test_assignments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`test_id`) REFERENCES `tests`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_attempt_id`) REFERENCES `exam_attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`band_table_id_used`) REFERENCES `band_tables`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_attempts_unique_no` ON `exam_attempts` (`assignment_id`,`test_id`,`student_id`,`attempt_no`);--> statement-breakpoint
CREATE INDEX `exam_attempts_student_idx` ON `exam_attempts` (`student_id`,`status`);--> statement-breakpoint
CREATE INDEX `exam_attempts_parent_idx` ON `exam_attempts` (`parent_attempt_id`);--> statement-breakpoint
CREATE TABLE `files` (
	`id` text PRIMARY KEY NOT NULL,
	`storage_key` text NOT NULL,
	`original_name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`sha256` text,
	`kind` text NOT NULL,
	`owner_user_id` text,
	`test_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `files_kind_idx` ON `files` (`kind`);--> statement-breakpoint
CREATE INDEX `files_owner_idx` ON `files` (`owner_user_id`);--> statement-breakpoint
CREATE INDEX `files_test_idx` ON `files` (`test_id`);--> statement-breakpoint
CREATE TABLE `full_mock_components` (
	`id` text PRIMARY KEY NOT NULL,
	`full_mock_test_id` text NOT NULL,
	`component_test_id` text NOT NULL,
	`order_index` integer NOT NULL,
	`break_seconds_after` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`full_mock_test_id`) REFERENCES `tests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`component_test_id`) REFERENCES `tests`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `full_mock_order_uq` ON `full_mock_components` (`full_mock_test_id`,`order_index`);--> statement-breakpoint
CREATE TABLE `group_students` (
	`group_id` text NOT NULL,
	`student_id` text NOT NULL,
	`joined_at` integer NOT NULL,
	PRIMARY KEY(`group_id`, `student_id`),
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `group_students_student_idx` ON `group_students` (`student_id`);--> statement-breakpoint
CREATE TABLE `group_teachers` (
	`group_id` text NOT NULL,
	`teacher_id` text NOT NULL,
	`role` text DEFAULT 'owner' NOT NULL,
	`assigned_at` integer NOT NULL,
	PRIMARY KEY(`group_id`, `teacher_id`),
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`teacher_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `group_teachers_teacher_idx` ON `group_teachers` (`teacher_id`);--> statement-breakpoint
CREATE TABLE `groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`level` text DEFAULT 'IELTS' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`is_demo` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`login_id` text NOT NULL,
	`ip` text NOT NULL,
	`portal` text NOT NULL,
	`success` integer NOT NULL,
	`reason` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `login_attempts_login_created_idx` ON `login_attempts` (`login_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `login_attempts_ip_created_idx` ON `login_attempts` (`ip`,`created_at`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`title_key` text NOT NULL,
	`params_json` text DEFAULT '{}' NOT NULL,
	`link` text,
	`dedupe_key` text,
	`read_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notifications_dedupe_uq` ON `notifications` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `notifications_user_read_idx` ON `notifications` (`user_id`,`read_at`,`created_at`);--> statement-breakpoint
CREATE TABLE `platform_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value_json` text NOT NULL,
	`updated_by` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `question_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`section_id` text NOT NULL,
	`order_index` integer NOT NULL,
	`type` text NOT NULL,
	`instructions` text NOT NULL,
	`layout` text DEFAULT 'default',
	`content_json` text DEFAULT '{}' NOT NULL,
	`image_file_id` text,
	FOREIGN KEY (`section_id`) REFERENCES `test_sections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`image_file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `question_groups_section_idx` ON `question_groups` (`section_id`,`order_index`);--> statement-breakpoint
CREATE TABLE `question_options` (
	`id` text PRIMARY KEY NOT NULL,
	`question_id` text,
	`group_id` text,
	`label` text NOT NULL,
	`text` text NOT NULL,
	`order_index` integer NOT NULL,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `question_groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `question_options_q_idx` ON `question_options` (`question_id`);--> statement-breakpoint
CREATE INDEX `question_options_g_idx` ON `question_options` (`group_id`);--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`test_id` text NOT NULL,
	`section_id` text NOT NULL,
	`group_id` text NOT NULL,
	`number` integer NOT NULL,
	`type` text NOT NULL,
	`prompt` text NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`test_id`) REFERENCES `tests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `test_sections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `question_groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `questions_test_number_uq` ON `questions` (`test_id`,`number`);--> statement-breakpoint
CREATE INDEX `questions_group_idx` ON `questions` (`group_id`);--> statement-breakpoint
CREATE TABLE `reading_passages` (
	`id` text PRIMARY KEY NOT NULL,
	`section_id` text NOT NULL,
	`title` text NOT NULL,
	`subtitle` text,
	`intro` text,
	`paragraphs_json` text DEFAULT '[]' NOT NULL,
	`image_file_id` text,
	FOREIGN KEY (`section_id`) REFERENCES `test_sections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`image_file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`ip` text,
	`user_agent` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expires_idx` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `speaking_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`status` text DEFAULT 'recording' NOT NULL,
	`submitted_at` integer,
	FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `speaking_submissions_attempt_uq` ON `speaking_submissions` (`attempt_id`);--> statement-breakpoint
CREATE TABLE `student_answers` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`question_id` text NOT NULL,
	`answer_json` text DEFAULT 'null' NOT NULL,
	`flagged` integer DEFAULT false NOT NULL,
	`client_seq` integer DEFAULT 0 NOT NULL,
	`is_correct` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `student_answers_attempt_q_uq` ON `student_answers` (`attempt_id`,`question_id`);--> statement-breakpoint
CREATE TABLE `student_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`target_band` real DEFAULT 7 NOT NULL,
	`phone` text,
	`notes` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `teacher_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`student_id` text NOT NULL,
	`teacher_id` text NOT NULL,
	`module` text NOT NULL,
	`body` text NOT NULL,
	`published` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`teacher_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `teacher_feedback_student_idx` ON `teacher_feedback` (`student_id`,`published`);--> statement-breakpoint
CREATE TABLE `teacher_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`phone` text,
	`can_upload_tests` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `test_assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`test_id` text NOT NULL,
	`group_id` text,
	`student_id` text,
	`opens_at` integer NOT NULL,
	`closes_at` integer NOT NULL,
	`max_attempts` integer DEFAULT 1 NOT NULL,
	`settings_json` text DEFAULT '{}' NOT NULL,
	`assigned_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`test_id`) REFERENCES `tests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assigned_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "assignment_target_check" CHECK((("test_assignments"."group_id" IS NOT NULL AND "test_assignments"."student_id" IS NULL) OR ("test_assignments"."group_id" IS NULL AND "test_assignments"."student_id" IS NOT NULL)))
);
--> statement-breakpoint
CREATE INDEX `test_assignments_group_idx` ON `test_assignments` (`group_id`);--> statement-breakpoint
CREATE INDEX `test_assignments_student_idx` ON `test_assignments` (`student_id`);--> statement-breakpoint
CREATE INDEX `test_assignments_test_idx` ON `test_assignments` (`test_id`);--> statement-breakpoint
CREATE TABLE `test_sections` (
	`id` text PRIMARY KEY NOT NULL,
	`test_id` text NOT NULL,
	`order_index` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`instructions` text,
	`audio_file_id` text,
	`audio_duration_ms` integer,
	`recommended_minutes` integer,
	`min_words` integer,
	`prep_seconds` integer,
	`speak_seconds` integer,
	`content_json` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`test_id`) REFERENCES `tests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`audio_file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `test_sections_order_uq` ON `test_sections` (`test_id`,`order_index`);--> statement-breakpoint
CREATE TABLE `tests` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`module` text NOT NULL,
	`reading_variant` text,
	`description` text,
	`duration_seconds` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`source` text DEFAULT 'custom' NOT NULL,
	`source_ref` text,
	`band_table_id` text,
	`settings_json` text DEFAULT '{}' NOT NULL,
	`created_by` text,
	`version` integer DEFAULT 1 NOT NULL,
	`is_demo` integer DEFAULT false NOT NULL,
	`published_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`band_table_id`) REFERENCES `band_tables`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `tests_module_status_idx` ON `tests` (`module`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `tests_source_ref_uq` ON `tests` (`source_ref`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`login_id` text NOT NULL,
	`email` text,
	`full_name` text NOT NULL,
	`password_hash` text,
	`status` text DEFAULT 'pending_activation' NOT NULL,
	`locale` text DEFAULT 'en' NOT NULL,
	`failed_login_count` integer DEFAULT 0 NOT NULL,
	`locked_until` integer,
	`last_login_at` integer,
	`is_demo` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_login_id_uq` ON `users` (`login_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_uq` ON `users` (`email`);--> statement-breakpoint
CREATE INDEX `users_role_status_idx` ON `users` (`role`,`status`);--> statement-breakpoint
CREATE TABLE `writing_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`section_id` text NOT NULL,
	`task_number` integer NOT NULL,
	`response_text` text DEFAULT '' NOT NULL,
	`word_count` integer DEFAULT 0 NOT NULL,
	`submitted_at` integer,
	`pdf_file_id` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `test_sections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`pdf_file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `writing_submissions_uq` ON `writing_submissions` (`attempt_id`,`task_number`);