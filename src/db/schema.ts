import { sql } from "drizzle-orm";
import { boolean, check, customType, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, smallint, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { Criterion } from "@/lib/rubric";
import type { CheckState } from "@/lib/check";
import type { Answers, Marks } from "@/lib/quiz";
import type { LiveQuestion } from "@/lib/live-rules";

export const role = pgEnum("role", ["admin", "teacher", "student", "parent"]);
export const presence = pgEnum("presence", ["present", "late", "absent", "excused"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const created = () => at("created_at").notNull().defaultNow();

export const schools = pgTable("schools", { id: id(), name: text("name").notNull(), motto: text("motto").notNull().default(""),
  // One of the names in lib/themes.ts.
  dye: text("dye").notNull().default("plum"),
  // A practice school of made-up people. It is wiped and rebuilt every time the practice site starts.
  demo: boolean("demo").notNull().default(false), createdAt: created() });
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
  grade: smallint("grade").notNull(), about: text("about").notNull().default(""), createdAt: created(),
}, (t) => [index().on(t.schoolId), check("grade_range", sql`${t.grade} between 1 and 12`)]);
const klass = () => uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" });

// Teachers and students of a class. The person's role says which they are.
export const members = pgTable("members", { classId: klass(), userId: user("user_id") },
  (t) => [primaryKey({ columns: [t.classId, t.userId] }), index().on(t.userId)]);

export const guardians = pgTable("guardians", { parentId: user("parent_id"), studentId: user("student_id") },
  (t) => [primaryKey({ columns: [t.parentId, t.studentId] }), index().on(t.studentId)]);

export const modules = pgTable("modules", { id: id(), classId: klass(), title: text("title").notNull(), createdAt: created() },
  (t) => [index().on(t.classId)]);

export const lessons = pgTable("lessons", {
  id: id(), classId: klass(), moduleId: uuid("module_id").references(() => modules.id, { onDelete: "set null" }), title: text("title").notNull(), body: text("body").notNull(), link: text("link"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.classId)]);

export const lessonsDone = pgTable("lessons_done", {
  lessonId: uuid("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }), studentId: user("student_id"), createdAt: created(),
}, (t) => [primaryKey({ columns: [t.lessonId, t.studentId] })]);

// Parts of the final grade, such as homework 40 and tests 60. Weights are shares, so they need not add up to 100.
export const categories = pgTable("categories", { id: id(), classId: klass(), name: text("name").notNull(), weight: integer("weight").notNull() },
  (t) => [index().on(t.classId), check("weight_positive", sql`${t.weight} > 0`)]);
const category = () => uuid("category_id").references(() => categories.id, { onDelete: "set null" });

export const assignments = pgTable("assignments", {
  id: id(), classId: klass(), categoryId: category(), title: text("title").notNull(), instructions: text("instructions").notNull(),
  skill: text("skill"), dueOn: date("due_on").notNull(), maxScore: integer("max_score").notNull(),
  // A rubric. When there is one, maxScore is the sum of its points.
  rubric: jsonb("rubric").$type<Criterion[]>().notNull().default([]),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.classId), check("max_score_positive", sql`${t.maxScore} > 0`)]);

export const submissions = pgTable("submissions", {
  id: id(), assignmentId: uuid("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
  studentId: user("student_id"), body: text("body").notNull(), submittedAt: at("submitted_at").defaultNow(), // empty when a teacher gave 0 for missing work
  score: integer("score"), points: jsonb("points").$type<number[]>(), feedback: text("feedback"), gradedAt: at("graded_at"),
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

export const questionKind = pgEnum("question_kind", ["choice", "multi", "truefalse", "short", "written"]);
export const quizzes = pgTable("quizzes", {
  id: id(), classId: klass(), categoryId: category(), title: text("title").notNull(), instructions: text("instructions").notNull().default(""),
  dueOn: date("due_on").notNull(), minutes: integer("minutes"), tries: integer("tries").notNull().default(1),
  published: boolean("published").notNull().default(false), createdAt: created(),
}, (t) => [index().on(t.classId)]);
export const questions = pgTable("questions", {
  id: id(), quizId: uuid("quiz_id").notNull().references(() => quizzes.id, { onDelete: "cascade" }), kind: questionKind("kind").notNull(),
  prompt: text("prompt").notNull(), options: jsonb("options").$type<string[]>().notNull(),
  // Option numbers for choices, accepted answers for short ones. Never send this to a student who can still try.
  right: jsonb("right").$type<string[]>().notNull(), points: integer("points").notNull(), createdAt: created(),
}, (t) => [index().on(t.quizId)]);
export const attempts = pgTable("attempts", {
  id: id(), quizId: uuid("quiz_id").notNull().references(() => quizzes.id, { onDelete: "cascade" }), studentId: user("student_id"),
  answers: jsonb("answers").$type<Answers>().notNull().default({}), marks: jsonb("marks").$type<Marks>(),
  startedAt: at("started_at").notNull().defaultNow(), submittedAt: at("submitted_at"),
  // Empty until every written answer has been marked.
  score: integer("score"),
}, (t) => [index().on(t.quizId, t.studentId), index().on(t.studentId)]);

export const topics = pgTable("topics", {
  id: id(), classId: klass(), title: text("title").notNull(), body: text("body").notNull(), createdBy: user("created_by"),
  pinned: boolean("pinned").notNull().default(false), locked: boolean("locked").notNull().default(false), createdAt: created(),
}, (t) => [index().on(t.classId)]);
export const posts = pgTable("posts", {
  id: id(), topicId: uuid("topic_id").notNull().references(() => topics.id, { onDelete: "cascade" }), body: text("body").notNull(),
  createdBy: user("created_by"), removed: boolean("removed").notNull().default(false), createdAt: created(),
}, (t) => [index().on(t.topicId)]);

// One conversation per pair. The lower id always goes first, so a pair cannot get two.
export const conversations = pgTable("conversations", { id: id(), schoolId: school(), aId: user("a_id"), bId: user("b_id") },
  (t) => [unique().on(t.aId, t.bId), index().on(t.bId), check("pair_order", sql`${t.aId} < ${t.bId}`)]);
export const messages = pgTable("messages", {
  id: id(), conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  senderId: user("sender_id"), body: text("body").notNull(), readAt: at("read_at"), createdAt: created(),
}, (t) => [index().on(t.conversationId, t.createdAt)]);

export const events = pgTable("events", {
  id: id(), schoolId: school(), classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
  title: text("title").notNull(), details: text("details").notNull().default(""), day: date("day").notNull(), time: text("time"), createdAt: created(),
}, (t) => [index().on(t.schoolId, t.day)]);

export const notices = pgTable("notices", {
  id: id(), userId: user("user_id"), text: text("text").notNull(), href: text("href").notNull(), readAt: at("read_at"), createdAt: created(),
}, (t) => [index().on(t.userId, t.createdAt)]);

const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });
// With no lesson or submission, a file belongs to the course's file library.
// Work a student chose to keep. Seen by the student, their family and their staff, never by classmates.
export const pieces = pgTable("pieces", {
  id: id(), studentId: user("student_id"), classId: klass(), title: text("title").notNull(), reflection: text("reflection").notNull(), createdAt: created(),
}, (t) => [index().on(t.studentId)]);

export const files = pgTable("files", {
  id: id(), classId: klass(), lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "cascade" }),
  submissionId: uuid("submission_id").references(() => submissions.id, { onDelete: "cascade" }),
  pieceId: uuid("piece_id").references(() => pieces.id, { onDelete: "cascade" }),
  name: text("name").notNull(), size: integer("size").notNull(), createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.classId), index().on(t.lessonId), index().on(t.submissionId), index().on(t.pieceId)]);
