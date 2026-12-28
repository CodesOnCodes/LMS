"use server";
import { and, eq, gt, inArray, isNull, lt, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findClass, findStudent, type Me } from "@/lib/access";
import { day, DENIED, enrolled, id, inSchool, line, long, run, staffClass } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { contacts } from "@/lib/contacts";
import { showDay, today } from "@/lib/dates";
import { keepFile, tooBig } from "@/lib/files";
import type { FormState } from "@/lib/form";
import { familyOf, notify } from "@/lib/notify";
import { slipStudents } from "@/lib/slips";
import { begun, splitTimes } from "@/lib/times";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time.");
const child = async (me: Me, studentId: string) => (me.role === "parent" ? findStudent(me, studentId) : null);

// ---- Permission slips ----
export async function sendSlip(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ classId: z.union([z.literal(""), id]), title: line("Title"), details: long("What parents are agreeing to"), dueOn: day }), fd, async (d) => {
    const classId = d.classId || null;
    if (classId ? !(await staffClass(me, classId)) : me.role !== "admin") return DENIED;
    if (d.dueOn < today()) return { error: "The last day to answer is in the past." };
    const kids = (await slipStudents({ schoolId: me.schoolId, classId })).map((k) => k.id);
    if (!kids.length) return { error: "There are no students to send this to yet." };
    await db.insert(t.slips).values({ ...d, classId, schoolId: me.schoolId, createdBy: me.id });
    await notify(await familyOf(kids), `Please answer by ${showDay(d.dueOn)}: ${d.title}`, "/slips");
    return { ok: "Sent to families." };
  });
}
const staffSlip = async (me: Me, slipId: string) => {
  const [s] = await db.select().from(t.slips).where(and(eq(t.slips.id, slipId), eq(t.slips.schoolId, me.schoolId)));
  return s && (s.classId ? await staffClass(me, s.classId) : me.role === "admin") ? s : null;
};
export async function signSlip(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("parent");
  return run(z.object({ slipId: id, studentId: id, agreed: z.enum(["yes", "no"], "Choose yes or no."), note: z.string().trim().max(1000), signedName: line("Your full name", 100) }), fd, async ({ agreed, ...d }) => {
    const [s] = await db.select().from(t.slips).where(and(eq(t.slips.id, d.slipId), eq(t.slips.schoolId, me.schoolId)));
    if (!s || !(await child(me, d.studentId)) || (s.classId && !(await enrolled(s.classId, d.studentId)))) return DENIED;
    if (s.dueOn < today()) return { error: "The last day to answer has passed. Please contact the school." };
    const set = { agreed: agreed === "yes", note: d.note, signedName: d.signedName, signedBy: me.id, signedAt: new Date() };
    await db.insert(t.slipAnswers).values({ ...d, ...set }).onConflictDoUpdate({ target: [t.slipAnswers.slipId, t.slipAnswers.studentId], set });
    return { ok: "Thank you. The school has your answer." };
  });
}
export async function remindSlip(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ slipId: id }), fd, async (d) => {
    const s = await staffSlip(me, d.slipId);
    if (!s) return DENIED;
    const said = new Set((await db.select().from(t.slipAnswers).where(eq(t.slipAnswers.slipId, s.id))).map((a) => a.studentId));
    const to = await familyOf((await slipStudents(s)).map((k) => k.id).filter((k) => !said.has(k)));
    if (!to.length) return { error: "No one left to remind has a parent account." };
    await notify(to, `Reminder, please answer by ${showDay(s.dueOn)}: ${s.title}`, "/slips");
    return { ok: "Reminder sent." };
  });
}
export async function deleteSlip(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ slipId: id }), fd, async (d) => {
    const s = await staffSlip(me, d.slipId);
    if (!s) return DENIED;
    if ((await db.select().from(t.slipAnswers).where(eq(t.slipAnswers.slipId, s.id)).limit(1)).length) return { error: "Families have answered this, so it can't be deleted." };
    await db.delete(t.slips).where(eq(t.slips.id, s.id));
    return { ok: "Slip deleted." };
  });
}

