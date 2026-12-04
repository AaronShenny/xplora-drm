import { pgTable, text, boolean, integer, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const screeningEvents = pgTable("screening_events", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  rulebookUrl: text("rulebook_url").notNull().default(""),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  status: text("status").notNull().default("draft"),
  visibleWatermark: boolean("visible_watermark").notNull().default(true),
  videoId: text("video_id"),
  videoStatus: text("video_status").notNull().default("not_uploaded"),
});
export const screeningViewers = pgTable("screening_viewers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  watermarkId: text("watermark_id").notNull().unique(),
  active: boolean("active").notNull().default(true),
  videoId: text("video_id").unique(),
  videoStatus: text("video_status").notNull().default("not_prepared"),
  views: integer("views").notNull().default(0),
  lastViewedAt: timestamp("last_viewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const screeningActivity = pgTable("screening_activity", {
  id: text("id").primaryKey(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
// Independent of access grants: removing access must not erase traceability.
export const screeningMarks = pgTable("screening_marks", {
  watermarkId: text("watermark_id").primaryKey(),
  viewerName: text("viewer_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const screeningUploads = pgTable("screening_uploads", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  objectPath: text("object_path").notNull(),
  size: integer("size").notNull(),
  status: text("status").notNull().default("uploaded"),
  purpose: text("purpose").notNull().default("video"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const screeningJobs = pgTable("screening_jobs", {
  id: text("id").primaryKey(),
  status: text("status").notNull().default("queued"),
  completed: integer("completed").notNull().default(0),
  total: integer("total").notNull(),
  message: text("message").notNull(),
  viewerIds: jsonb("viewer_ids").$type<string[]>().notNull(),
  heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const screeningLeases = pgTable("screening_leases", {
  viewerId: text("viewer_id").primaryKey(),
  id: text("id").notNull(),
  userId: text("user_id").notNull(),
  heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const insertScreeningViewerSchema = createInsertSchema(screeningViewers);
export const insertScreeningEventSchema = createInsertSchema(screeningEvents);
