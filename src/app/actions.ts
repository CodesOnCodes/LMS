"use server";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findClass, findStudent, people } from "@/lib/access";
import { blank, day, DENIED, email, enrolled, id, inSchool, level, line, long, newPassword, run, skillId, staffClass } from "@/lib/action";
import { currentUser, endSession, requireUser, startSession } from "@/lib/auth";
import { answer, newCheck, NOT_SURE } from "@/lib/check";
import { showDay, today } from "@/lib/dates";
import { keepFile, tooBig } from "@/lib/files";
import type { FormState } from "@/lib/form";
import { familyOf, notify, notifyClass } from "@/lib/notify";
import { checkPassword, hashPassword, temporaryPassword } from "@/lib/password";
import { readRubric, writeRubric } from "@/lib/rubric";
import { hasMap } from "@/lib/skills";

// ---- Signing in ----
const DECOY = hashPassword("no such person");
export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const p = z.object({ email, password: z.string().min(1).max(200) }).safeParse(Object.fromEntries(fd));
  const bad = { error: "That email and password don't match. After several tries, sign-in pauses for 15 minutes." };
  if (!p.success) return bad;
  const [u] = await db.select().from(t.users).where(eq(t.users.email, p.data.email));
  // Same work and same message for unknown, locked and inactive accounts, so none can be told apart.
  const ok = await checkPassword(p.data.password, u?.passwordHash ?? (await DECOY));
  if (!u || !u.active || (u.lockedUntil && u.lockedUntil > new Date())) return bad;
  if (!ok) {
    await db.update(t.users).set({
      failedLogins: sql`case when ${t.users.failedLogins} >= 7 then 0 else ${t.users.failedLogins} + 1 end`,
      lockedUntil: sql`case when ${t.users.failedLogins} >= 7 then now() + interval '15 minutes' else null end`,
    }).where(eq(t.users.id, u.id));
    return bad;
  }
  await db.update(t.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(t.users.id, u.id));
  await startSession(u.id);
  redirect(u.mustChangePassword ? "/account" : "/home");
}
export async function logout() {
  await endSession();
  redirect("/login");
}
export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/login");
  const r = await run(z.object({ current: z.string().max(200), password: newPassword }), fd, async (d) => {
    const u = (await inSchool(me, me.id))!;
    if (!(await checkPassword(d.current, u.passwordHash))) return { error: "Your current password is not right." };
    if (d.current === d.password) return { error: "Choose a password that is different from the current one." };
    const passwordHash = await hashPassword(d.password);
    await db.update(t.users).set({ passwordHash, mustChangePassword: false }).where(eq(t.users.id, me.id));
    await db.delete(t.sessions).where(eq(t.sessions.userId, me.id)); // signs out every other device
    await startSession(me.id);
    return { ok: "Password changed." };
  });
  if (r.ok && me.mustChangePassword) redirect("/home");
  return r;
}

