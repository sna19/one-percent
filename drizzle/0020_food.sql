CREATE TABLE `body_weights` (
	`date` text PRIMARY KEY NOT NULL,
	`kg` real NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `custom_foods` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`barcode` text,
	`unit` text DEFAULT 'g' NOT NULL,
	`kcal` real NOT NULL,
	`p` real,
	`f` real,
	`c` real,
	`fib` real,
	`sug` real,
	`sat` real,
	`na` real,
	`k` real,
	`ca` real,
	`fe` real,
	`mg` real,
	`vc` real,
	`vd` real,
	`b12` real,
	`chol` real,
	`alc` real,
	`portions` text DEFAULT '[]' NOT NULL,
	`archived_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `food_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`meal` text NOT NULL,
	`ref` text NOT NULL,
	`name` text NOT NULL,
	`amount` real NOT NULL,
	`portion` text DEFAULT '' NOT NULL,
	`grams` real,
	`kcal` real NOT NULL,
	`p` real,
	`f` real,
	`c` real,
	`fib` real,
	`sug` real,
	`sat` real,
	`na` real,
	`k` real,
	`ca` real,
	`fe` real,
	`mg` real,
	`vc` real,
	`vd` real,
	`b12` real,
	`chol` real,
	`alc` real,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `food_profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`sex` text,
	`birth_year` integer,
	`height_cm` real,
	`activity` real DEFAULT 1.375 NOT NULL,
	`goal_kg` real,
	`pace_kg` real DEFAULT 0.5 NOT NULL,
	`protein_per_kg` real DEFAULT 1.5 NOT NULL,
	`sodium_mg` integer DEFAULT 2000 NOT NULL,
	`kcal_override` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
