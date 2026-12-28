import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db";
import * as t from "@/db/schema";
import { findClass, findStudent, levelsFor, type Me } from "@/lib/access";
import { newCheck } from "@/lib/check";
import { contacts } from "@/lib/contacts";
import { findFile } from "@/lib/files";
import { gradebook } from "@/lib/grades";

let me: Me;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({
  requireUser: async (...roles: string[]) => { if (roles.length && !roles.includes(me.role)) throw new Error("NOT_FOUND"); return me; },
  currentUser: async () => me, startSession: async () => {}, endSession: async () => {},
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`GO ${to}`); }, notFound: () => { throw new Error("NOT_FOUND"); } }));
const act = await import("@/app/actions"), course = await import("@/app/course-actions");
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const k in o) f.set(k, o[k]!); return f; };
const DENIED = { error: "You don't have access to that." };
const P = {} as Record<string, Me>, C = {} as Record<string, string>;
let work = "";

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.execute(sql`truncate schools cascade`);
  for (const s of ["a", "b"]) {
    const [school] = await db.insert(t.schools).values({ name: s }).returning();
    for (const role of ["admin", "teacher", "student", "parent"] as const) {
      const [u] = await db.insert(t.users).values({ schoolId: school!.id, role, name: `${s} ${role}`, email: `${role}@${s}.example`, passwordHash: "x" }).returning();
      P[`${s}.${role}`] = u!;
    }
    const [c] = await db.insert(t.classes).values({ schoolId: school!.id, name: s, subject: "Maths", grade: 5 }).returning();
    C[s] = c!.id;
    await db.insert(t.members).values([{ classId: c!.id, userId: P[`${s}.teacher`]!.id }, { classId: c!.id, userId: P[`${s}.student`]!.id }]);
    await db.insert(t.guardians).values({ parentId: P[`${s}.parent`]!.id, studentId: P[`${s}.student`]!.id });
  }
  // Same school as "a", but in no class.
  const [u] = await db.insert(t.users).values({ schoolId: P["a.admin"]!.schoolId, role: "student", name: "loner", email: "loner@a.example", passwordHash: "x" }).returning();
  P["a.loner"] = u!;
  const [w] = await db.insert(t.assignments).values({ classId: C.a!, title: "w", instructions: "i", skill: "angles", dueOn: "2099-01-01", maxScore: 10 }).returning();
  work = w!.id;
});
afterAll(() => pool.end());

describe("who can see what", () => {
  it("lets people reach only their own classes", async () => {
    for (const r of ["admin", "teacher", "student"]) expect(await findClass(P[`a.${r}`]!, C.a!)).toBeTruthy();
    for (const p of ["b.admin", "b.teacher", "b.student", "a.parent", "a.loner"]) expect(await findClass(P[p]!, C.a!)).toBeNull();
  });
  it("lets people reach only children they are responsible for", async () => {
    const kid = P["a.student"]!.id, loner = P["a.loner"]!.id;
    for (const p of ["a.admin", "a.teacher", "a.parent", "a.student"]) expect(await findStudent(P[p]!, kid)).toBeTruthy();
    for (const p of ["b.admin", "b.teacher", "b.parent", "b.student", "a.loner"]) expect(await findStudent(P[p]!, kid)).toBeNull();
    for (const p of ["a.teacher", "a.parent"]) expect(await findStudent(P[p]!, loner)).toBeNull();
  });
  it("treats a malformed id as missing", async () => {
    expect(await findClass(P["a.admin"]!, "x")).toBeNull();
    expect(await findStudent(P["a.admin"]!, "x")).toBeNull();
  });
});