// Kept apart so that listing files never loads their contents.
export const fileData = pgTable("file_data", { fileId: uuid("file_id").primaryKey().references(() => files.id, { onDelete: "cascade" }), data: bytes("data").notNull() });

export const terms = pgTable("terms", { id: id(), schoolId: school(), name: text("name").notNull(), startsOn: date("starts_on").notNull(), endsOn: date("ends_on").notNull() },
  (t) => [index().on(t.schoolId), check("term_order", sql`${t.startsOn} <= ${t.endsOn}`)]);

// A weekly lesson. Weekday 1 is Monday. Times are "HH:MM", so they sort and compare as text.
export const slots = pgTable("slots", { id: id(), classId: klass(), weekday: smallint("weekday").notNull(), starts: text("starts").notNull(), ends: text("ends").notNull(), room: text("room").notNull().default("") },
  (t) => [index().on(t.classId), check("weekday_range", sql`${t.weekday} between 1 and 7`), check("slot_order", sql`${t.starts} < ${t.ends}`)]);

export const polls = pgTable("polls", {
  id: id(), classId: klass(), question: text("question").notNull(), options: jsonb("options").$type<string[]>().notNull(), closed: boolean("closed").notNull().default(false), createdAt: created(),
}, (t) => [index().on(t.classId)]);
export const votes = pgTable("votes", { pollId: uuid("poll_id").notNull().references(() => polls.id, { onDelete: "cascade" }), userId: user("user_id"), choice: smallint("choice").notNull() },
  (t) => [primaryKey({ columns: [t.pollId, t.userId] })]);

