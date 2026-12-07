CREATE TABLE `bp_days` (
	`date` text PRIMARY KEY NOT NULL,
	`coffee` integer,
	`stress` integer,
	`sleep` real,
	`note` text
);
--> statement-breakpoint
CREATE TABLE `bp_readings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`slot` text NOT NULL,
	`time` text NOT NULL,
	`sys` integer NOT NULL,
	`dia` integer NOT NULL,
	`pulse` integer,
	`note` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
