"use server";
import { and, eq, gt, inArray, lt, sum } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findClass, findStudent, people } from "@/lib/access";
import { day, DENIED, id, line, run, staffClass } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import type { FormState } from "@/lib/form";
import { cedis, pesewas } from "@/lib/money";
import { familyOf, notify, notifyClass } from "@/lib/notify";
import { hashPassword, temporaryPassword } from "@/lib/password";
import { readPeople } from "@/lib/people-import";
import { isValue, VALUES } from "@/lib/values";

const staff = () => requireUser("admin", "teacher"), admin = () => requireUser("admin");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time.");
const money = z.string().transform((s, c) => { const p = pesewas(s); if (!p) { c.addIssue({ code: "custom", message: "Enter an amount, such as 1250.00" }); return z.NEVER; } return p; });

// ---- Import ----
export async function importPeople(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ text: z.string().max(100_000).default(""), file: z.instanceof(File).optional() }), fd, async (d) => {
    if (d.file && d.file.size > 100_000) return { error: "That file is too large. Import up to 200 people at a time." };
    const { rows, errors } = readPeople(d.file?.size ? await d.file.text() : d.text);
    const cs = await db.select().from(t.classes).where(eq(t.classes.schoolId, me.schoolId)), key = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
    // "Grade 5 Blue" means every subject of that class. "Grade 5 Blue: Maths" means one.
    const find = (n: string) => cs.filter((c) => key(c.name) === key(n) || key(`${c.name}: ${c.subject}`) === key(n)).map((c) => c.id);
    const emails = rows.map((r) => r.email), wanted = [...new Set([...emails, ...rows.flatMap((r) => r.child)])];
    const known = wanted.length ? await db.select().from(t.users).where(inArray(t.users.email, wanted)) : [];
    const child = (e: string) => known.some((u) => u.email === e && u.role === "student" && u.schoolId === me.schoolId) || rows.some((r) => r.email === e && r.role === "student");
    for (const r of rows) {
      if (known.some((u) => u.email === r.email)) errors.push(`Line ${r.line}: ${r.email} already has an account.`);
      for (const c of r.classes) if (!find(c).length) errors.push(`Line ${r.line}: there is no class called "${c}".`);
      for (const c of r.child) if (!child(c)) errors.push(`Line ${r.line}: no student uses ${c}.`);
    }
    if (errors.length) return { error: `Nothing was imported. ${errors.slice(0, 8).join(" ")}${errors.length > 8 ? ` And ${errors.length - 8} more.` : ""}` };
    const ready: (typeof rows[number] & { password: string; passwordHash: string })[] = [];
    // Hashing is slow on purpose and uses a lot of memory, so do two at a time.
    for (let i = 0; i < rows.length; i += 2) ready.push(...await Promise.all(rows.slice(i, i + 2).map(async (r) => { const password = temporaryPassword(); return { ...r, password, passwordHash: await hashPassword(password) }; })));
    const done = await db.transaction(async (tx) => {
      const made = await tx.insert(t.users).values(ready.map((r) => ({ schoolId: me.schoolId, role: r.role, name: r.name, email: r.email, passwordHash: r.passwordHash }))).onConflictDoNothing().returning();
      if (made.length !== ready.length) { tx.rollback(); }
      const ids = new Map([...known, ...made].map((u) => [u.email, u.id]));
      const joins = ready.flatMap((r) => [...new Set(r.classes.flatMap(find))].map((classId) => ({ classId, userId: ids.get(r.email)! }))), links = ready.flatMap((r) => [...new Set(r.child)].map((e) => ({ parentId: ids.get(r.email)!, studentId: ids.get(e)! })));
      if (joins.length) await tx.insert(t.members).values(joins);
      if (links.length) await tx.insert(t.guardians).values(links);
      return true;
    }).catch((e) => { if (e?.constructor?.name === "TransactionRollbackError") return false; throw e; });
    if (!done) return { error: "Nothing was imported. One of these email addresses was just added by someone else. Try again." };
    return { ok: `Added ${ready.length} ${ready.length === 1 ? "person" : "people"}. Download the temporary passwords now, as they won't be shown again.`, rows: [["Name", "Email", "Role", "Temporary password"], ...ready.map((r) => [r.name, r.email, r.role, r.password])] };
  });
}

