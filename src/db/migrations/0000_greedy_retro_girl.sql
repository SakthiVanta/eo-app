CREATE TABLE `ai_generation_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`model` text NOT NULL,
	`response_json` text,
	`flagged` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ai_generation_logs_user_idx` ON `ai_generation_logs` (`user_id`);--> statement-breakpoint
CREATE INDEX `ai_generation_logs_flagged_idx` ON `ai_generation_logs` (`flagged`);--> statement-breakpoint
CREATE TABLE `books` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`author` text,
	`type` text DEFAULT 'book' NOT NULL,
	`status` text DEFAULT 'to_read' NOT NULL,
	`total_pages` integer,
	`current_page` integer DEFAULT 0 NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	`rating` integer,
	`url` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `books_user_status_idx` ON `books` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `career_items` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`category` text NOT NULL,
	`title` text NOT NULL,
	`status` text DEFAULT 'not_started' NOT NULL,
	`due_date` text,
	`completed_at` integer,
	`url` text,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `career_items_user_status_idx` ON `career_items` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `career_items_user_due_idx` ON `career_items` (`user_id`,`due_date`);--> statement-breakpoint
CREATE TABLE `curriculum_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`day_number` integer NOT NULL,
	`sort_order` integer NOT NULL,
	`month_number` integer NOT NULL,
	`week_number` integer NOT NULL,
	`category` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`estimated_minutes` integer,
	`resource_url` text,
	`task_type` text DEFAULT 'action' NOT NULL,
	`generated_by_ai` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `curriculum_tasks_user_day_sort_idx` ON `curriculum_tasks` (`user_id`,`day_number`,`sort_order`);--> statement-breakpoint
CREATE INDEX `curriculum_tasks_user_month_week_day_idx` ON `curriculum_tasks` (`user_id`,`month_number`,`week_number`,`day_number`);--> statement-breakpoint
CREATE TABLE `daily_ai_analysis` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`day_number` integer NOT NULL,
	`summary` text NOT NULL,
	`sentiment` text,
	`suggested_adjustments` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_ai_analysis_user_day_idx` ON `daily_ai_analysis` (`user_id`,`day_number`);--> statement-breakpoint
CREATE INDEX `daily_ai_analysis_user_day_desc_idx` ON `daily_ai_analysis` (`user_id`,`day_number`);--> statement-breakpoint
CREATE TABLE `daily_task_completions` (
	`id` text PRIMARY KEY NOT NULL,
	`curriculum_task_id` text NOT NULL,
	`user_id` text NOT NULL,
	`day_number` integer NOT NULL,
	`completed_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	`note` text,
	FOREIGN KEY (`curriculum_task_id`) REFERENCES `curriculum_tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_task_completions_task_idx` ON `daily_task_completions` (`curriculum_task_id`);--> statement-breakpoint
CREATE INDEX `daily_task_completions_user_day_completed_idx` ON `daily_task_completions` (`user_id`,`day_number`,`completed_at`);--> statement-breakpoint
CREATE TABLE `deep_work_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`session_date` text NOT NULL,
	`start_time` integer NOT NULL,
	`end_time` integer,
	`planned_minutes` integer DEFAULT 25 NOT NULL,
	`actual_minutes` integer,
	`task_label` text,
	`curriculum_task_id` text,
	`interruptions` integer DEFAULT 0 NOT NULL,
	`focus_score` integer,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`curriculum_task_id`) REFERENCES `curriculum_tasks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `deep_work_sessions_user_date_idx` ON `deep_work_sessions` (`user_id`,`session_date`);--> statement-breakpoint
CREATE TABLE `health_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`log_date` text NOT NULL,
	`weight_kg` real,
	`water_liters` real,
	`calories_in` integer,
	`steps` integer,
	`workout_type` text,
	`workout_minutes` integer,
	`sleep_hours` real,
	`mood` integer,
	`energy` integer,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `health_logs_user_date_idx` ON `health_logs` (`user_id`,`log_date`);--> statement-breakpoint
