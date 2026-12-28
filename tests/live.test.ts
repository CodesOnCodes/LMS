import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db";
import * as t from "@/db/schema";
import type { Me } from "@/lib/access";
import { findGame, viewOf } from "@/lib/live";
import { addDays, today } from "@/lib/dates";

let me: Me;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async (...roles: string[]) => { if (roles.length && !roles.includes(me.role)) throw new Error("NOT_FOUND"); return me; } }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`GO ${to}`); }, notFound: () => { throw new Error("NOT_FOUND"); } }));
const live = await import("@/app/live-actions"), care = await import("@/app/care-actions");
const fd = (o: Record<string, string | File>) => { const f = new FormData(); for (const k in o) f.set(k, o[k]!); return f; };
const DENIED = { error: "You don't have access to that." };
const P = {} as Record<string, Me>, C = {} as Record<string, string>;
beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.execute(sql`truncate schools cascade`);
  for (const s of ["a", "b"]) {
    const [x] = await db.insert(t.schools).values({ name: s }).returning();
    // "parent2" and "student2" are a second family in the same class. "teacher2" teaches no one.
    for (const n of ["admin", "teacher", "teacher2", "student", "student2", "parent", "parent2"]) P[`${s}.${n}`] = (await db.insert(t.users).values({ schoolId: x!.id, role: n.replace("2", "") as Me["role"], name: `${s} ${n}`, email: `${n}@${s}.example`, passwordHash: "x" }).returning())[0]!;
    const [c] = await db.insert(t.classes).values({ schoolId: x!.id, name: "g", subject: "Maths", grade: 5 }).returning();
    C[s] = c!.id;
    await db.insert(t.members).values(["teacher", "student", "student2"].map((n) => ({ classId: c!.id, userId: P[`${s}.${n}`]!.id })));
    await db.insert(t.guardians).values(["", "2"].map((n) => ({ parentId: P[`${s}.parent${n}`]!.id, studentId: P[`${s}.student${n}`]!.id })));
  }
});
afterAll(() => pool.end());
const kid = (n = "a.student") => P[n]!.id, told = async (p: string) => (await db.select().from(t.notices).where(eq(t.notices.userId, P[p]!.id))).map((n) => n.text);

it("keeps each tool to the right roles", async () => {
  const staff = [live.startLive, care.settleCheckin], office = [care.saveSchool, care.removeCrest, care.copyCourse];
  for (const [who, fns] of [["a.student", [...staff, ...office]], ["a.parent", [...staff, ...office, care.checkIn]], ["a.teacher", [...office, care.checkIn]], ["a.admin", [care.checkIn]]] as const) {
    me = P[who]!;
    for (const x of fns) await expect(x({}, fd({}))).rejects.toThrow("NOT_FOUND");
  }
  me = P["a.student"]!; await expect(live.stepLive("x", 0, "ask")).rejects.toThrow(); await expect(live.endLive("x")).rejects.toThrow();
  me = P["a.teacher"]!; await expect(live.tapLive("x", 0, 0)).rejects.toThrow();
});

