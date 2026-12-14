CREATE TABLE `plan_days` (
	`date` text PRIMARY KEY NOT NULL,
	`scenario` text NOT NULL,
	`place` text,
	`slot` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
