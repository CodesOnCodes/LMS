"use server";
import { and, count, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findClass, findStudent, type Me } from "@/lib/access";
import { day, DENIED, id, line, run, staffClass } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { nextBox, readCards } from "@/lib/cards";
import { showDay, today } from "@/lib/dates";
import type { FormState } from "@/lib/form";
import { familyOf, notify } from "@/lib/notify";
import { collectorsFor } from "@/lib/pickup";

const staff = () => requireUser("admin", "teacher"), time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time.");
const whole = (label: string, max: number) => z.coerce.number(`Enter ${label}.`).int("Use a whole number.").min(1, `Enter ${label}, at least 1.`).max(max, `Enter ${label}, up to ${max}.`);
const HELP = "Write each card on its own line as front = back, up to 100 cards. For example: 7 × 8 = 56";

// ---- Flashcards ----
export async function addDeck(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  let to = "";
  const r = await run(z.object({ classId: id, title: line("Title"), cards: z.string().max(70_000) }), fd, async (d) => {
    if (!(await staffClass(me, d.classId))) return DENIED;
    const list = readCards(d.cards);
    if (!list) return { error: HELP };
    to = await db.transaction(async (tx) => {
      const [x] = await tx.insert(t.decks).values({ classId: d.classId, title: d.title, createdBy: me.id }).returning();
      await tx.insert(t.cards).values(list.map((c, place) => ({ ...c, place, deckId: x!.id })));
      return x!.id;
    });
    return {};
  });
  if (to) redirect(`/decks/${to}`);
  return r;
}
export async function deleteDeck(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  let to = "";
  const r = await run(z.object({ deckId: id }), fd, async (d) => {
    const [x] = await db.select().from(t.decks).where(eq(t.decks.id, d.deckId));
    if (!x || !(await staffClass(me, x.classId))) return DENIED;
    await db.delete(t.decks).where(eq(t.decks.id, x.id));
    to = x.classId;
    return {};
  });
  if (to) redirect(`/classes/${to}/cards`);
  return r;
}
/** Called as a student works through a deck. A card that isn't due yet keeps its box, so tapping twice changes nothing. */
export async function rateCard(cardId: string, knew: boolean): Promise<{ error?: string }> {
  const me = await requireUser("student"), ok = z.object({ cardId: id, knew: z.boolean() }).safeParse({ cardId, knew });
  const [c] = ok.success ? await db.select({ classId: t.decks.classId }).from(t.cards).innerJoin(t.decks, eq(t.decks.id, t.cards.deckId)).where(eq(t.cards.id, cardId)) : [];
  if (!c || !(await findClass(me, c.classId))) return { error: "That card isn't available any more." };
  const mine = and(eq(t.boxes.cardId, cardId), eq(t.boxes.studentId, me.id)), now = today();
  await db.transaction(async (tx) => {
    await tx.insert(t.boxes).values({ cardId, studentId: me.id, box: 1, dueOn: now }).onConflictDoNothing();
    const [b] = await tx.select().from(t.boxes).where(mine).for("update");
    if (b!.dueOn <= now) await tx.update(t.boxes).set(nextBox(b!.box, knew, now)).where(mine);
  });
  return {};
}

