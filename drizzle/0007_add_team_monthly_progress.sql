CREATE TABLE `team_members` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `role` text NOT NULL,
  `created_at` text NOT NULL,
  `sort_order` integer DEFAULT 0 NOT NULL
);
CREATE TABLE `team_monthly_progress` (
  `id` text PRIMARY KEY NOT NULL,
  `month` text NOT NULL,
  `member_id` text NOT NULL,
  `target` real DEFAULT 0 NOT NULL,
  `actual` real DEFAULT 0 NOT NULL,
  `updated_at` text NOT NULL
);
CREATE UNIQUE INDEX `team_monthly_progress_month_member_idx` ON `team_monthly_progress` (`month`,`member_id`);