describe("live quiz", () => {
  let quizId = "", id = "";
  const as = (who: string) => { me = P[who]!; }, game = async () => (await db.select().from(t.games).where(eq(t.games.id, id)))[0]!, view = async (who: string) => viewOf(P[who]!, await game());
  it("won't show the answers of a quiz that still counts", async () => {
    quizId = (await db.insert(t.quizzes).values({ classId: C.a!, title: "q", dueOn: addDays(today(), 3), published: true }).returning())[0]!.id;
    as("b.teacher"); expect(await live.startLive({}, fd({ quizId, seconds: "30" }))).toEqual(DENIED);
    as("a.teacher2"); expect(await live.startLive({}, fd({ quizId, seconds: "30" }))).toEqual(DENIED);
    as("a.teacher"); expect((await live.startLive({}, fd({ quizId, seconds: "30" }))).error).toContain("still open for marks");
    await db.update(t.quizzes).set({ published: false }).where(eq(t.quizzes.id, quizId));
    expect((await live.startLive({}, fd({ quizId, seconds: "30" }))).error).toContain("Add at least one question");
    for (const [i, right] of ["1", "0", "0"].entries()) await db.insert(t.questions).values({ quizId, kind: "choice", prompt: `p${i}`, options: ["x", "y"], right: [right], points: 1, createdAt: new Date(i) });
    const go = await live.startLive({}, fd({ quizId, seconds: "30" })).catch((e: Error) => e.message);
    id = String(go).replace("GO /live/", "");
    expect((await game()).questions.map((q) => q.right)).toEqual([1, 0, 0]);
  });
  it("is closed to everyone outside the class", async () => {
    for (const who of ["b.teacher", "b.student", "b.admin", "a.parent", "a.teacher2"]) expect(await findGame(P[who]!, id)).toBeNull();
    as("b.student"); expect(await live.tapLive(id, 0, 1)).toEqual(DENIED);
    as("b.teacher"); expect(await live.stepLive(id, -1, "lobby")).toEqual(DENIED); expect(await live.endLive(id)).toEqual(DENIED);
  });
  it("hides the right answer until the question closes, and counts one tap each", async () => {
    for (const s of ["a.student", "a.student2"]) { as(s); await live.joinLive(id); await live.joinLive(id); expect((await live.tapLive(id, -1, 0)).error).toBeTruthy(); }
    as("a.teacher"); await Promise.all([live.stepLive(id, -1, "lobby"), live.stepLive(id, -1, "lobby")]);
    expect(await game()).toMatchObject({ phase: "ask", place: 0 });
    as("a.student"); expect((await live.tapLive(id, 0, 9)).error).toBeTruthy(); await live.tapLive(id, 0, 1); await live.tapLive(id, 0, 0);
    const v = await view("a.student");
    expect(v).toMatchObject({ phase: "ask", mine: 1, score: 0 }); expect(JSON.stringify(v)).not.toContain("right");
    const seen = await view("a.teacher"); expect(seen.answered).toBe(1); expect([seen.right, seen.counts]).toEqual([undefined, undefined]);
    as("a.student2"); await live.tapLive(id, 0, 0); // the last answer closes the question
    expect(await view("a.student2")).toMatchObject({ phase: "show", right: 1, mine: 0, score: 0 });
    expect((await view("a.student"))).toMatchObject({ score: 1 }); expect((await view("a.student")).names).toBeUndefined();
    expect((await view("a.teacher")).counts).toEqual([1, 1]);
  });
  it("refuses late taps, and leaves out a question cut short", async () => {
    as("a.teacher"); await live.stepLive(id, 0, "show");
    await db.update(t.games).set({ askedAt: new Date(Date.now() - 31_000) }).where(eq(t.games.id, id));
    as("a.student"); expect((await live.tapLive(id, 1, 0)).error).toContain("Time is up");
    as("a.teacher"); await live.stepLive(id, 1, "show"); expect(await game()).toMatchObject({ phase: "ask", place: 2 });
    as("a.student"); await live.tapLive(id, 2, 0);
    as("a.teacher"); await live.endLive(id);
    const v = await view("a.teacher"); expect(v).toMatchObject({ phase: "over", place: 1, share: 50, again: ["p0"] }); expect(v.podium).toEqual([{ rank: 1, score: 1, names: ["a student"] }]);
    const kid = await view("a.student2"); expect(kid.score).toBe(0); expect(kid.podium).toBeUndefined();
    expect(await db.select().from(t.attempts)).toHaveLength(0); // never touches grades
  });
});

describe("check-ins", () => {
  const say = (o: object) => care.checkIn({}, fd({ mood: "2", note: "", ...o })), row = async () => (await db.select().from(t.checkins))[0]!;
  it("tells only the child's own teachers and office, once, without saying what the child wrote", async () => {
    me = P["a.student"]!; await say({}); expect((await told("a.teacher")).filter((x) => x.includes("talk to an adult"))).toHaveLength(0);
    await Promise.all([say({ talk: "yes", note: "secret" }), say({ talk: "yes", note: "secret" })]);
    for (const who of ["a.teacher", "a.admin"]) { const m = (await told(who)).filter((x) => x.includes("talk to an adult")); expect(m).toHaveLength(1); expect(m[0]).not.toContain("secret"); }
    for (const who of ["a.parent", "a.student2", "a.teacher2", "b.teacher", "b.admin"]) expect((await told(who)).filter((x) => x.includes("talk to an adult"))).toHaveLength(0);
    await say({}); expect((await row()).talk).toBe(true); // a request can't vanish before an adult has seen it
  });
  it("lets only that child's adults mark it as answered", async () => {
    const done = () => care.settleCheckin({}, fd({ studentId: kid(), day: today() }));
    for (const who of ["b.teacher", "b.admin", "a.teacher2"]) { me = P[who]!; expect(await done()).toEqual(DENIED); }
    me = P["a.teacher"]!; expect((await done()).ok).toBeTruthy(); expect((await row()).seenBy).toBe(me.id);
    me = P["a.student"]!; await say({ talk: "yes" }); expect((await row()).seenAt).toBeNull();
    expect((await told("a.teacher")).filter((x) => x.includes("talk to an adult"))).toHaveLength(2);
  });
});

