import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db";
import * as t from "@/db/schema";
import { findClass, findStudent, levelsFor, type Me } from "@/lib/access";
import { newCheck } from "@/lib/check";

let me: Me;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({
  requireUser: async (...roles: string[]) => { if (roles.length && !roles.includes(me.role)) throw new Error("NOT_FOUND"); return me; },
  currentUser: async () => me, startSession: async () => {}, endSession: async () => {},
}));
const act = await import("@/app/actions");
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