// ---- Terms and timetable ----
export async function addTerm(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ name: line("Name", 60), startsOn: day, endsOn: day }), fd, async (d) => {
    if (d.startsOn > d.endsOn) return { error: "The term must end after it starts." };
    const [clash] = await db.select().from(t.terms).where(and(eq(t.terms.schoolId, me.schoolId), sqlOverlap(d)));
    if (clash) return { error: `Those dates overlap with ${clash.name}.` };
    await db.insert(t.terms).values({ ...d, schoolId: me.schoolId });
    return { ok: "Term added." };
  });
}
const sqlOverlap = (d: { startsOn: string; endsOn: string }) => and(lt(t.terms.startsOn, nextDay(d.endsOn)), gt(t.terms.endsOn, prevDay(d.startsOn)));
const nextDay = (d: string) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10), prevDay = (d: string) => new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10);
export async function deleteTerm(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ termId: id }), fd, async (d) => {
    await db.delete(t.terms).where(and(eq(t.terms.id, d.termId), eq(t.terms.schoolId, me.schoolId)));
    return { ok: "Term removed. Marks and attendance are kept." };
  });
}
export async function addSlot(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ classId: id, weekday: z.coerce.number().int().min(1).max(7), starts: time, ends: time, room: z.string().trim().max(60) }), fd, async (d) => {
    if (!(await findClass(me, d.classId))) return DENIED;
    if (d.starts >= d.ends) return { error: "The lesson must end after it starts." };
    const busy = await db.select({ classId: t.slots.classId, room: t.slots.room, subject: t.classes.subject, name: t.classes.name }).from(t.slots).innerJoin(t.classes, eq(t.classes.id, t.slots.classId))
      .where(and(eq(t.classes.schoolId, me.schoolId), eq(t.slots.weekday, d.weekday), lt(t.slots.starts, d.ends), gt(t.slots.ends, d.starts)));
    const room = d.room && busy.find((b) => b.room.toLowerCase() === d.room.toLowerCase());
    if (room) return { error: `${d.room} is already used by ${room.name}, ${room.subject} at that time.` };
    if (busy.length) {
      const here = db.select({ id: t.members.userId }).from(t.members).where(eq(t.members.classId, d.classId));
      const [who] = await db.select({ name: t.users.name, classId: t.members.classId }).from(t.members).innerJoin(t.users, eq(t.users.id, t.members.userId)).where(and(inArray(t.members.classId, busy.map((b) => b.classId)), inArray(t.members.userId, here), eq(t.users.active, true))).limit(1);
      const same = busy.find((b) => b.classId === (who?.classId ?? d.classId));
      if (same) return { error: who ? `${who.name} already has ${same.subject} with ${same.name} at that time.` : "This class already has a lesson at that time." };
    }
    await db.insert(t.slots).values(d);
    return { ok: "Lesson added to the timetable." };
  });
}
export async function deleteSlot(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ slotId: id }), fd, async (d) => {
    const [s] = await db.select().from(t.slots).where(eq(t.slots.id, d.slotId));
    if (!s || !(await findClass(me, s.classId))) return DENIED;
    await db.delete(t.slots).where(eq(t.slots.id, s.id));
    return { ok: "Removed." };
  });
}

// ---- Polls ----
export async function addPoll(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ classId: id, question: line("Question", 300), options: z.string().max(2000) }), fd, async (d) => {
    if (!(await staffClass(me, d.classId))) return DENIED;
    const options = [...new Set(d.options.split("\n").map((x) => x.trim()).filter(Boolean))];
    if (options.length < 2 || options.length > 8) return { error: "Write 2 to 8 different answers, one on each line." };
    await db.insert(t.polls).values({ ...d, options });
    await notifyClass(d.classId, `New poll: ${d.question}`, `/classes/${d.classId}/discussions`);
    return { ok: "Poll started." };
  });
}
export async function vote(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("student");
  return run(z.object({ pollId: id, choice: z.coerce.number("Choose an answer.").int().min(0).max(7) }), fd, async (d) => {
    const [p] = await db.select().from(t.polls).where(eq(t.polls.id, d.pollId));
    if (!p || !(await findClass(me, p.classId))) return DENIED;
    if (p.closed) return { error: "This poll has closed." };
    if (fd.get("choice") === null || !p.options[d.choice]) return { error: "Choose an answer." };
    await db.insert(t.votes).values({ pollId: p.id, userId: me.id, choice: d.choice }).onConflictDoUpdate({ target: [t.votes.pollId, t.votes.userId], set: { choice: d.choice } });
    return { ok: "Thank you. Your vote is in." };
  });
}
export async function managePoll(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ pollId: id, do: z.enum(["close", "open", "delete"]) }), fd, async (d) => {
    const [p] = await db.select().from(t.polls).where(eq(t.polls.id, d.pollId));
    if (!p || !(await staffClass(me, p.classId))) return DENIED;
    if (d.do === "delete") await db.delete(t.polls).where(eq(t.polls.id, p.id));
    else await db.update(t.polls).set({ closed: d.do === "close" }).where(eq(t.polls.id, p.id));
    return { ok: "Done." };
  });
}