it("changes only the admin's own school, and accepts only real pictures", async () => {
  me = P["a.admin"]!;
  const save = (o: Record<string, string | File> = {}) => care.saveSchool({}, fd({ name: "A", motto: "", dye: "volta", ...o })), png = new File([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])], "c.png");
  expect((await save({ dye: "red;}" })).error).toBeTruthy();
  expect((await save({ crest: new File(["<svg onload=alert(1)>"], "c.png", { type: "image/png" }) })).error).toContain("PNG");
  expect((await save({ crest: new File([Buffer.alloc(2 ** 20 + 1)], "c.png") })).error).toContain("1 MB");
  await save({ crest: png }); await save({ crest: png });
  expect(await db.select({ type: t.crests.type, s: t.crests.schoolId }).from(t.crests)).toEqual([{ type: "image/png", s: me.schoolId }]);
  expect((await db.select().from(t.schools).where(eq(t.schools.id, P["b.admin"]!.schoolId)))[0]!.dye).toBe("plum");
  me = P["b.admin"]!; await care.removeCrest({}, fd({})); expect(await db.select().from(t.crests)).toHaveLength(1);
});

it("copies a course's teaching, and nothing about its students", async () => {
  const classId = C.a!, [cat] = await db.insert(t.categories).values({ classId, name: "Tests", weight: 5 }).returning(), [mod] = await db.insert(t.modules).values({ classId, title: "U" }).returning();
  const [les] = await db.insert(t.lessons).values({ classId, moduleId: mod!.id, title: "L", body: "b" }).returning(), [as] = await db.insert(t.assignments).values({ classId, categoryId: cat!.id, title: "A", instructions: "i", dueOn: "2026-01-01", maxScore: 5 }).returning();
  const [sub] = await db.insert(t.submissions).values({ assignmentId: as!.id, studentId: kid(), body: "mine" }).returning();
  for (const [name, x] of [["lesson.pdf", { lessonId: les!.id }], ["child.pdf", { submissionId: sub!.id }]] as const) { const [f] = await db.insert(t.files).values({ classId, name, size: 2, ...x }).returning(); await db.insert(t.fileData).values({ fileId: f!.id, data: Buffer.from("hi") }); }
  await db.update(t.quizzes).set({ published: true }).where(eq(t.quizzes.classId, classId));
  const copy = () => care.copyCourse({}, fd({ classId, name: "New", grade: "6", weeks: "52" }));
  me = P["b.admin"]!; expect(await copy()).toEqual(DENIED);
  me = P["a.admin"]!; const to = String(await copy().catch((e: Error) => e.message)).replace("GO /classes/", "");
  const of = async <T,>(q: Promise<T[]>) => q, [l2] = await db.select().from(t.lessons).where(eq(t.lessons.classId, to)), [m2] = await db.select().from(t.modules).where(eq(t.modules.classId, to)), [c2] = await db.select().from(t.categories).where(eq(t.categories.classId, to)), [a2] = await db.select().from(t.assignments).where(eq(t.assignments.classId, to)), [q2] = await db.select().from(t.quizzes).where(eq(t.quizzes.classId, to));
  expect(l2!.moduleId).toBe(m2!.id); expect(a2).toMatchObject({ categoryId: c2!.id, dueOn: "2026-12-31" }); expect(q2!.published).toBe(false);
  expect(await of(db.select().from(t.questions).where(eq(t.questions.quizId, q2!.id)))).toHaveLength(3);
  const fs = await db.select().from(t.files).where(eq(t.files.classId, to)); expect(fs.map((f) => [f.name, f.lessonId])).toEqual([["lesson.pdf", l2!.id]]);
  expect((await db.select().from(t.fileData).where(eq(t.fileData.fileId, fs[0]!.id)))[0]!.data.toString()).toBe("hi");
  expect(await db.select().from(t.members).where(eq(t.members.classId, to))).toHaveLength(0);
  expect(await db.select().from(t.submissions).where(eq(t.submissions.assignmentId, a2!.id))).toHaveLength(0);
});
