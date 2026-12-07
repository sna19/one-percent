CREATE TABLE `bp_factor_values` (
	`date` text NOT NULL,
	`factor_id` integer NOT NULL,
	`value` real NOT NULL,
	FOREIGN KEY (`factor_id`) REFERENCES `bp_factors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bp_factor_values_day` ON `bp_factor_values` (`date`,`factor_id`);--> statement-breakpoint
CREATE TABLE `bp_factors` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`unit` text DEFAULT '' NOT NULL,
	`min` real DEFAULT 0 NOT NULL,
	`max` real DEFAULT 10 NOT NULL,
	`step` real DEFAULT 1 NOT NULL,
	`levels` text,
	`direction` text DEFAULT 'above' NOT NULL,
	`threshold` real DEFAULT 1 NOT NULL,
	`lag_days` integer DEFAULT 0 NOT NULL,
	`on_chart` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
INSERT INTO `bp_factors` (`id`, `name`, `kind`, `unit`, `min`, `max`, `step`, `levels`, `direction`, `threshold`, `lag_days`, `on_chart`, `sort_order`) VALUES
	(1, 'Кофе', 'number', 'чаш', 0, 20, 1, NULL, 'above', 2, 0, 1, 0),
	(2, 'Волнение', 'scale', '', 0, 2, 1, '["спокойно","немного","сильно"]', 'above', 1, 0, 1, 1),
	(3, 'Сон', 'number', 'ч', 0, 16, 0.5, NULL, 'below', 6, 0, 1, 2);--> statement-breakpoint
INSERT INTO `bp_factor_values` (`date`, `factor_id`, `value`) SELECT `date`, 1, `coffee` FROM `bp_days` WHERE `coffee` IS NOT NULL;--> statement-breakpoint
INSERT INTO `bp_factor_values` (`date`, `factor_id`, `value`) SELECT `date`, 2, `stress` FROM `bp_days` WHERE `stress` IS NOT NULL;--> statement-breakpoint
INSERT INTO `bp_factor_values` (`date`, `factor_id`, `value`) SELECT `date`, 3, `sleep` FROM `bp_days` WHERE `sleep` IS NOT NULL;--> statement-breakpoint
DELETE FROM `bp_days` WHERE `note` IS NULL;--> statement-breakpoint
ALTER TABLE `bp_days` DROP COLUMN `coffee`;--> statement-breakpoint
ALTER TABLE `bp_days` DROP COLUMN `stress`;--> statement-breakpoint
ALTER TABLE `bp_days` DROP COLUMN `sleep`;