// ---- Clubs ----
export async function addClub(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ name: line("Name", 80), details: z.string().trim().max(1000), weekday: z.coerce.number().int().min(1).max(7), starts: time, ends: time, places: whole("the number of places", 500) }), fd, async (d) => {
    if (d.starts >= d.ends) return { error: "The club must end after it starts." };
    await db.insert(t.clubs).values({ ...d, schoolId: me.schoolId });
    return { ok: "Club added. Parents can sign up now." };
  });
}
export async function deleteClub(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ clubId: id }), fd, async (d) => {
    const mine = and(eq(t.clubs.id, d.clubId), eq(t.clubs.schoolId, me.schoolId)), [c] = await db.select().from(t.clubs).where(mine);
    if (!c) return DENIED;
    const kids = (await db.select().from(t.clubMembers).where(eq(t.clubMembers.clubId, c.id))).map((m) => m.studentId);
    await db.delete(t.clubs).where(mine);
    await notify([...kids, ...(await familyOf(kids))], `${c.name} has ended`, "/clubs");
    return { ok: "Club removed." };
  });
}
export async function setClub(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("parent", "admin");
  return run(z.object({ clubId: id, studentId: id, join: z.enum(["yes", "no"]) }), fd, async (d) => {
    const s = await findStudent(me, d.studentId);
    if (!s) return DENIED;
    const r = await db.transaction(async (tx) => {
      // Lock the club, so the order of the line is never in doubt.
      const [c] = await tx.select().from(t.clubs).where(and(eq(t.clubs.id, d.clubId), eq(t.clubs.schoolId, me.schoolId))).for("update");
      if (!c) return null;
      const line = () => tx.select().from(t.clubMembers).where(eq(t.clubMembers.clubId, c.id)).orderBy(t.clubMembers.joinedAt, t.clubMembers.studentId);
      const before = (await line()).slice(0, c.places).map((m) => m.studentId);
      if (d.join === "yes") await tx.insert(t.clubMembers).values({ clubId: c.id, studentId: s.id }).onConflictDoNothing();
      else await tx.delete(t.clubMembers).where(and(eq(t.clubMembers.clubId, c.id), eq(t.clubMembers.studentId, s.id)));
      const after = await line();
      return { c, spot: after.findIndex((m) => m.studentId === s.id), moved: after.slice(0, c.places).map((m) => m.studentId).filter((x) => x !== s.id && !before.includes(x)) };
    });
    if (!r) return DENIED;
    for (const k of r.moved) await notify([k, ...(await familyOf([k]))], `A place opened up in ${r.c.name}. You're in!`, "/clubs");
    return { ok: d.join === "no" ? `${s.name} has left ${r.c.name}.` : r.spot < r.c.places ? `${s.name} has a place in ${r.c.name}.` : `${r.c.name} is full. ${s.name} is number ${r.spot - r.c.places + 1} in line.` };
  });
}

// ---- Library ----
export async function addBook(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ title: line("Title", 200), author: z.string().trim().max(200), shelf: z.string().trim().max(60), copies: whole("the number of copies", 1000) }), fd, async (d) => {
    await db.insert(t.books).values({ ...d, schoolId: me.schoolId });
    return { ok: "Book added." };
  });
}
export async function deleteBook(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ bookId: id }), fd, async (d) => db.transaction(async (tx) => {
    const [b] = await tx.select().from(t.books).where(and(eq(t.books.id, d.bookId), eq(t.books.schoolId, me.schoolId))).for("update");
    if (!b) return DENIED;
    if ((await tx.select().from(t.loans).where(and(eq(t.loans.bookId, b.id), isNull(t.loans.returnedOn))).limit(1)).length) return { error: "A copy is still out. Take it back first." };
    await tx.delete(t.books).where(eq(t.books.id, b.id));
    return { ok: "Book removed." };
  }));
}
export async function lendBook(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ bookId: id, studentId: id, dueOn: day }), fd, async (d) => {
    const s = await findStudent(me, d.studentId);
    if (!s) return DENIED;
    if (d.dueOn < today()) return { error: "The return date is in the past." };
    const r = await db.transaction(async (tx): Promise<FormState> => {
      const [b] = await tx.select().from(t.books).where(and(eq(t.books.id, d.bookId), eq(t.books.schoolId, me.schoolId))).for("update");
      if (!b) return DENIED;
      const out = await tx.select().from(t.loans).where(and(eq(t.loans.bookId, b.id), isNull(t.loans.returnedOn)));
      if (out.some((l) => l.studentId === s.id)) return { error: `${s.name} already has this book.` };
      if (out.length >= b.copies) return { error: "Every copy is out." };
      await tx.insert(t.loans).values({ ...d, outOn: today(), lentBy: me.id });
      return { ok: b.title };
    });
    if (!r.ok) return r;
    await notify([s.id, ...(await familyOf([s.id]))], `${s.name} borrowed ${r.ok}, due back ${showDay(d.dueOn)}`, "/library");
    return { ok: `Lent to ${s.name}.` };
  });
}
export async function returnBook(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ loanId: id }), fd, async (d) => {
    const [l] = await db.select().from(t.loans).where(eq(t.loans.id, d.loanId));
    if (!l || !(await findStudent(me, l.studentId))) return DENIED;
    await db.update(t.loans).set({ returnedOn: today() }).where(and(eq(t.loans.id, l.id), isNull(t.loans.returnedOn)));
    return { ok: "Returned." };
  });
}