CREATE TABLE `journal_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`entry_date` text NOT NULL,
	`type` text NOT NULL,
	`content` text(4000) NOT NULL,
	`mood` integer,
	`gratitude` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journal_entries_user_date_type_idx` ON `journal_entries` (`user_id`,`entry_date`,`type`);--> statement-breakpoint
CREATE TABLE `mcq_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`curriculum_task_id` text NOT NULL,
	`user_id` text NOT NULL,
	`selected_index` integer NOT NULL,
	`is_correct` integer NOT NULL,
	`attempted_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`curriculum_task_id`) REFERENCES `curriculum_tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `mcq_attempts_user_task_idx` ON `mcq_attempts` (`user_id`,`curriculum_task_id`);--> statement-breakpoint
CREATE TABLE `mcq_items` (
	`id` text PRIMARY KEY NOT NULL,
	`curriculum_task_id` text NOT NULL,
	`question` text NOT NULL,
	`options_json` text NOT NULL,
	`correct_index` integer NOT NULL,
	`explanation` text,
	FOREIGN KEY (`curriculum_task_id`) REFERENCES `curriculum_tasks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mcq_items_task_idx` ON `mcq_items` (`curriculum_task_id`);--> statement-breakpoint
CREATE TABLE `monthly_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`month_number` integer NOT NULL,
	`weight_kg` real,
	`knowledge_summary` text,
	`income` real,
	`projects_shipped` text,
	`books_completed` integer,
	`confidence_score` integer,
	`reflection` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `monthly_reviews_user_month_idx` ON `monthly_reviews` (`user_id`,`month_number`);--> statement-breakpoint
CREATE TABLE `onboarding_responses` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`question` text NOT NULL,
	`answer_raw` text(4000) NOT NULL,
	`ai_flag` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `onboarding_responses_user_id_idx` ON `onboarding_responses` (`user_id`);--> statement-breakpoint
CREATE TABLE `plan_generation_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`from_day` integer NOT NULL,
	`to_day` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`error_message` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_generation_batches_inflight_idx` ON `plan_generation_batches` (`user_id`) WHERE "plan_generation_batches"."status" in ('pending','generating');--> statement-breakpoint
CREATE INDEX `plan_generation_batches_user_range_idx` ON `plan_generation_batches` (`user_id`,`from_day`,`to_day`);--> statement-breakpoint
CREATE TABLE `reading_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`user_id` text NOT NULL,
	`note` text NOT NULL,
	`page` integer,
	`is_highlight` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reading_notes_book_idx` ON `reading_notes` (`book_id`);--> statement-breakpoint
CREATE INDEX `reading_notes_user_idx` ON `reading_notes` (`user_id`);--> statement-breakpoint
CREATE TABLE `reflections` (
	`id` text PRIMARY KEY NOT NULL,
	`curriculum_task_id` text NOT NULL,
	`user_id` text NOT NULL,
	`response_text` text(4000) NOT NULL,
	`ai_feedback` text,
	`ai_score` integer,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`curriculum_task_id`) REFERENCES `curriculum_tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reflections_task_idx` ON `reflections` (`curriculum_task_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_idx` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expires_at_idx` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `user_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`goal_title` text NOT NULL,
	`goal_category` text NOT NULL,
	`goal_description` text,
	`program_length_days` integer DEFAULT 180 NOT NULL,
	`current_level` text,
	`daily_time_budget_minutes` integer,
	`generated_up_to_day` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`name` text,
	`deleted_at` integer,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_idx` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `weekly_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`week_number` integer NOT NULL,
	`week_start_date` text NOT NULL,
	`wins` text,
	`failures` text,
	`lessons` text,
	`habits_review` text,
	`goals_next_week` text,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weekly_reviews_user_week_idx` ON `weekly_reviews` (`user_id`,`week_number`);--> statement-breakpoint
CREATE TABLE `xp_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`event_date` text NOT NULL,
	`source_type` text NOT NULL,
	`source_id` text NOT NULL,
	`xp_amount` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `xp_events_user_source_idx` ON `xp_events` (`user_id`,`source_type`,`source_id`);--> statement-breakpoint
CREATE INDEX `xp_events_user_date_idx` ON `xp_events` (`user_id`,`event_date`);