// ---- Meetings ----
export async function offerTimes(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ teacherId: id.optional(), day, from: time, to: time, each: z.coerce.number().int().min(5).max(60), place: z.string().trim().max(60) }), fd, async (d) => {
    const who = me.role === "admin" ? d.teacherId && await inSchool(me, d.teacherId) : me;
    if (!who || (who.role !== "teacher" && who.id !== me.id)) return DENIED;
    const list = splitTimes(d.from, d.to, d.each);
    if (begun(d.day, d.from)) return { error: "That time has already passed." };
    if (!list.length) return { error: "The end must be later than the start by at least one meeting." };
    if (list.length > 60) return { error: "That is more than 60 meetings. Choose a shorter evening." };
    const [clash] = await db.select().from(t.meetings).where(and(eq(t.meetings.teacherId, who.id), eq(t.meetings.day, d.day), lt(t.meetings.starts, list.at(-1)!.ends), gt(t.meetings.ends, d.from)));
    if (clash) return { error: `There are already times from ${clash.starts} that day.` };
    await db.insert(t.meetings).values(list.map((x) => ({ ...x, teacherId: who.id, day: d.day, place: d.place }))).onConflictDoNothing();
    return { ok: `${list.length} times are open for booking.` };
  });
}
export async function bookMeeting(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("parent");
  return run(z.object({ meetingId: id, studentId: id }), fd, async (d) => {
    const [m] = await db.select().from(t.meetings).where(eq(t.meetings.id, d.meetingId)), kid = await child(me, d.studentId);
    if (!m || !kid || !(await findStudent({ ...me, id: m.teacherId, role: "teacher" }, kid.id)) || !(await contacts(me)).some((c) => c.id === m.teacherId)) return DENIED;
    if (begun(m.day, m.starts)) return { error: "That time has already passed." };
    const r: FormState = await db.transaction(async (tx) => {
      // One booking at a time for each parent and child, so two taps or two parents can't double-book.
      await tx.select().from(t.users).where(inArray(t.users.id, [me.id, kid.id])).orderBy(t.users.id).for("update");
      const [twice] = await tx.select().from(t.meetings).where(and(eq(t.meetings.teacherId, m.teacherId), eq(t.meetings.studentId, kid.id), eq(t.meetings.day, m.day)));
      if (twice) return { error: `${kid.name} already has a time with this teacher that day, at ${twice.starts}.` };
      const [busy] = await tx.select().from(t.meetings).where(and(eq(t.meetings.parentId, me.id), eq(t.meetings.day, m.day), ne(t.meetings.id, m.id), lt(t.meetings.starts, m.ends), gt(t.meetings.ends, m.starts)));
      if (busy) return { error: `You already have another meeting at ${busy.starts}.` };
      const got = await tx.update(t.meetings).set({ parentId: me.id, studentId: kid.id }).where(and(eq(t.meetings.id, m.id), isNull(t.meetings.parentId))).returning();
      return got.length ? { ok: `Booked for ${m.starts}.` } : { error: "Someone has just taken that time. Please choose another." };
    });
    if (r.ok) await notify([m.teacherId], `${me.name} booked ${m.starts} on ${showDay(m.day)} about ${kid.name}`, "/meetings");
    return r;
  });
}
/** Parents give up their time. Teachers and administrators free a booked time, or remove a free one. */
export async function cancelMeeting(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher", "parent");
  return run(z.object({ meetingId: id }), fd, async (d) => {
    const [m] = await db.select({ m: t.meetings, schoolId: t.users.schoolId }).from(t.meetings).innerJoin(t.users, eq(t.users.id, t.meetings.teacherId)).where(eq(t.meetings.id, d.meetingId));
    if (!m || m.schoolId !== me.schoolId || (me.role !== "admin" && me.id !== m.m.teacherId && me.id !== m.m.parentId)) return DENIED;
    const { parentId, teacherId, starts, day: on } = m.m;
    if (!parentId) { await db.delete(t.meetings).where(and(eq(t.meetings.id, d.meetingId), isNull(t.meetings.parentId))); return { ok: "Time removed." }; }
    await db.update(t.meetings).set({ parentId: null, studentId: null }).where(eq(t.meetings.id, d.meetingId));
    await notify([parentId, teacherId].filter((x) => x !== me.id), `The meeting at ${starts} on ${showDay(on)} was cancelled`, "/meetings");
    return { ok: "Meeting cancelled." };
  });
}

// ---- Absence notes ----
export async function reportAbsence(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("parent", "admin");
  return run(z.object({ studentId: id, startsOn: day, endsOn: day, reason: line("Reason", 500) }), fd, async (d) => {
    const s = await findStudent(me, d.studentId);
    if (!s) return DENIED;
    if (d.startsOn > d.endsOn) return { error: "The last day must be on or after the first day." };
    if (Date.parse(d.endsOn) - Date.parse(d.startsOn) > 60 * 864e5) return { error: "Please contact the school about absences longer than 60 days." };
    await db.insert(t.absences).values({ ...d, createdBy: me.id });
    const mine = db.select({ id: t.members.classId }).from(t.members).where(eq(t.members.userId, s.id));
    const teachers = await db.selectDistinct({ id: t.users.id }).from(t.members).innerJoin(t.users, eq(t.users.id, t.members.userId)).where(and(inArray(t.members.classId, mine), eq(t.users.role, "teacher"), eq(t.users.active, true)));
    await notify(teachers.map((x) => x.id), `${s.name} will be away ${d.startsOn === d.endsOn ? `on ${showDay(d.startsOn)}` : `from ${showDay(d.startsOn)} to ${showDay(d.endsOn)}`}`, `/students/${s.id}`);
    return { ok: "Thank you. Their teachers have been told." };
  });
}
export async function withdrawAbsence(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("parent", "admin");
  return run(z.object({ absenceId: id }), fd, async (d) => {
    const [a] = await db.select().from(t.absences).where(eq(t.absences.id, d.absenceId));
    if (!a || !(await findStudent(me, a.studentId)) || (me.role !== "admin" && a.createdBy !== me.id)) return DENIED;
    await db.delete(t.absences).where(eq(t.absences.id, a.id));
    return { ok: "Removed." };
  });
}

// ---- Showcase ----
const upload = z.instanceof(File).optional().transform((f) => (f?.size ? f : undefined)).refine((f) => !f || !tooBig(f), "Files can be up to 10 MB.");
export async function addPiece(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("student");
  return run(z.object({ classId: id, title: line("Title"), reflection: line("Why you are proud of it", 2000), file: upload }), fd, async ({ file, ...d }) => {
    if (!(await findClass(me, d.classId))) return DENIED;
    await db.transaction(async (tx) => {
      const [p] = await tx.insert(t.pieces).values({ ...d, studentId: me.id }).returning();
      if (file) await keepFile(tx, file, { classId: d.classId, pieceId: p!.id, createdBy: me.id });
    });
    return { ok: "Added to your showcase." };
  });
}
export async function removePiece(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("student", "admin");
  return run(z.object({ pieceId: id }), fd, async (d) => {
    const [p] = await db.select().from(t.pieces).where(eq(t.pieces.id, d.pieceId));
    if (!p || !(await findStudent(me, p.studentId))) return DENIED;
    await db.delete(t.pieces).where(eq(t.pieces.id, p.id));
    return { ok: "Removed." };
  });
}
