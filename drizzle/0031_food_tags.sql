CREATE TABLE `food_tags` (
	`ref` text NOT NULL,
	`tag` text NOT NULL,
	`on` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	PRIMARY KEY(`ref`, `tag`)
);
