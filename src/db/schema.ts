import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { CheckState } from "@/lib/check";

export const role = pgEnum("role", ["admin", "teacher", "student", "parent"]);
export const presence = pgEnum("presence", ["present", "late", "absent", "excused"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const created = () => at("created_at").notNull().defaultNow();

export const schools = pgTable("schools", { id: id(), name: text("name").notNull(), createdAt: created() });
const school = () => uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" });

export const users = pgTable("users", {
  id: id(), schoolId: school(), role: role("role").notNull(), name: text("name").notNull(),
  // Always stored in lower case.
  email: text("email").notNull().unique(), passwordHash: text("password_hash").notNull(),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  active: boolean("active").notNull().default(true),
  failedLogins: integer("failed_logins").notNull().default(0), lockedUntil: at("locked_until"),
  createdAt: created(),
}, (t) => [index().on(t.schoolId, t.role)]);
const user = (name: string) => uuid(name).notNull().references(() => users.id, { onDelete: "cascade" });

// Only a hash of the cookie is stored, so a leaked table cannot be used to sign in.
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(), userId: user("user_id"), expiresAt: at("expires_at").notNull(),
}, (t) => [index().on(t.userId)]);

export const classes = pgTable("classes", {
  id: id(), schoolId: school(), name: text("name").notNull(), subject: text("subject").notNull(),
  grade: smallint("grade").notNull(), createdAt: created(),
}, (t) => [index().on(t.schoolId), check("grade_range", sql`${t.grade} between 1 and 12`)]);
const klass = () => uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" });

// Teachers and students of a class. The person's role says which they are.
export const members = pgTable("members", { classId: klass(), userId: user("user_id") },
  (t) => [primaryKey({ columns: [t.classId, t.userId] }), index().on(t.userId)]);

export const guardians = pgTable("guardians", { parentId: user("parent_id"), studentId: user("student_id") },
  (t) => [primaryKey({ columns: [t.parentId, t.studentId] }), index().on(t.studentId)]);

export const lessons = pgTable("lessons", {
  id: id(), classId: klass(), title: text("title").notNull(), body: text("body").notNull(), link: text("link"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.classId)]);

export const assignments = pgTable("assignments", {
  id: id(), classId: klass(), title: text("title").notNull(), instructions: text("instructions").notNull(),
  skill: text("skill"), dueOn: date("due_on").notNull(), maxScore: integer("max_score").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.classId), check("max_score_positive", sql`${t.maxScore} > 0`)]);

export const submissions = pgTable("submissions", {
  id: id(), assignmentId: uuid("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
  studentId: user("student_id"), body: text("body").notNull(), submittedAt: at("submitted_at").notNull().defaultNow(),
  score: integer("score"), feedback: text("feedback"), gradedAt: at("graded_at"),
}, (t) => [unique().on(t.assignmentId, t.studentId), index().on(t.studentId)]);

export const attendance = pgTable("attendance", {
  classId: klass(), studentId: user("student_id"), day: date("day").notNull(), status: presence("status").notNull(),
}, (t) => [primaryKey({ columns: [t.classId, t.studentId, t.day] }), index().on(t.studentId)]);

// Append only. A child's level in a skill is the newest row, so history is never lost.
export const evidence = pgTable("evidence", {
  id: id(), studentId: user("student_id"), skill: text("skill").notNull(), level: smallint("level").notNull(),
  source: text("source").notNull(), note: text("note").notNull().default(""),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.studentId, t.skill, t.createdAt), check("level_range", sql`${t.level} between 0 and 2`)]);

export const checks = pgTable("checks", {
  id: id(), studentId: user("student_id"), state: jsonb("state").$type<CheckState>().notNull(),
  finishedAt: at("finished_at"), createdAt: created(),
}, (t) => [index().on(t.studentId)]);

// A report comment. Families see it only once approved.
export const reports = pgTable("reports", {
  id: id(), classId: klass(), studentId: user("student_id"), body: text("body").notNull(),
  approvedAt: at("approved_at"), approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: created(),
}, (t) => [index().on(t.studentId)]);

// Without a class, an announcement is for the whole school.
export const announcements = pgTable("announcements", {
  id: id(), schoolId: school(), classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
  title: text("title").notNull(), body: text("body").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.schoolId)]);
