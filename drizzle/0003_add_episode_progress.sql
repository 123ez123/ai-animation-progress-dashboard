CREATE TABLE `episode_progress` (
  `project_id` text NOT NULL,
  `episode_number` integer NOT NULL,
  `stage` text NOT NULL,
  `updated_at` text NOT NULL,
  PRIMARY KEY (`project_id`, `episode_number`)
);
