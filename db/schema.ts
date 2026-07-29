import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull(),
  tagline: text("tagline").notNull(),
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
