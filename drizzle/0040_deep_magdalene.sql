ALTER TABLE `inbox_folders` ADD `space` text DEFAULT 'inbox' NOT NULL;--> statement-breakpoint
ALTER TABLE `inbox_folders` ADD `kind` text;--> statement-breakpoint
ALTER TABLE `inbox_items` ADD `space` text DEFAULT 'inbox' NOT NULL;--> statement-breakpoint
ALTER TABLE `inbox_items` ADD `lang` text;--> statement-breakpoint
ALTER TABLE `inbox_items` ADD `situation` text;--> statement-breakpoint
ALTER TABLE `inbox_items` ADD `he` text;--> statement-breakpoint
ALTER TABLE `inbox_items` ADD `en` text;--> statement-breakpoint
ALTER TABLE `inbox_items` ADD `ru` text;--> statement-breakpoint
ALTER TABLE `inbox_items` ADD `phrase` text;