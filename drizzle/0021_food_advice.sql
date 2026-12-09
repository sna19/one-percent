CREATE TABLE `food_advice` (
	`ref` text PRIMARY KEY NOT NULL,
	`taken` integer DEFAULT 0 NOT NULL,
	`skipped` integer DEFAULT 0 NOT NULL,
	`rest_until` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
