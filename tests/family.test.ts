import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db";
import * as t from "@/db/schema";
import type { Me } from "@/lib/access";
import { findFile } from "@/lib/files";
import { slipsForParent, slipsForStaff } from "@/lib/slips";
import { watchList } from "@/lib/watch";

let me: Me;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async (...roles: string[]) => { if (roles.length && !roles.includes(me.role)) throw new Error("NOT_FOUND"); return me; } }));
vi.mock("next/navigation", () => ({ redirect: () => {}, notFound: () => { throw new Error("NOT_FOUND"); } }));
const act = await import("@/app/actions"), family = await import("@/app/family-actions");
const fd = (o: Record<string, string | File>) => { const f = new FormData(); for (const k in o) f.set(k, o[k]!); return f; };
const DENIED = { error: "You don't have access to that." };
const P = {} as Record<string, Me>, C = {} as Record<string, string>, soon = "2099-01-05";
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
  const f = family;
  for (const [who, fns] of [
    ["a.student", [f.sendSlip, f.signSlip, f.remindSlip, f.deleteSlip, f.offerTimes, f.bookMeeting, f.cancelMeeting, f.reportAbsence, f.withdrawAbsence]],
    ["a.parent", [f.sendSlip, f.remindSlip, f.deleteSlip, f.offerTimes, f.addPiece, f.removePiece]],
    ["a.teacher", [f.signSlip, f.bookMeeting, f.reportAbsence, f.withdrawAbsence, f.addPiece, f.removePiece]],
  ] as const) { me = P[who]!; for (const x of fns) await expect(x({}, fd({}))).rejects.toThrow("NOT_FOUND"); }
});

describe("permission slips", () => {
  const slip = (o = {}) => family.sendSlip({}, fd({ classId: C.a!, title: "Trip", details: "d", dueOn: soon, ...o }));
  const sign = (slipId: string, studentId: string, agreed = "yes") => family.signSlip({}, fd({ slipId, studentId, agreed, note: "", signedName: "Me" }));
  it("sends only to the class, or to the school by an administrator", async () => {
    me = P["b.teacher"]!; expect(await slip()).toEqual(DENIED);
    me = P["a.teacher"]!; expect(await slip({ classId: "" })).toEqual(DENIED);
    expect((await slip({ dueOn: "2020-01-01" })).error).toContain("past");
    expect((await slip()).ok).toBeTruthy();
    expect(await Promise.all(["a.parent", "a.parent2", "b.parent"].map(async (p) => (await slipsForParent(P[p]!)).length))).toEqual([1, 1, 0]);
    expect(await Promise.all(["a.admin", "a.teacher", "a.teacher2", "b.admin"].map(async (p) => (await slipsForStaff(P[p]!)).length))).toEqual([1, 1, 0, 0]);
  });
  it("lets a parent sign for their own child, and change it until the last day", async () => {
    const [s] = await db.select().from(t.slips);
    me = P["b.parent"]!; expect(await sign(s!.id, kid("b.student"))).toEqual(DENIED);
    me = P["a.parent"]!; expect(await sign(s!.id, kid("a.student2"))).toEqual(DENIED);
    expect((await sign(s!.id, kid())).ok).toBeTruthy();
    expect((await sign(s!.id, kid(), "no")).ok).toBeTruthy();
    expect(await db.select().from(t.slipAnswers)).toMatchObject([{ agreed: false, signedBy: me.id }]);
    me = P["a.teacher"]!;
    await family.remindSlip({}, fd({ slipId: s!.id }));
    expect([(await told("a.parent")).length, (await told("a.parent2")).length]).toEqual([1, 2]); // only the one still waiting
    expect((await family.deleteSlip({}, fd({ slipId: s!.id }))).error).toContain("answered");
    me = P["b.admin"]!; expect(await family.deleteSlip({}, fd({ slipId: s!.id }))).toEqual(DENIED);
    await db.update(t.slips).set({ dueOn: "2020-01-01" });
    me = P["a.parent"]!; expect((await sign(s!.id, kid())).error).toContain("passed");
  });
});

