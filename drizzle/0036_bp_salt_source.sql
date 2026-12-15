-- 15.12.2026 (Spec 015, шаг 6): «Солёная еда» в давлении отмечается и сама — день, когда еда в «Питании» выше предела натрия.
-- Связывается фактор владельца «Солёная еда» или похожий (действующий, иначе удалённый); вид — да / нет.
UPDATE `bp_factors` SET `source` = 'salt', `kind` = 'yesno', `unit` = '', `min` = 0, `max` = 1, `step` = 1, `levels` = NULL, `direction` = 'above', `threshold` = 1
WHERE `source` IS NULL AND `id` = (SELECT `id` FROM `bp_factors` WHERE `source` IS NULL
	AND trim(`name`) IN ('Солёная еда', 'Соленая еда', 'солёная еда', 'соленая еда', 'Соль', 'соль', 'Солёное', 'Соленое', 'солёное', 'соленое')
	AND (`kind` = 'yesno' OR NOT EXISTS (SELECT 1 FROM `bp_factor_values` v WHERE v.`factor_id` = `bp_factors`.`id`))
	ORDER BY `archived_at` IS NOT NULL, `id` LIMIT 1);
--> statement-breakpoint
-- Если такого фактора нет — он появляется: да / нет, действует и на следующий день, на графике.
INSERT INTO `bp_factors` (`name`, `kind`, `unit`, `min`, `max`, `step`, `levels`, `direction`, `threshold`, `lag_days`, `on_chart`, `sort_order`, `source`)
SELECT 'Солёная еда', 'yesno', '', 0, 1, 1, NULL, 'above', 1, 1, 1, (SELECT coalesce(max(`sort_order`), -1) + 1 FROM `bp_factors`), 'salt'
WHERE NOT EXISTS (SELECT 1 FROM `bp_factors` WHERE `source` = 'salt');
