CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`code` text NOT NULL,
	`tagline` text NOT NULL,
	`status` text NOT NULL,
	`total_episodes` integer NOT NULL,
	`script_done` integer NOT NULL,
	`assets_done` integer NOT NULL,
	`production_done` integer NOT NULL,
	`delivered` integer NOT NULL,
	`accent` text NOT NULL,
	`updated_at` text NOT NULL,
	`sort_order` integer NOT NULL
);
