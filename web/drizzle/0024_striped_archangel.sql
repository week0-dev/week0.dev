CREATE TABLE `collapsed_course` (
	`user_id` text NOT NULL,
	`course_slug` text NOT NULL,
	`collapsed_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `course_slug`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `collapsed_course_user_idx` ON `collapsed_course` (`user_id`);