describe("who can change what", () => {
  it("refuses staff from another school", async () => {
    const kid = P["a.student"]!.id;
    me = P["b.teacher"]!;
    expect(await act.postLesson({}, fd({ classId: C.a!, title: "x", body: "x" }))).toEqual(DENIED);
    expect(await act.postAnnouncement({}, fd({ classId: C.a!, title: "x", body: "x" }))).toEqual(DENIED);
    expect(await act.recordEvidence({}, fd({ studentId: kid, skill: "angles", level: "0", note: "x" }))).toEqual(DENIED);
    expect(await act.saveReport({}, fd({ classId: C.a!, studentId: kid, body: "x" }))).toEqual(DENIED);
    expect(await act.saveReport({}, fd({ classId: C.b!, studentId: kid, body: "x" }))).toEqual(DENIED);
    expect(await act.saveAttendance({}, fd({ classId: C.a!, day: "2026-01-05" }))).toEqual(DENIED);
    me = P["b.admin"]!;
    expect(await act.resetPassword({}, fd({ userId: kid }))).toEqual(DENIED);
    expect(await act.setActive({}, fd({ userId: kid, active: "no" }))).toEqual(DENIED);
    expect(await act.setMember({}, fd({ classId: C.b!, userId: kid, member: "yes" }))).toEqual(DENIED);
    expect(await act.setGuardian({}, fd({ parentId: P["b.parent"]!.id, studentId: kid, link: "yes" }))).toEqual(DENIED);
  });
  it("keeps staff actions from students and parents", async () => {
    for (const p of ["a.student", "a.parent"]) {
      me = P[p]!;
      for (const f of [act.postLesson, act.postAssignment, act.gradeWork, act.saveReport, act.recordEvidence, act.saveAttendance, act.addPerson, act.setMember, act.resetPassword])
        await expect(f({}, fd({}))).rejects.toThrow("NOT_FOUND");
    }
  });
  it("lets only administrators write to the whole school", async () => {
    me = P["a.teacher"]!;
    expect(await act.postAnnouncement({}, fd({ classId: "", title: "x", body: "x" }))).toEqual(DENIED);
  });
  it("refuses links that could run code", async () => {
    me = P["a.teacher"]!;
    expect((await act.postLesson({}, fd({ classId: C.a!, title: "x", body: "x", link: "javascript:alert(1)" }))).error).toBeTruthy();
  });
});

describe("work", () => {
  it("goes from hand-in to mark to gap map, then locks", async () => {
    me = P["b.student"]!;
    expect(await act.submitWork({}, fd({ assignmentId: work, body: "x" }))).toEqual(DENIED);
    me = P["a.student"]!;
    expect((await act.submitWork({}, fd({ assignmentId: work, body: "one" }))).ok).toBeTruthy();
    expect((await act.submitWork({}, fd({ assignmentId: work, body: "two" }))).ok).toBeTruthy();
    const all = await db.select().from(t.submissions);
    expect(all.map((s) => s.body)).toEqual(["two"]);
    const mark = { submissionId: all[0]!.id, feedback: "", level: "1" };
    me = P["b.teacher"]!;
    expect(await act.gradeWork({}, fd({ ...mark, score: "5" }))).toEqual(DENIED);
    me = P["a.teacher"]!;
    expect((await act.gradeWork({}, fd({ ...mark, score: "11" }))).error).toContain("10");
    expect((await act.gradeWork({}, fd({ ...mark, score: "5" }))).ok).toBeTruthy();
    expect((await levelsFor([me.id, P["a.student"]!.id])).get(P["a.student"]!.id)).toEqual({ angles: 1 });
    me = P["a.student"]!;
    expect((await act.submitWork({}, fd({ assignmentId: work, body: "three" }))).error).toContain("marked");
  });
  it("counts a double tap in the gap check once, and only for its owner", async () => {
    const [c] = await db.insert(t.checks).values({ studentId: P["a.student"]!.id, state: newCheck() }).returning();
    const tap = () => act.answerCheck({}, fd({ checkId: c!.id, asked: "0", choice: "1" }));
    me = P["a.loner"]!;
    expect(await tap()).toEqual(DENIED);
    me = P["a.student"]!;
    await Promise.all([tap(), tap()]);
    expect((await db.select().from(t.checks).where(eq(t.checks.id, c!.id)))[0]!.state.asked).toBe(1);
  });
});

describe("messages", () => {
  const names = async (p: string) => (await contacts(P[p]!)).map((c) => c.name).sort();
  it("lets children write only to their own teachers", async () => {
    expect(await names("a.student")).toEqual(["a teacher"]);
    expect(await names("a.loner")).toEqual([]);
    expect(await names("a.parent")).toEqual(["a admin", "a teacher"]);
    expect(await names("a.teacher")).toEqual(["a admin", "a parent", "a student"]);
  });
  it("refuses messages outside those contacts", async () => {
    me = P["a.student"]!;
    for (const p of ["a.loner", "a.parent", "b.teacher"]) expect((await course.sendMessage({}, fd({ to: P[p]!.id, body: "hi" }))).error).toBeTruthy();
    expect((await course.sendMessage({}, fd({ to: P["a.teacher"]!.id, body: "hi" }))).ok).toBeTruthy();
    me = P["a.teacher"]!;
    expect((await course.sendMessage({}, fd({ to: P["a.student"]!.id, body: "hello" }))).ok).toBeTruthy();
    expect(await db.select().from(t.conversations)).toHaveLength(1);
  });
});

