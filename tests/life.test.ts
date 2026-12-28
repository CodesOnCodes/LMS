import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db";
import * as t from "@/db/schema";
import type { Me } from "@/lib/access";
import { collectorsFor } from "@/lib/pickup";

let me: Me;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async (...roles: string[]) => { if (roles.length && !roles.includes(me.role)) throw new Error("NOT_FOUND"); return me; } }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`GO ${to}`); }, notFound: () => { throw new Error("NOT_FOUND"); } }));
const life = await import("@/app/life-actions");
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const k in o) f.set(k, o[k]!); return f; };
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
  const f = life, staffOnly = [f.addDeck, f.deleteDeck, f.lendBook, f.returnBook, f.recordPickup, f.undoPickup, f.giveCertificate, f.removeCertificate], office = [f.addClub, f.deleteClub, f.addBook, f.deleteBook], home = [f.setClub, f.addCollector, f.removeCollector];
  for (const [who, fns] of [["a.student", [...staffOnly, ...office, ...home]], ["a.parent", [...staffOnly, ...office]], ["a.teacher", [...office, ...home]]] as const) {
    me = P[who]!;
    for (const x of fns) await expect(x({}, fd({}))).rejects.toThrow("NOT_FOUND");
  }
});

it("moves a card up once a day at most, and only for the class", async () => {
  me = P["b.teacher"]!; expect(await life.addDeck({}, fd({ classId: C.a!, title: "d", cards: "a = b" }))).toEqual(DENIED);
  me = P["a.teacher"]!; expect((await life.addDeck({}, fd({ classId: C.a!, title: "d", cards: "a" }))).error).toContain("front = back");
  await expect(life.addDeck({}, fd({ classId: C.a!, title: "d", cards: "a = b" }))).rejects.toThrow("GO /decks/");
  const [c] = await db.select().from(t.cards), box = async () => (await db.select().from(t.boxes))[0];
  me = P["b.student"]!; expect((await life.rateCard(c!.id, true)).error).toBeTruthy();
  me = P["a.student"]!; expect((await life.rateCard("x", true)).error).toBeTruthy();
  await life.rateCard(c!.id, false); expect((await box())!.box).toBe(1);
  await Promise.all([life.rateCard(c!.id, true), life.rateCard(c!.id, true)]);
  expect((await box())!.box).toBe(2);
  me = P["b.teacher"]!; expect(await life.deleteDeck({}, fd({ deckId: c!.deckId }))).toEqual(DENIED);
});

it("fills a club in order, and gives an open place to the next in line", async () => {
  me = P["a.admin"]!;
  await life.addClub({}, fd({ name: "Chess", details: "", weekday: "1", starts: "15:00", ends: "16:00", places: "1" }));
  const clubId = (await db.select().from(t.clubs))[0]!.id, set = (s: string, join: string) => life.setClub({}, fd({ clubId, studentId: kid(s), join }));
  me = P["b.parent"]!; expect(await set("b.student", "yes")).toEqual(DENIED);
  me = P["a.parent"]!; expect(await set("a.student2", "yes")).toEqual(DENIED);
  expect((await set("a.student", "yes")).ok).toContain("has a place");
  me = P["a.parent2"]!; expect((await set("a.student2", "yes")).ok).toContain("number 1 in line");
  expect((await set("a.student2", "yes")).ok).toContain("number 1 in line"); // asking twice keeps the same spot
  me = P["a.parent"]!; await set("a.student", "no");
  expect((await told("a.parent2")).filter((x) => x.includes("You're in"))).toHaveLength(1);
  expect((await set("a.student", "yes")).ok).toContain("number 1 in line");
  me = P["b.admin"]!; expect(await life.deleteClub({}, fd({ clubId }))).toEqual(DENIED);
});