export const merits = pgTable("merits", {
  id: id(), studentId: user("student_id"), value: text("value").notNull(), note: text("note").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.studentId)]);

// Money is in pesewas, so sums are always exact.
export const fees = pgTable("fees", {
  id: id(), schoolId: school(), studentId: user("student_id"), title: text("title").notNull(), amount: integer("amount").notNull(), dueOn: date("due_on").notNull(), createdAt: created(),
}, (t) => [index().on(t.schoolId), index().on(t.studentId), check("fee_positive", sql`${t.amount} > 0`)]);
// Payments are never deleted. A mistake is voided, so the record stays complete.
export const payments = pgTable("payments", {
  id: id(), feeId: uuid("fee_id").notNull().references(() => fees.id, { onDelete: "restrict" }), amount: integer("amount").notNull(), method: text("method").notNull(),
  reference: text("reference").notNull().default(""), paidOn: date("paid_on").notNull(), voided: boolean("voided").notNull().default(false),
  recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.feeId), check("payment_positive", sql`${t.amount} > 0`)]);

// A permission slip. No class means every student in the school.
export const slips = pgTable("slips", {
  id: id(), schoolId: school(), classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }), title: text("title").notNull(), details: text("details").notNull(),
  dueOn: date("due_on").notNull(), createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.schoolId)]);
export const slipAnswers = pgTable("slip_answers", {
  slipId: uuid("slip_id").notNull().references(() => slips.id, { onDelete: "cascade" }), studentId: user("student_id"), agreed: boolean("agreed").notNull(), note: text("note").notNull().default(""),
  signedName: text("signed_name").notNull(), signedBy: uuid("signed_by").references(() => users.id, { onDelete: "set null" }), signedAt: at("signed_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.slipId, t.studentId] })]);

// One bookable time with a teacher. It is free until a parent and student are set.
export const meetings = pgTable("meetings", {
  id: id(), teacherId: user("teacher_id"), day: date("day").notNull(), starts: text("starts").notNull(), ends: text("ends").notNull(), place: text("place").notNull().default(""),
  parentId: uuid("parent_id").references(() => users.id, { onDelete: "set null" }), studentId: uuid("student_id").references(() => users.id, { onDelete: "set null" }),
}, (t) => [unique().on(t.teacherId, t.day, t.starts), index().on(t.parentId), check("meeting_order", sql`${t.starts} < ${t.ends}`)]);

// A parent telling the school that a child will be away.
export const absences = pgTable("absences", {
  id: id(), studentId: user("student_id"), startsOn: date("starts_on").notNull(), endsOn: date("ends_on").notNull(), reason: text("reason").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.studentId), check("absence_order", sql`${t.startsOn} <= ${t.endsOn}`)]);

export const decks = pgTable("decks", { id: id(), classId: klass(), title: text("title").notNull(), createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created() },
  (t) => [index().on(t.classId)]);
export const cards = pgTable("cards", { id: id(), deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }), front: text("front").notNull(), back: text("back").notNull(), place: integer("place").notNull() },
  (t) => [index().on(t.deckId)]);
