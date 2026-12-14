CREATE TABLE `memory_words` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`text` text NOT NULL,
	`lang` text NOT NULL,
	`situation` text,
	`he` text,
	`en` text,
	`ru` text,
	`phrase` text,
	`found_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
