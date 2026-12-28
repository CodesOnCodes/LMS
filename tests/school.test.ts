import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db";
import * as t from "@/db/schema";
import type { Me } from "@/lib/access";
import { feesFor } from "@/lib/fees";
import { gradebook } from "@/lib/grades";

let me: Me;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async (...roles: string[]) => { if (roles.length && !roles.includes(me.role)) throw new Error("NOT_FOUND"); return me; } }));
vi.mock("next/navigation", () => ({ redirect: () => {}, notFound: () => { throw new Error("NOT_FOUND"); } }));
const act = await import("@/app/actions"), school = await import("@/app/school-actions");
const fd = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const k in o) for (const v of [o[k]!].flat()) f.append(k, v); return f; };
const DENIED = { error: "You don't have access to that." };
const P = {} as Record<string, Me>, C = {} as Record<string, string>;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.execute(sql`truncate schools cascade`);
  for (const s of ["a", "b"]) {
    const [x] = await db.insert(t.schools).values({ name: s }).returning();
    for (const role of ["admin", "teacher", "student", "parent"] as const) P[`${s}.${role}`] = (await db.insert(t.users).values({ schoolId: x!.id, role, name: `${s} ${role}`, email: `${role}@${s}.example`, passwordHash: "x" }).returning())[0]!;
    for (const subject of ["Maths", "French"]) {
      const [c] = await db.insert(t.classes).values({ schoolId: x!.id, name: `Grade 5 ${s}`, subject, grade: 5 }).returning();
      C[`${s}.${subject}`] = c!.id;
      await db.insert(t.members).values([P[`${s}.teacher`]!, P[`${s}.student`]!].map((u) => ({ classId: c!.id, userId: u.id })));
    }
    await db.insert(t.guardians).values({ parentId: P[`${s}.parent`]!.id, studentId: P[`${s}.student`]!.id });
  }
});
afterAll(() => pool.end());

it("keeps each tool to the right roles", async () => {
  const { importPeople, addTerm, deleteTerm, addSlot, deleteSlot, addFee, recordPayment, voidPayment, deleteFee, addPoll, managePoll, giveMerit, removeMerit, vote } = school;
  const office = [importPeople, addTerm, deleteTerm, addSlot, deleteSlot, addFee, recordPayment, voidPayment, deleteFee], staff = [addPoll, managePoll, giveMerit, removeMerit];
  for (const [who, fns] of [["a.teacher", [...office, vote]], ["a.student", [...office, ...staff]], ["a.parent", [...office, ...staff, vote]]] as const) {
    me = P[who]!;
    for (const f of fns) await expect(f({}, fd({}))).rejects.toThrow("NOT_FOUND");
  }
});

describe("import", () => {
  const head = "name,email,role,class,child email\n";
  it("adds nothing when any line is wrong", async () => {
    me = P["a.admin"]!;
    const r = await school.importPeople({}, fd({ text: `${head}Good,good@a.example,student,Grade 5 a,\nTaken,teacher@b.example,student,,\nLost,lost@a.example,student,Grade 5 b,\nMum,mum@a.example,parent,,student@b.example` }));
    for (const l of ["Line 3", "Line 4", "Line 5"]) expect(r.error).toContain(l);
    expect(await db.select().from(t.users).where(eq(t.users.email, "good@a.example"))).toEqual([]);
  });
  it("adds people, their classes and their children together", async () => {
    const r = await school.importPeople({}, fd({ text: `${head}Mum,mum@a.example,parent,,kid@a.example|student@a.example\nKid,Kid@a.example,Student,grade 5  A,\nOne,one@a.example,student,Grade 5 a: French,` }));
    expect(r.rows).toHaveLength(4);
    const id = async (e: string) => (await db.select().from(t.users).where(eq(t.users.email, e)))[0]!;
    expect(await id("kid@a.example")).toMatchObject({ mustChangePassword: true, schoolId: me.schoolId });
    expect(await db.select().from(t.members).where(eq(t.members.userId, (await id("kid@a.example")).id))).toHaveLength(2);
    expect((await db.select().from(t.members).where(eq(t.members.userId, (await id("one@a.example")).id))).map((m) => m.classId)).toEqual([C["a.French"]]);
    expect(await db.select().from(t.guardians).where(eq(t.guardians.parentId, (await id("mum@a.example")).id))).toHaveLength(2);
  });
});

