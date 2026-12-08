-- 8.12.2026: «тренировка» и «солёная еда» — два фактора да/нет, если их ещё нет под этим или похожим названием.
-- Солёное вечером сказывается и на утреннем замере следующего дня: действует день отметки и ещё один.
INSERT INTO `bp_factors` (`name`,`kind`,`unit`,`min`,`max`,`step`,`levels`,`direction`,`threshold`,`lag_days`,`on_chart`,`sort_order`)
SELECT 'Тренировка','yesno','',0,1,1,NULL,'above',1,0,1,(SELECT coalesce(max(`sort_order`),-1)+1 FROM `bp_factors`)
WHERE NOT EXISTS (SELECT 1 FROM `bp_factors` WHERE `name` IN ('Тренировка','Тренировки','тренировка','Спорт','спорт'));
--> statement-breakpoint
INSERT INTO `bp_factors` (`name`,`kind`,`unit`,`min`,`max`,`step`,`levels`,`direction`,`threshold`,`lag_days`,`on_chart`,`sort_order`)
SELECT 'Солёная еда','yesno','',0,1,1,NULL,'above',1,1,1,(SELECT coalesce(max(`sort_order`),-1)+1 FROM `bp_factors`)
WHERE NOT EXISTS (SELECT 1 FROM `bp_factors` WHERE `name` IN ('Солёная еда','Соленая еда','солёная еда','соленая еда','Соль','соль','Солёное','Соленое'));