it("gives 0 for missing work only once it is overdue, and never overwrites", async () => {
  const [late] = await db.insert(t.assignments).values({ classId: C.a!, title: "z", instructions: "i", dueOn: "2020-01-01", maxScore: 10 }).returning();
  me = P["b.teacher"]!;
  expect(await act.zeroMissing({}, fd({ assignmentId: late!.id }))).toEqual(DENIED);
  me = P["a.teacher"]!;
  expect((await act.zeroMissing({}, fd({ assignmentId: work }))).error).toContain("overdue");
  const mine = () => db.select().from(t.submissions).where(eq(t.submissions.assignmentId, late!.id));
  expect((await act.zeroMissing({}, fd({ assignmentId: late!.id }))).ok).toBeTruthy();
  expect(await mine()).toMatchObject([{ score: 0, submittedAt: null }]);
  await act.gradeWork({}, fd({ submissionId: (await mine())[0]!.id, score: "7", feedback: "", level: "" }));
  await act.zeroMissing({}, fd({ assignmentId: late!.id }));
  expect(await mine()).toMatchObject([{ score: 7 }]);
});

describe("files", () => {
  it("shows handed-in files only to the student and staff", async () => {
    await db.insert(t.members).values({ classId: C.a!, userId: P["a.loner"]!.id });
    const [w] = await db.insert(t.assignments).values({ classId: C.a!, title: "f", instructions: "i", dueOn: "2099-01-01", maxScore: 10 }).returning();
    const form = fd({ assignmentId: w!.id, body: "" });
    form.set("file", new File(["secret"], "../my work.pdf"));
    me = P["a.student"]!;
    expect((await act.submitWork({}, form)).ok).toBeTruthy();
    const [f] = await db.select().from(t.files);
    expect(f!.name).not.toContain("/");
    for (const p of ["a.student", "a.teacher", "a.admin"]) expect(await findFile(P[p]!, f!.id)).toBeTruthy();
    for (const p of ["a.loner", "a.parent", "b.teacher", "b.admin"]) expect(await findFile(P[p]!, f!.id)).toBeNull();
    await db.delete(t.members).where(eq(t.members.userId, P["a.loner"]!.id));
  });
});

