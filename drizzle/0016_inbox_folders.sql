CREATE TABLE `inbox_folders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`image_kind` text DEFAULT 'text' NOT NULL,
	`image_value` text DEFAULT '' NOT NULL,
	`color` text DEFAULT 'slate' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `inbox_items` ADD `folder_id` integer;