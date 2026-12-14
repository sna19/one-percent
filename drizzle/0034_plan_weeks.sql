CREATE TABLE `plan_weeks` (
	`start` text PRIMARY KEY NOT NULL,
	`seed` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