describe("meetings", () => {
  const offer = (o = {}) => family.offerTimes({}, fd({ day: soon, from: "17:00", to: "17:30", each: "10", place: "", ...o }));
  const at = async (starts: string) => (await db.select().from(t.meetings).where(eq(t.meetings.starts, starts)))[0]!;
  const book = async (starts: string, s = "a.student") => family.bookMeeting({}, fd({ meetingId: (await at(starts)).id, studentId: kid(s) }));
  it("opens times once, for the teacher's own school", async () => {
    me = P["a.teacher"]!; expect((await offer()).ok).toContain("3");
    expect((await offer({ from: "17:20", to: "18:00" })).error).toContain("already");
    expect((await offer({ day: "2020-01-01" })).error).toContain("passed");
    me = P["a.admin"]!; expect(await offer({ teacherId: P["b.teacher"]!.id })).toEqual(DENIED);
    expect(await offer({ teacherId: P["a.parent"]!.id })).toEqual(DENIED);
    expect((await offer({ teacherId: P["a.teacher2"]!.id, from: "19:00", to: "19:10" })).ok).toBeTruthy();
  });
  it("never double-books a time, and allows one time per child and teacher", async () => {
    me = P["b.parent"]!; expect(await book("17:00", "b.student")).toEqual(DENIED);
    me = P["a.parent"]!; expect(await book("17:00", "a.student2")).toEqual(DENIED);
    expect(await book("19:00")).toEqual(DENIED); // not this child's teacher
    const m = (await at("17:00")).id, go = (p: string, s: string) => { me = P[p]!; return family.bookMeeting({}, fd({ meetingId: m, studentId: kid(s) })); };
    const both = await Promise.all([go("a.parent", "a.student"), go("a.parent2", "a.student2")]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    const won = (await at("17:00")).parentId === P["a.parent"]!.id ? ["a.parent", "a.student"] : ["a.parent2", "a.student2"];
    me = P[won[0]!]!; expect((await book("17:10", won[1])).error).toContain("already");
    const lost = won[0] === "a.parent" ? "a.parent2" : "a.parent";
    me = P[lost]!; expect(await family.cancelMeeting({}, fd({ meetingId: m }))).toEqual(DENIED);
    me = P["b.admin"]!; expect(await family.cancelMeeting({}, fd({ meetingId: m }))).toEqual(DENIED);
    me = P["a.teacher"]!; expect((await family.cancelMeeting({}, fd({ meetingId: m }))).ok).toContain("cancelled");
    expect(await at("17:00")).toMatchObject({ parentId: null, studentId: null });
    expect((await told(won[0]!)).at(-1)).toContain("cancelled");
  });
});

it("passes absence notes to the child's teachers only", async () => {
  const report = (o = {}) => family.reportAbsence({}, fd({ studentId: kid(), startsOn: soon, endsOn: soon, reason: "r", ...o }));
  me = P["a.parent2"]!; expect(await report()).toEqual(DENIED);
  me = P["a.parent"]!; expect((await report({ endsOn: "2099-01-01" })).error).toBeTruthy();
  expect((await report()).ok).toBeTruthy();
  expect((await told("a.teacher")).some((x) => x.includes("will be away"))).toBe(true);
  expect((await told("a.teacher2")).some((x) => x.includes("will be away"))).toBe(false);
  const absenceId = (await db.select().from(t.absences))[0]!.id;
  me = P["a.parent2"]!; expect(await family.withdrawAbsence({}, fd({ absenceId }))).toEqual(DENIED);
  me = P["a.parent"]!; expect((await family.withdrawAbsence({}, fd({ absenceId }))).ok).toBeTruthy();
});

it("tells a family about an absence once, even if attendance is saved again", async () => {
  me = P["a.teacher"]!;
  const save = () => act.saveAttendance({}, fd({ classId: C.a!, day: "2026-01-05", [`s-${kid()}`]: "absent", [`s-${kid("a.student2")}`]: "present" }));
  await save(); await save();
  const count = async (p: string) => (await told(p)).filter((x) => x.includes("marked absent")).length;
  expect([await count("a.parent"), await count("a.parent2")]).toEqual([1, 0]);
});

it("shows showcase files to the family and staff, never to classmates", async () => {
  const add = (classId: string) => family.addPiece({}, fd({ classId, title: "t", reflection: "r", file: new File(["x"], "art.png") }));
  me = P["a.student"]!; expect(await add(C.b!)).toEqual(DENIED);
  expect((await add(C.a!)).ok).toBeTruthy();
  const [f] = await db.select().from(t.files), course = await import("@/app/course-actions");
  const can = await Promise.all(["a.student", "a.parent", "a.teacher", "a.admin", "a.student2", "a.parent2", "a.teacher2", "b.admin"].map(async (p) => !!(await findFile(P[p]!, f!.id))));
  expect(can).toEqual([true, true, true, true, false, false, false, false]);
  me = P["a.teacher"]!; expect((await course.deleteFile({}, fd({ fileId: f!.id }))).ok).toBeFalsy();
  me = P["a.student2"]!; expect(await family.removePiece({}, fd({ pieceId: f!.pieceId! }))).toEqual(DENIED);
  me = P["a.student"]!; expect((await family.removePiece({}, fd({ pieceId: f!.pieceId! }))).ok).toBeTruthy();
  expect(await db.select().from(t.files)).toEqual([]);
});

it("lists a child who needs help with the reason", async () => {
  const day = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  await db.insert(t.assignments).values([1, 2].map((n) => ({ classId: C.a!, title: "w", instructions: "i", dueOn: day(n), maxScore: 10 })));
  const as = await db.select().from(t.assignments);
  await db.insert(t.submissions).values(as.map((a) => ({ assignmentId: a.id, studentId: kid("a.student2"), body: "done" })));
  expect((await watchList([{ id: C.a!, subject: "Maths" }])).map((k) => [k.name, k.why])).toEqual([["a student", ["2 pieces of work not handed in"]]]);
});
