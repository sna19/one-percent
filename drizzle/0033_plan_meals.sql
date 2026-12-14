CREATE TABLE `plan_meals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`slot` text NOT NULL,
	`dish` text,
	`status` text DEFAULT 'planned' NOT NULL,
	`from_dish` text,
	`entry_ids` text DEFAULT '[]' NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_meals_date_slot` ON `plan_meals` (`date`,`slot`);