// How well a student knows a card. A higher box means a longer wait before it comes back.
export const boxes = pgTable("boxes", { cardId: uuid("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }), studentId: user("student_id"), box: smallint("box").notNull(), dueOn: date("due_on").notNull() },
  (t) => [primaryKey({ columns: [t.cardId, t.studentId] }), index().on(t.studentId, t.dueOn), check("box_range", sql`${t.box} between 1 and 5`)]);

export const clubs = pgTable("clubs", {
  id: id(), schoolId: school(), name: text("name").notNull(), details: text("details").notNull().default(""), weekday: smallint("weekday").notNull(), starts: text("starts").notNull(), ends: text("ends").notNull(),
  places: integer("places").notNull(), createdAt: created(),
}, (t) => [index().on(t.schoolId), check("club_places", sql`${t.places} > 0`), check("club_weekday", sql`${t.weekday} between 1 and 7`)]);
// The first ones to join have the places and the rest wait, so a place that opens up always goes to the next in line.
export const clubMembers = pgTable("club_members", { clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }), studentId: user("student_id"), joinedAt: at("joined_at").notNull().default(sql`clock_timestamp()`) },
  (t) => [primaryKey({ columns: [t.clubId, t.studentId] }), index().on(t.studentId)]);

export const books = pgTable("books", { id: id(), schoolId: school(), title: text("title").notNull(), author: text("author").notNull().default(""), shelf: text("shelf").notNull().default(""), copies: integer("copies").notNull(), createdAt: created() },
  (t) => [index().on(t.schoolId), check("book_copies", sql`${t.copies} > 0`)]);
export const loans = pgTable("loans", {
  id: id(), bookId: uuid("book_id").notNull().references(() => books.id, { onDelete: "cascade" }), studentId: user("student_id"), outOn: date("out_on").notNull(), dueOn: date("due_on").notNull(), returnedOn: date("returned_on"),
  lentBy: uuid("lent_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.studentId), uniqueIndex("one_copy_each").on(t.bookId, t.studentId).where(sql`${t.returnedOn} is null`)]);

// People a family trusts to collect a child. Linked parents are always allowed and are not listed here.
export const collectors = pgTable("collectors", {
  id: id(), studentId: user("student_id"), name: text("name").notNull(), relation: text("relation").notNull(), phone: text("phone").notNull(), addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.studentId)]);
export const pickups = pgTable("pickups", {
  id: id(), studentId: user("student_id"), day: date("day").notNull(), collector: text("collector").notNull(), recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [unique().on(t.studentId, t.day)]);

export const certificates = pgTable("certificates", { id: id(), studentId: user("student_id"), title: text("title").notNull(), reason: text("reason").notNull(), createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created() },
  (t) => [index().on(t.studentId)]);

// Kept apart from schools so that no page loads the picture by accident.
export const crests = pgTable("crests", { schoolId: uuid("school_id").primaryKey().references(() => schools.id, { onDelete: "cascade" }), type: text("type").notNull(), data: bytes("data").notNull(), updatedAt: at("updated_at").notNull().defaultNow() });

// A quiz the class plays together. It keeps its own copy of the questions, so later edits can't change a game.
export const games = pgTable("games", {
  id: id(), classId: klass(), title: text("title").notNull(), questions: jsonb("questions").$type<LiveQuestion[]>().notNull(), seconds: integer("seconds").notNull(),
  phase: text("phase").$type<"lobby" | "ask" | "show" | "over">().notNull().default("lobby"), place: integer("place").notNull().default(-1), askedAt: at("asked_at"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [index().on(t.classId), check("game_phase", sql`${t.phase} in ('lobby','ask','show','over')`)]);
const game = () => uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" });
export const players = pgTable("players", { gameId: game(), studentId: user("student_id") }, (t) => [primaryKey({ columns: [t.gameId, t.studentId] })]);
export const taps = pgTable("taps", { gameId: game(), studentId: user("student_id"), place: integer("place").notNull(), choice: smallint("choice").notNull() },
  (t) => [primaryKey({ columns: [t.gameId, t.studentId, t.place] })]);

// How a child says they feel today. Only their teachers and the office may see it, never classmates or parents.
export const checkins = pgTable("checkins", {
  studentId: user("student_id"), day: date("day").notNull(), mood: smallint("mood").notNull(), note: text("note").notNull().default(""), talk: boolean("talk").notNull().default(false),
  seenBy: uuid("seen_by").references(() => users.id, { onDelete: "set null" }), seenAt: at("seen_at"), createdAt: created(),
}, (t) => [primaryKey({ columns: [t.studentId, t.day] }), index().on(t.day), check("mood_range", sql`${t.mood} between 1 and 4`)]);
