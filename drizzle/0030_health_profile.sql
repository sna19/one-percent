CREATE TABLE `health_profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`milestones` text DEFAULT '[]' NOT NULL,
	`med_flags` text DEFAULT '[]' NOT NULL,
	`condition_flags` text DEFAULT '[]' NOT NULL,
	`next_lab_date` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `lab_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`code` text NOT NULL,
	`value` real NOT NULL,
	`unit` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