it("refuses timetable clashes, and other schools' classes", async () => {
  me = P["a.admin"]!;
  const add = (o: object) => school.addSlot({}, fd({ classId: C["a.Maths"]!, weekday: "1", starts: "09:00", ends: "10:00", room: "R1", ...o }));
  expect((await add({})).ok).toBeTruthy();
  expect((await add({ classId: C["a.French"]!, starts: "09:30", ends: "10:30" })).error).toContain("R1");
  expect((await add({ classId: C["a.French"]!, starts: "09:30", ends: "10:30", room: "R2" })).error).toContain("already has Maths");
  expect((await add({ classId: C["a.French"]!, starts: "10:00", ends: "11:00" })).ok).toBeTruthy(); // back to back is fine
  expect((await add({ starts: "12:00", ends: "11:00" })).error).toBeTruthy();
  expect(await add({ classId: C["b.Maths"]! })).toEqual(DENIED);
  me = P["b.admin"]!;
  expect(await school.deleteSlot({}, fd({ slotId: (await db.select().from(t.slots))[0]!.id }))).toEqual(DENIED);
});

it("refuses overlapping terms and grades only the term asked for", async () => {
  me = P["a.admin"]!;
  expect((await school.addTerm({}, fd({ name: "1", startsOn: "2026-01-01", endsOn: "2026-03-31" }))).ok).toBeTruthy();
  expect((await school.addTerm({}, fd({ name: "2", startsOn: "2026-03-31", endsOn: "2026-06-30" }))).error).toContain("overlap");
  expect((await school.addTerm({}, fd({ name: "2", startsOn: "2026-04-01", endsOn: "2026-06-30" }))).ok).toBeTruthy();
  const kid = P["a.student"]!.id;
  for (const [dueOn, score] of [["2026-03-31", 10], ["2026-04-01", 5]] as const) {
    const [a] = await db.insert(t.assignments).values({ classId: C["a.French"]!, title: "w", instructions: "i", dueOn, maxScore: 10 }).returning();
    await db.insert(t.submissions).values({ assignmentId: a!.id, studentId: kid, body: "", score, gradedAt: new Date() });
  }
  const g = async (startsOn: string, endsOn: string) => (await gradebook(C["a.French"]!, [kid], { startsOn, endsOn })).overall(kid);
  expect([await g("2026-01-01", "2026-03-31"), await g("2026-04-01", "2026-06-30")]).toEqual([100, 50]);
});

