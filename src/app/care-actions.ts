"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findClass, findStudent, myClasses } from "@/lib/access";
import { day, DENIED, id, line, run } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { addDays, today } from "@/lib/dates";
import type { FormState } from "@/lib/form";
import { notify } from "@/lib/notify";
import { isDye } from "@/lib/themes";

// ---- Daily check-in ----
export async function checkIn(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("student");
  return run(z.object({ mood: z.enum(["1", "2", "3", "4"], "Choose how you feel.").transform(Number), note: z.string().trim().max(300, "Please keep it under 300 letters."), talk: z.literal("yes").optional() }), fd, async (d) => {
    const talk = !!d.talk, now = today(), what = { mood: d.mood, note: d.note, talk };
    const asked = await db.transaction(async (tx) => {
      await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, me.id)).for("update"); // one at a time, so adults hear once
      const [old] = await tx.select().from(t.checkins).where(and(eq(t.checkins.studentId, me.id), eq(t.checkins.day, now)));
      const again = talk && (!old?.talk || !!old.seenAt);
      // Asking stays on the list until an adult has answered it, even if the child changes the rest.
      await tx.insert(t.checkins).values({ studentId: me.id, day: now, ...what }).onConflictDoUpdate({ target: [t.checkins.studentId, t.checkins.day], set: { ...what, talk: talk || !!old?.talk, ...(again ? { seenAt: null, seenBy: null } : {}) } });
      return again;
    });
    if (asked) {
      const mine = (await myClasses(me)).map((c) => c.id);
      const teachers = mine.length ? await db.select({ id: t.users.id }).from(t.members).innerJoin(t.users, eq(t.users.id, t.members.userId)).where(and(inArray(t.members.classId, mine), eq(t.users.role, "teacher"), eq(t.users.active, true))) : [];
      const office = await db.select({ id: t.users.id }).from(t.users).where(and(eq(t.users.schoolId, me.schoolId), eq(t.users.role, "admin"), eq(t.users.active, true)));
      await notify([...teachers, ...office].map((x) => x.id), `${me.name} would like to talk to an adult`, "/checkins");
    }
    return { ok: talk ? "Thank you for telling us. Your teachers and the school office have been told." : "Thank you for telling us." };
  });
}
export async function settleCheckin(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ studentId: id, day }), fd, async (d) => {
    if (!(await findStudent(me, d.studentId))) return DENIED;
    await db.update(t.checkins).set({ seenAt: new Date(), seenBy: me.id }).where(and(eq(t.checkins.studentId, d.studentId), eq(t.checkins.day, d.day), sql`${t.checkins.seenAt} is null`));
    return { ok: "Saved." };
  });
}

// ---- The school's own look ----
/** The kind of picture, from its first bytes and not its name. */
const pictureType = (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "image/png" : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : null;
export async function saveSchool(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ name: line("School name", 80), motto: z.string().trim().max(120, "Motto is too long."), dye: z.string().refine(isDye, "Choose the school's colours."), crest: z.instanceof(File).optional() }), fd, async (d) => {
    let picture: { type: string; data: Buffer } | null = null;
    if (d.crest?.size) {
      if (d.crest.size > 2 ** 20) return { error: "Choose a crest under 1 MB." };
      const data = Buffer.from(await d.crest.arrayBuffer()), type = pictureType(data);
      if (!type) return { error: "The crest must be a PNG, JPEG or WebP picture." };
      picture = { type, data };
    }
    await db.transaction(async (tx) => {
      await tx.update(t.schools).set({ name: d.name, motto: d.motto, dye: d.dye }).where(eq(t.schools.id, me.schoolId));
      if (picture) await tx.insert(t.crests).values({ schoolId: me.schoolId, ...picture }).onConflictDoUpdate({ target: t.crests.schoolId, set: { ...picture, updatedAt: new Date() } });
    });
    return { ok: "Saved. Everyone at your school sees the new look." };
  });
}
export async function removeCrest(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({}), fd, async () => {
    await db.delete(t.crests).where(eq(t.crests.schoolId, me.schoolId));
    return { ok: "Crest removed." };
  });
}