// ---- Merits ----
export async function giveMerit(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ studentId: id, value: z.string().refine(isValue, "Choose a value."), note: line("What the child did", 300) }), fd, async (d) => {
    const s = await findStudent(me, d.studentId);
    if (!s) return DENIED;
    await db.insert(t.merits).values({ ...d, createdBy: me.id });
    await notify([s.id, ...(await familyOf([s.id]))], `${s.name} earned a strip for ${VALUES[d.value as keyof typeof VALUES].toLowerCase()}`, `/students/${s.id}`);
    return { ok: "Woven into their cloth.", cheer: true };
  });
}
export async function removeMerit(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ meritId: id }), fd, async (d) => {
    const [m] = await db.select().from(t.merits).where(eq(t.merits.id, d.meritId));
    if (!m || !(await findStudent(me, m.studentId)) || (me.role !== "admin" && m.createdBy !== me.id)) return DENIED;
    await db.delete(t.merits).where(eq(t.merits.id, m.id));
    return { ok: "Removed." };
  });
}

// ---- Fees ----
export async function addFee(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ who: z.string().regex(/^(class|student):[0-9a-f-]{36}$/, "Choose who to bill."), title: line("Title", 120), amount: money, dueOn: day }), fd, async ({ who, ...d }) => {
    const [kind, key] = who.split(":") as [string, string];
    const s = kind === "student" ? await findStudent(me, key) : null, c = kind === "class" ? await findClass(me, key) : null;
    if (!s && !c) return DENIED;
    const ids = s ? [s.id] : (await people(c!.id, "student")).map((x) => x.id);
    if (!ids.length) return { error: "This class has no students yet." };
    const had = await db.select({ id: t.fees.studentId }).from(t.fees).where(and(inArray(t.fees.studentId, ids), eq(t.fees.title, d.title), eq(t.fees.dueOn, d.dueOn)));
    const fresh = ids.filter((i) => !had.some((h) => h.id === i));
    if (!fresh.length) return { error: "They have already been billed for this." };
    await db.insert(t.fees).values(fresh.map((studentId) => ({ ...d, studentId, schoolId: me.schoolId })));
    await notify(await familyOf(fresh), `New school fee: ${d.title}, due ${showDay(d.dueOn)}`, "/fees");
    return { ok: `Billed ${fresh.length} ${fresh.length === 1 ? "student" : "students"}${had.length ? `. ${had.length} had this fee already` : ""}.` };
  });
}
export async function recordPayment(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ feeId: id, amount: money, method: z.enum(["Mobile money", "Bank transfer", "Cash", "Card", "Cheque"]), reference: z.string().trim().max(100), paidOn: day }), fd, async (d) => {
    if (d.paidOn > today()) return { error: "The payment date is in the future." };
    const r = await db.transaction(async (tx) => {
      // Lock the fee, so two people can't record the same balance at once.
      const [f] = await tx.select().from(t.fees).where(and(eq(t.fees.id, d.feeId), eq(t.fees.schoolId, me.schoolId))).for("update");
      if (!f) return DENIED;
      const [p] = await tx.select({ n: sum(t.payments.amount) }).from(t.payments).where(and(eq(t.payments.feeId, f.id), eq(t.payments.voided, false)));
      const left = f.amount - Number(p!.n ?? 0);
      if (d.amount > left) return { error: left ? `Only ${cedis(left)} is left to pay.` : "This fee is already paid." };
      await tx.insert(t.payments).values({ ...d, recordedBy: me.id });
      return { ok: f.studentId };
    });
    if (!r.ok) return r;
    await notify(await familyOf([r.ok]), `Payment received: ${cedis(d.amount)}`, "/fees");
    return { ok: "Payment recorded." };
  });
}
export async function voidPayment(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ paymentId: id }), fd, async (d) => {
    const [p] = await db.select({ id: t.payments.id }).from(t.payments).innerJoin(t.fees, eq(t.fees.id, t.payments.feeId)).where(and(eq(t.payments.id, d.paymentId), eq(t.fees.schoolId, me.schoolId)));
    if (!p) return DENIED;
    await db.update(t.payments).set({ voided: true }).where(eq(t.payments.id, p.id));
    return { ok: "Payment cancelled. It stays in the record." };
  });
}
export async function deleteFee(_: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  return run(z.object({ feeId: id }), fd, async (d) => {
    const mine = and(eq(t.fees.id, d.feeId), eq(t.fees.schoolId, me.schoolId));
    if ((await db.select().from(t.payments).where(eq(t.payments.feeId, d.feeId)).limit(1)).length) return { error: "This fee has payments on record, so it can't be deleted." };
    return (await db.delete(t.fees).where(mine).returning()).length ? { ok: "Fee deleted." } : DENIED;
  });
}
