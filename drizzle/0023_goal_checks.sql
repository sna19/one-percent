CREATE TABLE `goal_checks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`goal_id` integer NOT NULL,
	`week_start` text NOT NULL,
	`result` text,
	`feel` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `goal_checks_goal_week` ON `goal_checks` (`goal_id`,`week_start`);--> statement-breakpoint
ALTER TABLE `goals` ADD `check_text` text DEFAULT '' NOT NULL;