// ---- Copy a course ----
/** Copies what a teacher prepared, never anything about a student. Quizzes arrive as drafts. */
export async function copyCourse(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  let to = "";
  const r = await run(z.object({ classId: id, name: line("Class name", 80), grade: z.coerce.number("Enter a grade.").int().min(1).max(12), weeks: z.coerce.number("Enter a number of weeks.").int("Use a whole number of weeks.").min(0).max(104, "Use up to 104 weeks.") }), fd, async (d) => {
    const from = await findClass(me, d.classId);
    if (!from) return DENIED;
    const later = (x: string) => addDays(x, d.weeks * 7), by = { createdBy: me.id };
    to = await db.transaction(async (tx) => {
      const classId = (await tx.insert(t.classes).values({ schoolId: me.schoolId, name: d.name, subject: from.subject, grade: d.grade, about: from.about }).returning())[0]!.id;
      const cats = new Map<string, string>(), mods = new Map<string, string>(), lessons = new Map<string, string>();
      for (const { id, ...x } of await tx.select().from(t.categories).where(eq(t.categories.classId, from.id))) cats.set(id, (await tx.insert(t.categories).values({ ...x, classId }).returning())[0]!.id);
      for (const { id, ...x } of await tx.select().from(t.modules).where(eq(t.modules.classId, from.id))) mods.set(id, (await tx.insert(t.modules).values({ ...x, classId }).returning())[0]!.id);
      for (const { id, ...x } of await tx.select().from(t.lessons).where(eq(t.lessons.classId, from.id))) lessons.set(id, (await tx.insert(t.lessons).values({ ...x, ...by, classId, moduleId: mods.get(x.moduleId ?? "") ?? null }).returning())[0]!.id);
      // Handed-in work and showcase pieces belong to children, so those files stay behind.
      for (const { id, ...x } of await tx.select().from(t.files).where(and(eq(t.files.classId, from.id), sql`${t.files.submissionId} is null and ${t.files.pieceId} is null`))) {
        const fileId = (await tx.insert(t.files).values({ ...x, ...by, classId, lessonId: lessons.get(x.lessonId ?? "") ?? null }).returning())[0]!.id;
        await tx.execute(sql`insert into file_data (file_id, data) select ${fileId}::uuid, data from file_data where file_id = ${id}`);
      }
      for (const { id: _id, ...x } of await tx.select().from(t.assignments).where(eq(t.assignments.classId, from.id))) await tx.insert(t.assignments).values({ ...x, ...by, classId, categoryId: cats.get(x.categoryId ?? "") ?? null, dueOn: later(x.dueOn) });
      for (const { id, ...x } of await tx.select().from(t.quizzes).where(eq(t.quizzes.classId, from.id))) {
        const quizId = (await tx.insert(t.quizzes).values({ ...x, classId, categoryId: cats.get(x.categoryId ?? "") ?? null, dueOn: later(x.dueOn), published: false }).returning())[0]!.id;
        const qs = await tx.select().from(t.questions).where(eq(t.questions.quizId, id));
        if (qs.length) await tx.insert(t.questions).values(qs.map(({ id: _q, ...q }) => ({ ...q, quizId })));
      }
      for (const { id, ...x } of await tx.select().from(t.decks).where(eq(t.decks.classId, from.id))) {
        const deckId = (await tx.insert(t.decks).values({ ...x, ...by, classId }).returning())[0]!.id;
        const cs = await tx.select().from(t.cards).where(eq(t.cards.deckId, id));
        if (cs.length) await tx.insert(t.cards).values(cs.map(({ id: _c, ...c }) => ({ ...c, deckId })));
      }
      return classId;
    });
    return {};
  });
  if (to) redirect(`/classes/${to}`);
  return r;
}
