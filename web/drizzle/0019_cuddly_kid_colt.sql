CREATE TABLE `placement_attempt` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`placement_test_id` text NOT NULL,
	`result` text NOT NULL,
	`started_at` integer NOT NULL,
	`submitted_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `placement_attempt_user_test_idx` ON `placement_attempt` (`user_id`,`placement_test_id`);--> statement-breakpoint
CREATE TABLE `placement_passed` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	`placement_test_id` text NOT NULL,
	`question_id` text NOT NULL,
	`attempt_id` text NOT NULL,
	`passed_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `placement_passed_user_lesson_uq` ON `placement_passed` (`user_id`,`lesson_id`);--> statement-breakpoint
CREATE INDEX `placement_passed_user_idx` ON `placement_passed` (`user_id`);