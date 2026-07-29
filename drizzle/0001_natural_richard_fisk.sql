CREATE TABLE `schedule_events` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text,
	`title` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`start_at` text NOT NULL,
	`reminder_at` text,
	`status` text DEFAULT '待开始' NOT NULL,
	`notified_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