// ---- School admin ----
export async function addPerson(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ name: line("Name", 100), email, role: z.enum(t.role.enumValues) }), fd, async (d) => {
    const password = temporaryPassword(), passwordHash = await hashPassword(password);
    const made = await db.insert(t.users).values({ ...d, schoolId: me.schoolId, passwordHash }).onConflictDoNothing().returning({ id: t.users.id });
    if (!made.length) return { error: "That email address is already in use." };
    return { ok: `Added ${d.name}. Temporary password: ${password}. Copy it now, as it won't be shown again.` };
  });
}
export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ userId: id }), fd, async (d) => {
    const u = await inSchool(me, d.userId);
    if (!u) return DENIED;
    if (u.id === me.id) return { error: "Change your own password from Account." };
    const password = temporaryPassword(), passwordHash = await hashPassword(password);
    await db.update(t.users).set({ passwordHash, mustChangePassword: true, failedLogins: 0, lockedUntil: null }).where(eq(t.users.id, u.id));
    await db.delete(t.sessions).where(eq(t.sessions.userId, u.id));
    return { ok: `Temporary password: ${password}. Copy it now, as it won't be shown again.` };
  });
}
export async function setActive(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ userId: id, active: z.enum(["yes", "no"]) }), fd, async (d) => {
    const u = await inSchool(me, d.userId);
    if (!u) return DENIED;
    if (u.id === me.id) return { error: "You can't turn off your own account." };
    await db.update(t.users).set({ active: d.active === "yes" }).where(eq(t.users.id, u.id));
    if (d.active === "no") await db.delete(t.sessions).where(eq(t.sessions.userId, u.id));
    return { ok: d.active === "yes" ? "Account turned on." : "Account turned off." };
  });
}
export async function setGuardian(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ parentId: id, studentId: id, link: z.enum(["yes", "no"]) }), fd, async (d) => {
    const [p, s] = [await inSchool(me, d.parentId), await inSchool(me, d.studentId)];
    if (p?.role !== "parent" || s?.role !== "student") return DENIED;
    const pair = { parentId: p.id, studentId: s.id };
    if (d.link === "yes") await db.insert(t.guardians).values(pair).onConflictDoNothing();
    else await db.delete(t.guardians).where(and(eq(t.guardians.parentId, p.id), eq(t.guardians.studentId, s.id)));
    return { ok: d.link === "yes" ? `Linked ${p.name} to ${s.name}.` : "Link removed." };
  });
}
export async function createClass(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  const r = z.object({ name: line("Class name", 80), subject: line("Subject", 60), grade: z.coerce.number("Enter a grade.").int().min(1).max(12) });
  return run(r, fd, async (d) => {
    await db.insert(t.classes).values({ ...d, schoolId: me.schoolId });
    return { ok: `Created ${d.name}.` };
  });
}
export async function setMember(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin");
  return run(z.object({ classId: id, userId: id, member: z.enum(["yes", "no"]) }), fd, async (d) => {
    const c = await findClass(me, d.classId), u = await inSchool(me, d.userId);
    if (!c || (u?.role !== "teacher" && u?.role !== "student")) return DENIED;
    if (d.member === "yes") await db.insert(t.members).values({ classId: c.id, userId: u.id }).onConflictDoNothing();
    else await db.delete(t.members).where(and(eq(t.members.classId, c.id), eq(t.members.userId, u.id)));
    return { ok: d.member === "yes" ? `Added ${u.name}.` : `Removed ${u.name}.` };
  });
}

// ---- Teaching ----
const upload = z.instanceof(File).optional().transform((f) => (f?.size ? f : undefined)).refine((f) => !f || !tooBig(f), "Files can be up to 10 MB.");
const inClass = async (table: typeof t.modules | typeof t.categories, rowId: string | null, classId: string) =>
  !rowId || (await db.select({ id: table.id }).from(table).where(and(eq(table.id, rowId), eq(table.classId, classId)))).length > 0;
