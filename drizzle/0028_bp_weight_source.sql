ALTER TABLE `bp_factors` ADD `source` text;--> statement-breakpoint
-- 11.12.2026: «Вес» в давлении — не свой диапазон 0–10, а то же взвешивание, что в «Питании» (body_weights).
-- Фактор «Вес», заведённый владельцем (действующий, иначе удалённый), связывается с ним: кг, 30–350, шаг 0,1; граница — последний вес, если старая вне диапазона.
UPDATE `bp_factors` SET `source` = 'weight', `kind` = 'number', `unit` = 'кг', `min` = 30, `max` = 350, `step` = 0.1, `levels` = NULL,
	`threshold` = CASE WHEN `threshold` BETWEEN 30 AND 350 THEN `threshold` ELSE coalesce((SELECT round(`kg`) FROM `body_weights` ORDER BY `date` DESC LIMIT 1), 80) END
WHERE `id` = (SELECT `id` FROM `bp_factors` WHERE trim(`name`) IN ('Вес', 'вес', 'ВЕС', 'Вес тела', 'вес тела') ORDER BY `archived_at` IS NOT NULL, `id` LIMIT 1);
--> statement-breakpoint
-- Что уже записано в фактор и похоже на килограммы — во взвешивания, если в тот день взвешивания нет. Старые строки остаются.
INSERT OR IGNORE INTO `body_weights` (`date`, `kg`)
SELECT `date`, round(`value`, 1) FROM `bp_factor_values`
WHERE `factor_id` = (SELECT `id` FROM `bp_factors` WHERE `source` = 'weight') AND `value` BETWEEN 30 AND 350;
--> statement-breakpoint
-- Если «Веса» не было — он появляется, но не на графике, пока его не отметят.
INSERT INTO `bp_factors` (`name`, `kind`, `unit`, `min`, `max`, `step`, `levels`, `direction`, `threshold`, `lag_days`, `on_chart`, `sort_order`, `source`)
SELECT 'Вес', 'number', 'кг', 30, 350, 0.1, NULL, 'above', coalesce((SELECT round(`kg`) FROM `body_weights` ORDER BY `date` DESC LIMIT 1), 80), 0, 0,
	(SELECT coalesce(max(`sort_order`), -1) + 1 FROM `bp_factors`), 'weight'
WHERE NOT EXISTS (SELECT 1 FROM `bp_factors` WHERE `source` = 'weight');
