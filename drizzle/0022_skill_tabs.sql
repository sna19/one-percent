CREATE TABLE `skill_tabs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `goals` ADD `skill_tab_id` integer REFERENCES skill_tabs(id);--> statement-breakpoint
ALTER TABLE `practices` ADD `tap_step` real;--> statement-breakpoint
-- the owner (9.12.2026): the main tab — the vital things; «Пить воду» — a glass a tap, 5–10 a day
INSERT INTO `skill_tabs` (`name`, `sort_order`) VALUES ('Жизненно важные', 0);--> statement-breakpoint
INSERT INTO `goals` (`title`, `category_id`, `kind`, `image_kind`, `image_value`, `sort_order`, `skill_tab_id`)
SELECT 'Вода', c.`id`, 'growth', 'emoji', '💧', -1, (SELECT `id` FROM `skill_tabs` WHERE `name` = 'Жизненно важные')
FROM `categories` c WHERE c.`archived_at` IS NULL ORDER BY (c.`name` = 'Здоровье') DESC, c.`sort_order`, c.`id` LIMIT 1;--> statement-breakpoint
INSERT INTO `practices` (`goal_id`, `title`, `unit`, `min_dose`, `norm_dose`, `default_days`, `tap_step`, `sort_order`)
SELECT `id`, 'Пить воду', 'стак.', 5, 10, '0,1,2,3,4,5,6', 1, -1 FROM `goals` WHERE `title` = 'Вода' AND `skill_tab_id` IS NOT NULL;--> statement-breakpoint
-- planned on every day from today on in the weeks already planned; later weeks take it from its usual days
WITH RECURSIVE d(x) AS (SELECT date('now', 'localtime') UNION ALL SELECT date(x, '+1 day') FROM d WHERE x < date('now', 'localtime', '+13 days'))
INSERT OR IGNORE INTO `plan_items` (`week_plan_id`, `practice_id`, `date`)
SELECT wp.`id`, p.`id`, d.x FROM d
JOIN `week_plans` wp ON d.x BETWEEN wp.`week_start` AND date(wp.`week_start`, '+6 days')
JOIN `practices` p ON p.`tap_step` = 1 AND p.`title` = 'Пить воду'
JOIN `goals` g ON g.`id` = p.`goal_id` AND g.`skill_tab_id` IS NOT NULL;