describe("quizzes", () => {
  it("runs from draft to final mark", async () => {
    const today = new Date().toISOString().slice(0, 10), base = { title: "q", instructions: "", minutes: "", categoryId: "" };
    me = P["a.teacher"]!;
    await expect(course.createQuiz({}, fd({ ...base, classId: C.a!, dueOn: today, tries: "1" }))).rejects.toThrow("GO /quizzes/");
    expect(await course.createQuiz({}, fd({ ...base, classId: C.b!, dueOn: today, tries: "1" }))).toEqual(DENIED);
    const quizId = (await db.select().from(t.quizzes))[0]!.id, add = (o: Record<string, string>) => course.addQuestion({}, fd({ quizId, points: "2", prompt: "p", ...o }));
    expect((await course.publishQuiz({}, fd({ quizId, publish: "yes" }))).error).toContain("question");
    expect((await add({ kind: "choice", options: "a\nb" })).error).toContain("*");
    expect((await add({ kind: "choice", options: "a\n*b" })).ok).toBeTruthy();
    expect((await add({ kind: "written" })).ok).toBeTruthy();
    me = P["a.student"]!;
    expect(await course.startQuiz({}, fd({ quizId }))).toEqual(DENIED); // still a draft
    me = P["a.teacher"]!;
    expect((await course.publishQuiz({}, fd({ quizId, publish: "yes" }))).ok).toBeTruthy();
    expect((await add({ kind: "written" })).error).toContain("Unpublish");
    me = P["b.student"]!;
    expect(await course.startQuiz({}, fd({ quizId }))).toEqual(DENIED);
    me = P["a.student"]!;
    await Promise.all([course.startQuiz({}, fd({ quizId })), course.startQuiz({}, fd({ quizId }))]);
    const all = await db.select().from(t.attempts);
    expect(all).toHaveLength(1);
    const qs = await db.select().from(t.questions).orderBy(t.questions.createdAt), given = { [qs[0]!.id]: ["1"], [qs[1]!.id]: ["because"] };
    me = P["b.student"]!;
    expect((await course.submitQuiz(all[0]!.id, given)).error).toBeTruthy();
    me = P["a.student"]!;
    expect(await course.submitQuiz(all[0]!.id, given)).toEqual({});
    expect((await db.select().from(t.attempts))[0]).toMatchObject({ score: null, marks: { [qs[0]!.id]: 2, [qs[1]!.id]: null } });
    expect((await course.saveAnswers(all[0]!.id, {})).error).toBeTruthy();
    expect((await course.startQuiz({}, fd({ quizId }))).error).toContain("tries");
    const mark = (points: string) => course.markWritten({}, fd({ attemptId: all[0]!.id, questionId: qs[1]!.id, points }));
    me = P["b.teacher"]!;
    expect(await mark("1")).toEqual(DENIED);
    me = P["a.teacher"]!;
    expect((await mark("3")).error).toBeTruthy();
    expect((await mark("1")).ok).toBeTruthy();
    expect((await gradebook(C.a!, [P["a.student"]!.id])).scores.get(P["a.student"]!.id)!.get(quizId)).toBe(3);
    expect((await course.publishQuiz({}, fd({ quizId, publish: "no" }))).error).toContain("started");
  });
  it("keeps saved answers when time runs out and ignores later ones", async () => {
    const [q] = await db.insert(t.quizzes).values({ classId: C.a!, title: "t", dueOn: "2099-01-01", minutes: 1, published: true }).returning();
    const [x] = await db.insert(t.questions).values({ quizId: q!.id, kind: "short", prompt: "p", options: [], right: ["Yes"], points: 1 }).returning();
    const [a] = await db.insert(t.attempts).values({ quizId: q!.id, studentId: P["a.student"]!.id, answers: { [x!.id]: [" yes "] }, startedAt: new Date(Date.now() - 5 * 60_000) }).returning();
    me = P["a.student"]!;
    await course.submitQuiz(a!.id, { [x!.id]: ["no"] });
    expect((await db.select().from(t.attempts).where(eq(t.attempts.id, a!.id)))[0]).toMatchObject({ score: 1, answers: { [x!.id]: [" yes "] } });
  });
});

it("keeps other schools out of every course tool", async () => {
  const [m] = await db.insert(t.modules).values({ classId: C.a!, title: "m" }).returning(), [topic] = await db.insert(t.topics).values({ classId: C.a!, title: "t", body: "b", createdBy: P["a.teacher"]!.id }).returning();
  const [e] = await db.insert(t.events).values({ schoolId: P["a.admin"]!.schoolId, title: "e", day: "2099-01-01" }).returning(), [l] = await db.insert(t.lessons).values({ classId: C.a!, title: "l", body: "b" }).returning();
  me = P["b.teacher"]!;
  expect(await course.saveAbout({}, fd({ classId: C.a!, about: "x" }))).toEqual(DENIED);
  expect(await course.addModule({}, fd({ classId: C.a!, title: "x" }))).toEqual(DENIED);
  expect(await course.deleteModule({}, fd({ moduleId: m!.id }))).toEqual(DENIED);
  expect(await course.addCategory({}, fd({ classId: C.a!, name: "x", weight: "1" }))).toEqual(DENIED);
  expect(await course.startTopic({}, fd({ classId: C.a!, title: "x", body: "x" }))).toEqual(DENIED);
  expect(await course.reply({}, fd({ topicId: topic!.id, body: "x" }))).toEqual(DENIED);
  expect(await course.moderate({}, fd({ topicId: topic!.id, do: "remove" }))).toEqual(DENIED);
  expect(await course.deleteEvent({}, fd({ eventId: e!.id }))).toEqual(DENIED);
  expect(await act.deleteAssignment({}, fd({ assignmentId: work }))).toEqual(DENIED);
  // Their own class, but another school's unit or lesson.
  expect(await act.postLesson({}, fd({ classId: C.b!, moduleId: m!.id, title: "x", body: "x" }))).toEqual(DENIED);
  expect(await act.postLesson({}, fd({ classId: C.b!, lessonId: l!.id, title: "x", body: "x" }))).toEqual(DENIED);
  me = P["a.teacher"]!;
  expect(await course.deleteEvent({}, fd({ eventId: e!.id }))).toEqual(DENIED); // whole-school events belong to administrators
});
