import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull(),
  tagline: text("tagline").notNull(),
  projectLeads: text("project_leads").notNull().default(""),
  status: text("status").notNull(),
  totalEpisodes: integer("total_episodes").notNull(),
  scriptDone: integer("script_done").notNull(),
  assetsDone: integer("assets_done").notNull(),
  productionDone: integer("production_done").notNull(),
  delivered: integer("delivered").notNull(),
  accent: text("accent").notNull(),
  updatedAt: text("updated_at").notNull(),
  sortOrder: integer("sort_order").notNull(),
});

export const scheduleEvents = sqliteTable("schedule_events", {
  id: text("id").primaryKey(),
  projectId: text("project_id"),
  title: text("title").notNull(),
  notes: text("notes").notNull().default(""),
  startAt: text("start_at").notNull(),
  reminderAt: text("reminder_at"),
  status: text("status").notNull().default("待开始"),
  notifiedAt: text("notified_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const episodeProgress = sqliteTable(
  "episode_progress",
  {
    projectId: text("project_id").notNull(),
    episodeNumber: integer("episode_number").notNull(),
    stage: text("stage").notNull(),
    assignee: text("assignee").notNull().default(""),
    productionStartedAt: text("production_started_at").notNull().default(""),
    productionEndedAt: text("production_ended_at").notNull().default(""),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.episodeNumber] })],
);

export const teamMembers = sqliteTable("team_members", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  createdAt: text("created_at").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const teamMonthlyProgress = sqliteTable(
  "team_monthly_progress",
  {
    id: text("id").primaryKey(),
    month: text("month").notNull(),
    memberId: text("member_id").notNull(),
    target: text("target").notNull().default("0"),
    actual: text("actual").notNull().default("0"),
    updatedAt: text("updated_at").notNull(),
  },
);