it("never lends more copies than there are", async () => {
  me = P["a.admin"]!;
  await life.addBook({}, fd({ title: "Maps", author: "", shelf: "", copies: "1" }));
  const bookId = (await db.select().from(t.books))[0]!.id, lend = (s: string) => life.lendBook({}, fd({ bookId, studentId: kid(s), dueOn: "2099-01-01" }));
  me = P["b.teacher"]!; expect(await lend("b.student")).toEqual(DENIED); expect(await lend("a.student")).toEqual(DENIED);
  me = P["a.teacher"]!;
  const both = await Promise.all([lend("a.student"), lend("a.student2")]);
  expect(both.filter((r) => r.ok)).toHaveLength(1);
  const [l] = await db.select().from(t.loans);
  me = P["a.admin"]!; expect((await life.deleteBook({}, fd({ bookId }))).error).toContain("still out");
  me = P["b.admin"]!; expect(await life.returnBook({}, fd({ loanId: l!.id }))).toEqual(DENIED); expect(await life.deleteBook({}, fd({ bookId }))).toEqual(DENIED);
  me = P["a.teacher"]!; await life.returnBook({}, fd({ loanId: l!.id }));
  expect((await lend("a.student2")).ok).toBeTruthy();
});

describe("pick-up", () => {
  const add = (s: string) => life.addCollector({}, fd({ studentId: kid(s), name: "Aunt Afia", relation: "aunt", phone: "020 000 0000" }));
  const take = (who: string, s = "a.student") => life.recordPickup({}, fd({ studentId: kid(s), who }));
  it("lets only the child's own family or office add someone, and tells the other parent", async () => {
    await db.insert(t.guardians).values({ parentId: P["a.parent2"]!.id, studentId: kid() });
    me = P["b.parent"]!; expect(await add("a.student")).toEqual(DENIED);
    me = P["a.parent"]!; expect(await add("a.student2")).toEqual(DENIED);
    expect((await add("a.student")).ok).toBeTruthy();
    expect((await told("a.parent2")).some((x) => x.includes("Aunt Afia"))).toBe(true);
    const [c] = await db.select().from(t.collectors);
    me = P["b.admin"]!; expect(await life.removeCollector({}, fd({ collectorId: c!.id }))).toEqual(DENIED);
  });
  it("refuses anyone not on that child's list, and records one pick-up a day", async () => {
    const [c] = await db.select().from(t.collectors), aunt = `added:${c!.id}`;
    expect((await collectorsFor([kid()])).map((x) => x.name)).toEqual(["a parent", "a parent2", "Aunt Afia"]);
    me = P["b.teacher"]!; expect(await take(aunt)).toEqual(DENIED);
    me = P["a.teacher"]!;
    for (const who of ["Someone", `parent:${P["b.parent"]!.id}`]) expect((await take(who)).error).toContain("Call the family");
    expect((await take(aunt, "a.student2")).error).toContain("Call the family"); // on another child's list only
    const both = await Promise.all([take(aunt), take(`parent:${P["a.parent"]!.id}`)]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect((await told("a.parent")).some((x) => x.includes("was collected by"))).toBe(true);
    await life.undoPickup({}, fd({ studentId: kid() }));
    expect((await told("a.parent")).at(-1)).toContain("Correction");
    me = P["a.parent"]!; await life.removeCollector({}, fd({ collectorId: c!.id }));
    me = P["a.teacher"]!; expect((await take(aunt)).error).toContain("Call the family");
  });
});

it("awards certificates only to a teacher's own students", async () => {
  const give = () => life.giveCertificate({}, fd({ studentId: kid(), title: "Star", reason: "r" }));
  me = P["b.teacher"]!; expect(await give()).toEqual(DENIED);
  me = P["a.teacher2"]!; expect(await give()).toEqual(DENIED);
  me = P["a.teacher"]!; expect((await give()).ok).toBeTruthy();
  me = P["b.admin"]!; expect(await life.removeCertificate({}, fd({ certificateId: (await db.select().from(t.certificates))[0]!.id }))).toEqual(DENIED);
});
