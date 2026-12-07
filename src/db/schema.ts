import { pgTable, serial, text, integer, real, timestamp, jsonb } from "drizzle-orm/pg-core";

export const highScores = pgTable("high_scores", {
  id: serial("id").primaryKey(),
  playerName: text("player_name").notNull().default("Farmer"),
  score: integer("score").notNull().default(0),
  netWorth: integer("net_worth").notNull().default(0),
  day: integer("day").notNull().default(1),
  mode: text("mode").notNull().default("career"),
  difficulty: text("difficulty").notNull().default("normal"),
  harvests: integer("harvests").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const farmSaves = pgTable("farm_saves", {
  id: serial("id").primaryKey(),
  slotName: text("slot_name").notNull().default("Save 1"),
  playerName: text("player_name").notNull().default("Farmer"),
  mode: text("mode").notNull().default("career"),
  difficulty: text("difficulty").notNull().default("normal"),
  day: integer("day").notNull().default(1),
  cash: real("cash").notNull().default(2000),
  data: jsonb("data").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type HighScore = typeof highScores.$inferSelect;
export type FarmSave = typeof farmSaves.$inferSelect;
