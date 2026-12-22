CREATE TABLE IF NOT EXISTS `student_study_daily` (
	`student_id` text NOT NULL,
	`date_key` text NOT NULL,
	`category` text NOT NULL,
	`active_seconds` integer DEFAULT 0 NOT NULL,
	`last_active_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`student_id`, `date_key`, `category`),
	FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `student_study_daily_date_idx` ON `student_study_daily` (`date_key`);