describe("fees", () => {
  const kid = () => P["a.student"]!.id;
  it("bills once, and shows a bill only to the office and that child's parents", async () => {
    me = P["a.admin"]!;
    const bill = { who: `student:${kid()}`, title: "Tuition", amount: "100.50", dueOn: "2099-01-01" };
    expect((await school.addFee({}, fd(bill))).ok).toBeTruthy();
    expect((await school.addFee({}, fd(bill))).error).toContain("already");
    expect(await school.addFee({}, fd({ ...bill, who: `student:${P["b.student"]!.id}` }))).toEqual(DENIED);
    expect(await school.addFee({}, fd({ ...bill, who: `class:${C["b.Maths"]}` }))).toEqual(DENIED);
    const sees = async (p: string) => (await feesFor(P[p]!)).length;
    expect(await Promise.all(["a.admin", "a.parent", "a.teacher", "a.student", "b.admin", "b.parent"].map(sees))).toEqual([1, 1, 0, 0, 0, 0]);
  });
  it("never takes more than is owed, even when two people record at once", async () => {
    const feeId = (await db.select().from(t.fees))[0]!.id, pay = (amount: string, more = {}) => school.recordPayment({}, fd({ feeId, amount, method: "Cash", reference: "", paidOn: "2026-01-01", ...more }));
    me = P["b.admin"]!;
    expect(await pay("1")).toEqual(DENIED);
    me = P["a.admin"]!;
    expect((await pay("1", { paidOn: "2099-01-01" })).error).toContain("future");
    const both = await Promise.all([pay("60"), pay("60")]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect((await pay("40.51")).error).toContain("40.50");
    expect((await pay("40.50")).ok).toBeTruthy();
    expect((await feesFor(me))[0]).toMatchObject({ left: 0, state: "Paid" });
    const p = (await db.select().from(t.payments))[0]!;
    me = P["b.admin"]!;
    expect(await school.voidPayment({}, fd({ paymentId: p.id }))).toEqual(DENIED);
    me = P["a.admin"]!;
    expect((await school.voidPayment({}, fd({ paymentId: p.id }))).ok).toBeTruthy();
    expect((await feesFor(me))[0]).toMatchObject({ left: p.amount });
    expect((await school.deleteFee({}, fd({ feeId }))).error).toContain("payments");
  });
});

it("counts one vote each, only from the class, until the poll closes", async () => {
  me = P["b.teacher"]!;
  expect(await school.addPoll({}, fd({ classId: C["a.Maths"]!, question: "q", options: "x\ny" }))).toEqual(DENIED);
  me = P["a.teacher"]!;
  expect((await school.addPoll({}, fd({ classId: C["a.Maths"]!, question: "q", options: "x\nx" }))).error).toBeTruthy();
  await school.addPoll({}, fd({ classId: C["a.Maths"]!, question: "q", options: "x\ny" }));
  const pollId = (await db.select().from(t.polls))[0]!.id, vote = (choice: string) => school.vote({}, fd({ pollId, choice }));
  me = P["b.student"]!;
  expect(await vote("0")).toEqual(DENIED);
  me = P["a.student"]!;
  expect((await vote("2")).error).toBeTruthy();
  await vote("0"); await vote("1");
  expect(await db.select().from(t.votes)).toMatchObject([{ choice: 1 }]);
  me = P["b.teacher"]!;
  expect(await school.managePoll({}, fd({ pollId, do: "delete" }))).toEqual(DENIED);
  me = P["a.teacher"]!;
  await school.managePoll({}, fd({ pollId, do: "close" }));
  me = P["a.student"]!;
  expect((await vote("0")).error).toContain("closed");
});

it("weaves merits only for a teacher's own students, and tells the family", async () => {
  const give = (value = "kindness") => school.giveMerit({}, fd({ studentId: P["a.student"]!.id, value, note: "n" }));
  me = P["b.teacher"]!;
  expect(await give()).toEqual(DENIED);
  me = P["a.teacher"]!;
  expect((await give("constructor")).error).toBeTruthy();
  expect((await give()).ok).toBeTruthy();
  expect((await db.select().from(t.notices).where(eq(t.notices.userId, P["a.parent"]!.id))).some((n) => n.text.includes("kindness"))).toBe(true);
  me = P["b.admin"]!;
  expect(await school.removeMerit({}, fd({ meritId: (await db.select().from(t.merits))[0]!.id }))).toEqual(DENIED);
});

it("adds up a rubric and holds each line to its limit", async () => {
  me = P["a.teacher"]!;
  const base = { classId: C["a.Maths"]!, title: "r", instructions: "i", dueOn: "2099-01-01", maxScore: "99", skill: "", categoryId: "" };
  expect((await act.postAssignment({}, fd({ ...base, rubric: "Method" }))).error).toContain("rubric");
  expect((await act.postAssignment({}, fd({ ...base, rubric: "Method = 4\nAnswer = 6" }))).ok).toBeTruthy();
  const [a] = await db.select().from(t.assignments).where(eq(t.assignments.title, "r"));
  expect(a!.maxScore).toBe(10);
  const [s] = await db.insert(t.submissions).values({ assignmentId: a!.id, studentId: P["a.student"]!.id, body: "" }).returning();
  const mark = (part: string[]) => act.gradeWork({}, fd({ submissionId: s!.id, feedback: "", level: "", part }));
  for (const bad of [["5", "1"], ["3"], ["", "1"], ["1", "1", "1"]]) expect((await mark(bad)).error).toBeTruthy();
  expect((await mark(["3", "6"])).ok).toBeTruthy();
  expect((await db.select().from(t.submissions).where(eq(t.submissions.id, s!.id)))[0]).toMatchObject({ score: 9, points: [3, 6] });
  expect((await act.postAssignment({}, fd({ ...base, assignmentId: a!.id, rubric: "Method = 5\nAnswer = 5" }))).error).toContain("rubric");
});