// ---- Pick-up ----
export async function addCollector(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("parent", "admin");
  return run(z.object({ studentId: id, name: line("Name", 100), relation: line("Relationship", 60), phone: z.string().trim().regex(/^\+?[\d ()-]{7,20}$/, "Enter a phone number.") }), fd, async (d) => {
    const s = await findStudent(me, d.studentId);
    if (!s) return DENIED;
    const [n] = await db.select({ n: count() }).from(t.collectors).where(eq(t.collectors.studentId, s.id));
    if (n!.n >= 10) return { error: "A child can have up to 10 people. Remove one first." };
    await db.insert(t.collectors).values({ ...d, addedBy: me.id });
    // The whole family hears about it, so nobody can be added quietly.
    await notify((await familyOf([s.id])).filter((x) => x !== me.id), `${me.name} added ${d.name} to the people who may collect ${s.name}`, "/pickup");
    return { ok: `${d.name} may now collect ${s.name}.` };
  });
}
export async function removeCollector(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("parent", "admin");
  return run(z.object({ collectorId: id }), fd, async (d) => {
    const [c] = await db.select().from(t.collectors).where(eq(t.collectors.id, d.collectorId));
    if (!c || !(await findStudent(me, c.studentId))) return DENIED;
    await db.delete(t.collectors).where(eq(t.collectors.id, c.id));
    return { ok: "Removed." };
  });
}
export async function recordPickup(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ studentId: id, who: z.string().max(60) }), fd, async (d) => {
    const s = await findStudent(me, d.studentId);
    if (!s) return DENIED;
    const c = (await collectorsFor([s.id])).find((x) => x.key === d.who);
    if (!c) return { error: "That person isn't on the list. Call the family before letting the child go." };
    const got = await db.insert(t.pickups).values({ studentId: s.id, day: today(), collector: `${c.name}, ${c.relation}`, recordedBy: me.id }).onConflictDoNothing().returning();
    if (!got.length) return { error: `${s.name} has already been collected today.` };
    await notify(await familyOf([s.id]), `${s.name} was collected by ${c.name}`, "/pickup");
    return { ok: `${s.name} left with ${c.name}.` };
  });
}
export async function undoPickup(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ studentId: id }), fd, async (d) => {
    const s = await findStudent(me, d.studentId);
    if (!s) return DENIED;
    const gone = await db.delete(t.pickups).where(and(eq(t.pickups.studentId, s.id), eq(t.pickups.day, today()))).returning();
    if (gone.length) await notify(await familyOf([s.id]), `Correction: ${s.name} has not been collected yet`, "/pickup");
    return { ok: "Undone." };
  });
}

// ---- Certificates ----
export async function giveCertificate(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ studentId: id, title: line("Title", 80), reason: line("What it is for", 300) }), fd, async (d) => {
    const s = await findStudent(me, d.studentId);
    if (!s) return DENIED;
    const [c] = await db.insert(t.certificates).values({ ...d, createdBy: me.id }).returning();
    await notify([s.id, ...(await familyOf([s.id]))], `${s.name} received a certificate: ${d.title}`, `/certificates/${c!.id}`);
    return { ok: "Certificate awarded.", cheer: true };
  });
}
const mayRemove = (me: Me, by: string | null) => me.role === "admin" || by === me.id;
export async function removeCertificate(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ certificateId: id }), fd, async (d) => {
    const [c] = await db.select().from(t.certificates).where(eq(t.certificates.id, d.certificateId));
    if (!c || !(await findStudent(me, c.studentId)) || !mayRemove(me, c.createdBy)) return DENIED;
    await db.delete(t.certificates).where(eq(t.certificates.id, c.id));
    return { ok: "Removed." };
  });
}