export async function postLesson(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  const link = blank(z.url({ protocol: /^https?$/, error: "The link must start with https:// or http://" }).max(1000));
  return run(z.object({ classId: id, lessonId: blank(id), moduleId: blank(id), title: line("Title"), body: long("Lesson text"), link, file: upload }), fd, async ({ lessonId, file, ...d }) => {
    if (!(await staffClass(me, d.classId)) || !(await inClass(t.modules, d.moduleId, d.classId))) return DENIED;
    const done = await db.transaction(async (tx) => {
      const [l] = lessonId
        ? await tx.update(t.lessons).set(d).where(and(eq(t.lessons.id, lessonId), eq(t.lessons.classId, d.classId))).returning()
        : await tx.insert(t.lessons).values({ ...d, createdBy: me.id }).returning();
      if (l && file) await keepFile(tx, file, { classId: d.classId, lessonId: l.id, createdBy: me.id });
      return l;
    });
    if (!done) return DENIED;
    if (!lessonId) await notifyClass(d.classId, `New lesson: ${d.title}`, `/lessons/${done.id}`);
    return { ok: lessonId ? "Lesson saved." : "Lesson posted." };
  });
}
export async function deleteLesson(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ lessonId: id }), fd, async (d) => {
    const [l] = await db.select().from(t.lessons).where(eq(t.lessons.id, d.lessonId));
    if (!l || !(await staffClass(me, l.classId))) return DENIED;
    await db.delete(t.lessons).where(eq(t.lessons.id, l.id));
    return { ok: "Lesson deleted." };
  });
}
export async function postAssignment(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  const r = z.object({ classId: id, assignmentId: blank(id), categoryId: blank(id), title: line("Title"), instructions: long("Instructions"), skill: blank(skillId), dueOn: day,
    rubric: z.string().max(4000).default(""), maxScore: z.coerce.number("Enter the marks available.").int("Use whole marks.").min(1, "Marks must be 1 or more.").max(1000) });
  return run(r, fd, async ({ assignmentId, rubric: text, ...d }) => {
    const c = await staffClass(me, d.classId), rubric = readRubric(text);
    if (!rubric) return { error: "Write each rubric line as a name, then =, then its marks. For example: Clear method = 4" };
    if (rubric.length) d.maxScore = rubric.reduce((a, x) => a + x.points, 0);
    if (!c || !(await inClass(t.categories, d.categoryId, d.classId))) return DENIED;
    const set = { ...d, rubric, skill: hasMap(c) ? d.skill : null };
    if (assignmentId) {
      const mine = and(eq(t.assignments.id, assignmentId), eq(t.assignments.classId, d.classId)), [old] = await db.select().from(t.assignments).where(mine);
      if (!old) return DENIED;
      const top = await db.select({ score: t.submissions.score }).from(t.submissions).where(eq(t.submissions.assignmentId, assignmentId));
      if (top.some((x) => (x.score ?? 0) > d.maxScore)) return { error: "Some work already has a higher mark than that." };
      if (top.some((x) => x.score !== null) && writeRubric(old.rubric) !== writeRubric(rubric)) return { error: "Some work is already marked, so the rubric can't change." };
      return (await db.update(t.assignments).set(set).where(mine).returning()).length ? { ok: "Assignment saved." } : DENIED;
    }
    if (d.dueOn < today()) return { error: "The due date has already passed." };
    const [a] = await db.insert(t.assignments).values({ ...set, createdBy: me.id }).returning();
    await notifyClass(c.id, `New assignment: ${d.title}`, `/assignments/${a!.id}`);
    return { ok: "Assignment set." };
  });
}
export async function deleteAssignment(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  const r = await run(z.object({ assignmentId: id }), fd, async (d) => {
    const [a] = await db.select().from(t.assignments).where(eq(t.assignments.id, d.assignmentId));
    if (!a || !(await staffClass(me, a.classId))) return DENIED;
    await db.delete(t.assignments).where(eq(t.assignments.id, a.id));
    return { ok: a.classId };
  });
  if (r.ok) redirect(`/classes/${r.ok}/work`);
  return r;
}
export async function submitWork(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("student");
  return run(z.object({ assignmentId: id, body: z.string().trim().max(20000, "Your answer is too long."), file: upload }), fd, async (d) => {
    const [a] = await db.select().from(t.assignments).where(eq(t.assignments.id, d.assignmentId));
    if (!a || !(await findClass(me, a.classId))) return DENIED;
    if (!d.body && !d.file) return { error: "Write an answer or add a file." };
    const saved = await db.transaction(async (tx) => {
      const [s] = await tx.insert(t.submissions).values({ assignmentId: a.id, studentId: me.id, body: d.body })
        .onConflictDoUpdate({ target: [t.submissions.assignmentId, t.submissions.studentId], set: { body: d.body, submittedAt: new Date() }, setWhere: isNull(t.submissions.gradedAt) })
        .returning({ id: t.submissions.id });
      if (s && d.file) {
        await tx.delete(t.files).where(eq(t.files.submissionId, s.id));
        await keepFile(tx, d.file, { classId: a.classId, submissionId: s.id, createdBy: me.id });
      }
      return s;
    });
    return saved ? { ok: "Handed in. You can change it until it is marked.", cheer: true } : { error: "This work has been marked, so it can't be changed." };
  });
}
export async function gradeWork(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  const parts = fd.getAll("part");
  const r = z.object({ submissionId: id, score: z.coerce.number("Enter a mark.").int("Use whole marks.").min(0).default(0), feedback: z.string().trim().max(5000), level: blank(level) });
  return run(r, fd, async (d) => {
    const [x] = await db.select({ s: t.submissions, a: t.assignments }).from(t.submissions)
      .innerJoin(t.assignments, eq(t.assignments.id, t.submissions.assignmentId)).where(eq(t.submissions.id, d.submissionId));
    if (!x || !(await staffClass(me, x.a.classId))) return DENIED;
    let points: number[] | null = null;
    if (x.a.rubric.length) {
      points = parts.map((p) => (typeof p === "string" && /^\d{1,4}$/.test(p) ? Number(p) : -1));
      if (points.length !== x.a.rubric.length || x.a.rubric.some((c, i) => points![i]! < 0 || points![i]! > c.points)) return { error: "Give every rubric line a whole mark within its limit." };
      d.score = points.reduce((a, n) => a + n, 0);
    } else if (!fd.get("score")) return { error: "Enter a mark." };
    if (d.score > x.a.maxScore) return { error: `The highest mark is ${x.a.maxScore}.` };
    await db.transaction(async (tx) => {
      await tx.update(t.submissions).set({ score: d.score, points, feedback: d.feedback || null, gradedAt: new Date() }).where(eq(t.submissions.id, x.s.id));
      if (x.a.skill && d.level !== null) await tx.insert(t.evidence).values({ studentId: x.s.studentId, skill: x.a.skill, level: d.level,
        source: "Marked work", note: `${x.a.title}: ${d.score} out of ${x.a.maxScore}.`, createdBy: me.id });
    });
    await notify([x.s.studentId], `Your work was marked: ${x.a.title}`, `/assignments/${x.a.id}`);
    return { ok: "Marked." };
  });
}
/** Gives 0 to everyone who has not handed in overdue work. */
export async function zeroMissing(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ assignmentId: id }), fd, async (d) => {
    const [a] = await db.select().from(t.assignments).where(eq(t.assignments.id, d.assignmentId));
    if (!a || !(await staffClass(me, a.classId))) return DENIED;
    if (a.dueOn >= today()) return { error: "This work isn't overdue yet." };
    const rows = (await people(a.classId, "student")).map((s) => ({ assignmentId: a.id, studentId: s.id, body: "", submittedAt: null, score: 0, feedback: "Not handed in.", gradedAt: new Date() }));
    if (rows.length) await db.insert(t.submissions).values(rows).onConflictDoNothing();
    return { ok: "Done. You can still change each mark." };
  });
}
export async function saveAttendance(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.looseObject({ classId: id, day }), fd, async (d) => {
    if (!(await staffClass(me, d.classId))) return DENIED;
    if (d.day > today()) return { error: "You can't take attendance for a future day." };
    const rows = [];
    for (const s of await people(d.classId, "student")) {
      const status = z.enum(t.presence.enumValues).safeParse(d[`s-${s.id}`]);
      if (!status.success) return { error: `Choose a mark for ${s.name}.` };
      rows.push({ classId: d.classId, studentId: s.id, day: d.day, status: status.data });
    }
    if (!rows.length) return { error: "This class has no students yet." };
    const was = await db.select().from(t.attendance).where(and(eq(t.attendance.classId, d.classId), eq(t.attendance.day, d.day), eq(t.attendance.status, "absent")));
    await db.insert(t.attendance).values(rows).onConflictDoUpdate({ target: [t.attendance.classId, t.attendance.studentId, t.attendance.day], set: { status: sql`excluded.status` } });
    // Tell a family once, the first time their child is marked absent from this lesson.
    const c = (await staffClass(me, d.classId))!, names = new Map((await people(d.classId, "student")).map((s) => [s.id, s.name]));
    for (const r of rows.filter((r) => r.status === "absent" && !was.some((w) => w.studentId === r.studentId)))
      await notify(await familyOf([r.studentId]), `${names.get(r.studentId)} was marked absent from ${c.subject} on ${showDay(d.day)}`, `/students/${r.studentId}`);
    return { ok: "Attendance saved." };
  });
}
export async function recordEvidence(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ studentId: id, skill: skillId, level, note: line("What you saw", 1000) }), fd, async (d) => {
    if (!(await findStudent(me, d.studentId))) return DENIED;
    await db.insert(t.evidence).values({ ...d, source: "Teacher", createdBy: me.id });
    return { ok: "Saved to the gap map." };
  });
}
export async function saveReport(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ classId: id, studentId: id, body: long("The comment"), approve: z.string().optional() }), fd, async (d) => {
    if (!(await staffClass(me, d.classId)) || !(await enrolled(d.classId, d.studentId))) return DENIED;
    const set = { body: d.body, ...(d.approve ? { approvedAt: new Date(), approvedBy: me.id } : {}) };
    const mine = and(eq(t.reports.classId, d.classId), eq(t.reports.studentId, d.studentId), isNull(t.reports.approvedAt));
    const old = await db.update(t.reports).set(set).where(mine).returning({ id: t.reports.id });
    if (!old.length) await db.insert(t.reports).values({ classId: d.classId, studentId: d.studentId, ...set });
    if (d.approve) await notify([d.studentId, ...(await familyOf([d.studentId]))], "A new report comment is ready", `/students/${d.studentId}`);
    return { ok: d.approve ? "Approved. The family can now see it." : "Draft saved. Only staff can see it." };
  });
}
export async function postAnnouncement(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher");
  return run(z.object({ classId: blank(id), title: line("Title"), body: long("Message") }), fd, async (d) => {
    if (d.classId ? !(await staffClass(me, d.classId)) : me.role !== "admin") return DENIED;
    await db.insert(t.announcements).values({ ...d, schoolId: me.schoolId, createdBy: me.id });
    await notifyClass(d.classId, `Announcement: ${d.title}`, "/home", { families: true, schoolId: me.schoolId, except: me.id });
    return { ok: "Announcement posted." };
  });
}

// ---- Gap check ----
export async function startCheck() {
  const me = await requireUser("student");
  await db.delete(t.checks).where(and(eq(t.checks.studentId, me.id), isNull(t.checks.finishedAt)));
  await db.insert(t.checks).values({ studentId: me.id, state: newCheck() });
  revalidatePath("/check");
}
export async function answerCheck(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("student");
  return run(z.object({ checkId: id, asked: z.coerce.number().int(), choice: z.coerce.number().int().min(0).max(NOT_SURE) }), fd, (d) =>
    db.transaction(async (tx) => {
      const [c] = await tx.select().from(t.checks).where(and(eq(t.checks.id, d.checkId), eq(t.checks.studentId, me.id))).for("update");
      if (!c) return DENIED;
      // A double tap sends the same question twice. Count it once.
      if (c.finishedAt || c.state.asked !== d.asked) return {};
      const state = answer(c.state, d.choice);
      await tx.update(t.checks).set({ state, finishedAt: state.done ? new Date() : null }).where(inArray(t.checks.id, [c.id]));
      if (state.done) await tx.insert(t.evidence).values(state.results.map((r) => ({ ...r, studentId: me.id, source: "Gap check", createdBy: me.id })));
      return {};
    }));
}
