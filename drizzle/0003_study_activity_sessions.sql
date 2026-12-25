CREATE TABLE IF NOT EXISTS `student_activity_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`date_key` text NOT NULL,
	`category` text NOT NULL,
	`module` text,
	`attempt_id` text,
	`test_title` text,
	`section_id` text,
	`section_title` text,
	`started_at` integer NOT NULL,
	`ended_at` integer NOT NULL,
	`total_seconds` integer DEFAULT 0 NOT NULL,
	`active_seconds` integer DEFAULT 0 NOT NULL,
	`idle_seconds` integer DEFAULT 0 NOT NULL,
	`actions_count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `sas_student_date_idx` ON `student_activity_sessions` (`student_id`,`date_key`,`started_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `sas_student_started_idx` ON `student_activity_sessions` (`student_id`,`started_at`);
