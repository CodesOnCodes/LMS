"use server";
import { and, count, eq, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findClass, isStaff } from "@/lib/access";
import { blank, day, DENIED, id, line, long, run, staffClass } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { contacts } from "@/lib/contacts";
import { today } from "@/lib/dates";
import { keepFile, tooBig } from "@/lib/files";
import type { FormState } from "@/lib/form";
import { notify, notifyClass } from "@/lib/notify";
import { closeAttempt } from "@/lib/attempts";
import { isOver, total, type Answers } from "@/lib/quiz";

const staff = () => requireUser("admin", "teacher");
const whole = (label: string, min: number, max: number) => z.coerce.number(`Enter ${label}.`).int("Use a whole number.").min(min, `Enter ${label} from ${min} to ${max}.`).max(max, `Enter ${label} from ${min} to ${max}.`);

// ---- Course set-up ----
export async function saveAbout(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ classId: id, about: z.string().trim().max(20000, "That is too long.") }), fd, async (d) => {
    if (!(await staffClass(me, d.classId))) return DENIED;
    await db.update(t.classes).set({ about: d.about }).where(eq(t.classes.id, d.classId));
    return { ok: "Saved." };
  });
}
export async function addModule(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ classId: id, title: line("Unit name") }), fd, async (d) => {
    if (!(await staffClass(me, d.classId))) return DENIED;
    await db.insert(t.modules).values(d);
    return { ok: "Unit added." };
  });
}
export async function deleteModule(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ moduleId: id }), fd, async (d) => {
    const [m] = await db.select().from(t.modules).where(eq(t.modules.id, d.moduleId));
    if (!m || !(await staffClass(me, m.classId))) return DENIED;
    await db.delete(t.modules).where(eq(t.modules.id, m.id));
    return { ok: "Unit removed. Its lessons are kept." };
  });
}
export async function setLessonDone(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("student");
  return run(z.object({ lessonId: id, done: z.enum(["yes", "no"]) }), fd, async (d) => {
    const [l] = await db.select().from(t.lessons).where(eq(t.lessons.id, d.lessonId));
    if (!l || !(await findClass(me, l.classId))) return DENIED;
    if (d.done === "yes") await db.insert(t.lessonsDone).values({ lessonId: l.id, studentId: me.id }).onConflictDoNothing();
    else await db.delete(t.lessonsDone).where(and(eq(t.lessonsDone.lessonId, l.id), eq(t.lessonsDone.studentId, me.id)));
    return { cheer: d.done === "yes" };
  });
}
export async function addFile(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ classId: id, file: z.instanceof(File).refine((f) => f.size > 0, "Choose a file.").refine((f) => !tooBig(f), "Files can be up to 10 MB.") }), fd, async (d) => {
    if (!(await staffClass(me, d.classId))) return DENIED;
    await db.transaction((tx) => keepFile(tx, d.file, { classId: d.classId, createdBy: me.id }));
    return { ok: "File added." };
  });
}
export async function deleteFile(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ fileId: id }), fd, async (d) => {
    const [f] = await db.select().from(t.files).where(and(eq(t.files.id, d.fileId), isNull(t.files.submissionId), isNull(t.files.pieceId)));
    if (!f || !(await staffClass(me, f.classId))) return DENIED;
    await db.delete(t.files).where(eq(t.files.id, f.id));
    return { ok: "File deleted." };
  });
}
export async function addCategory(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ classId: id, name: line("Name", 60), weight: whole("a weight", 1, 100) }), fd, async (d) => {
    if (!(await staffClass(me, d.classId))) return DENIED;
    await db.insert(t.categories).values(d);
    return { ok: "Added." };
  });
}
export async function deleteCategory(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ categoryId: id }), fd, async (d) => {
    const [c] = await db.select().from(t.categories).where(eq(t.categories.id, d.categoryId));
    if (!c || !(await staffClass(me, c.classId))) return DENIED;
    await db.delete(t.categories).where(eq(t.categories.id, c.id));
    return { ok: "Removed. Its marks are kept." };
  });
}

// ---- Quizzes ----
const staffQuiz = async (me: Parameters<typeof staffClass>[0], quizId: string) => {
  const [q] = await db.select().from(t.quizzes).where(eq(t.quizzes.id, quizId));
  return q && (await staffClass(me, q.classId)) ? q : null;
};
export async function createQuiz(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  const r = await run(z.object({ classId: id, categoryId: blank(id), title: line("Title"), instructions: z.string().trim().max(5000), dueOn: day, minutes: blank(whole("minutes", 1, 300)), tries: whole("tries", 1, 10) }), fd, async (d) => {
    if (!(await staffClass(me, d.classId))) return DENIED;
    if (d.dueOn < today()) return { error: "The due date has already passed." };
    if (d.categoryId && !(await db.select().from(t.categories).where(and(eq(t.categories.id, d.categoryId), eq(t.categories.classId, d.classId)))).length) return DENIED;
    const [q] = await db.insert(t.quizzes).values(d).returning();
    return { ok: q!.id };
  });
  if (r.ok) redirect(`/quizzes/${r.ok}`);
  return r;
}
export async function addQuestion(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  const r = z.object({ quizId: id, kind: z.enum(t.questionKind.enumValues), prompt: line("Question", 2000), points: whole("points", 1, 100), options: z.string().max(4000).default(""), truth: z.enum(["0", "1"]).default("0") });
  return run(r, fd, async (d) => {
    const q = await staffQuiz(me, d.quizId);
    if (!q) return DENIED;
    if (q.published) return { error: "Unpublish the quiz before changing its questions." };
    const lines = d.options.split("\n").map((x) => x.trim()).filter(Boolean);
    let options: string[] = [], right: string[] = [];
    if (d.kind === "truefalse") { options = ["True", "False"]; right = [d.truth]; }
    else if (d.kind === "short") { right = lines; if (!right.length) return { error: "Write at least one accepted answer." }; }
    else if (d.kind !== "written") {
      options = lines.map((x) => x.replace(/^\*\s*/, ""));
      right = lines.flatMap((x, i) => (x.startsWith("*") ? [String(i)] : []));
      if (options.length < 2 || options.some((x) => !x)) return { error: "Write at least two options, one on each line." };
      if (d.kind === "choice" ? right.length !== 1 : !right.length) return { error: d.kind === "choice" ? "Put a * in front of the one right option." : "Put a * in front of each right option." };
    }
    await db.insert(t.questions).values({ quizId: q.id, kind: d.kind, prompt: d.prompt, points: d.points, options, right });
    return { ok: "Question added." };
  });
}
export async function deleteQuestion(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ quizId: id, questionId: id }), fd, async (d) => {
    const q = await staffQuiz(me, d.quizId);
    if (!q) return DENIED;
    if (q.published) return { error: "Unpublish the quiz before changing its questions." };
    await db.delete(t.questions).where(and(eq(t.questions.id, d.questionId), eq(t.questions.quizId, q.id)));
    return { ok: "Question removed." };
  });
}
export async function publishQuiz(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ quizId: id, publish: z.enum(["yes", "no"]) }), fd, async (d) => {
    const q = await staffQuiz(me, d.quizId);
    if (!q) return DENIED;
    const of = async (x: typeof t.questions | typeof t.attempts) => (await db.select({ n: count() }).from(x).where(eq(x.quizId, q.id)))[0]!.n;
    if (d.publish === "yes" && !(await of(t.questions))) return { error: "Add a question first." };
    if (d.publish === "no" && (await of(t.attempts))) return { error: "Students have already started this quiz, so it has to stay published." };
    await db.update(t.quizzes).set({ published: d.publish === "yes" }).where(eq(t.quizzes.id, q.id));
    if (d.publish === "yes" && !q.published) await notifyClass(q.classId, `New quiz: ${q.title}`, `/quizzes/${q.id}`);
    return { ok: d.publish === "yes" ? "Published. Students can take it now." : "Unpublished." };
  });
}
export async function deleteQuiz(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  const r = await run(z.object({ quizId: id }), fd, async (d) => {
    const q = await staffQuiz(me, d.quizId);
    if (!q) return DENIED;
    await db.delete(t.quizzes).where(eq(t.quizzes.id, q.id));
    return { ok: q.classId };
  });
  if (r.ok) redirect(`/classes/${r.ok}/work`);
  return r;
}
export async function startQuiz(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("student");
  return run(z.object({ quizId: id }), fd, (d) => db.transaction(async (tx) => {
    // Locking the student's row stops two quick taps from using up two tries.
    await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, me.id)).for("update");
    const [q] = await tx.select().from(t.quizzes).where(and(eq(t.quizzes.id, d.quizId), eq(t.quizzes.published, true)));
    if (!q || !(await findClass(me, q.classId))) return DENIED;
    const mine = await tx.select().from(t.attempts).where(and(eq(t.attempts.quizId, q.id), eq(t.attempts.studentId, me.id)));
    if (mine.some((a) => !a.submittedAt)) return {};
    if (q.dueOn < today()) return { error: "This quiz has closed." };
    if (mine.length >= q.tries) return { error: "You have used all your tries." };
    await tx.insert(t.attempts).values({ quizId: q.id, studentId: me.id });
    return {};
  }));
}
const myAttempt = async (attemptId: string, studentId: string) =>
  (await db.select({ a: t.attempts, q: t.quizzes }).from(t.attempts).innerJoin(t.quizzes, eq(t.quizzes.id, t.attempts.quizId)).where(and(eq(t.attempts.id, attemptId), eq(t.attempts.studentId, studentId), isNull(t.attempts.submittedAt))))[0];
const answersShape = z.record(z.uuid(), z.array(z.string().max(10000)).max(20));
/** Saves as the student goes, so a lost connection or an expired timer never loses work. */
export async function saveAnswers(attemptId: string, answers: Answers): Promise<FormState> {
  const me = await requireUser("student"), ok = id.safeParse(attemptId).success && answersShape.safeParse(answers).success;
  const x = ok ? await myAttempt(attemptId, me.id) : undefined;
  if (!x || isOver(x.a.startedAt, x.q.minutes)) return { error: "This quiz has ended." };
  await db.update(t.attempts).set({ answers }).where(and(eq(t.attempts.id, attemptId), isNull(t.attempts.submittedAt)));
  return {};
}
export async function submitQuiz(attemptId: string, answers: Answers): Promise<FormState> {
  const saved = await saveAnswers(attemptId, answers);
  const me = await requireUser("student"), x = id.safeParse(attemptId).success ? await myAttempt(attemptId, me.id) : undefined;
  if (x) await closeAttempt(x.a.id);
  revalidatePath("/", "layout");
  return x ? {} : saved;
}
export async function markWritten(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ attemptId: id, questionId: id, points: whole("points", 0, 100) }), fd, (d) => db.transaction(async (tx) => {
    const [a] = await tx.select().from(t.attempts).where(eq(t.attempts.id, d.attemptId)).for("update");
    const quiz = a && (await staffQuiz(me, a.quizId));
    const [q] = quiz ? await tx.select().from(t.questions).where(and(eq(t.questions.id, d.questionId), eq(t.questions.quizId, quiz.id))) : [];
    if (!a?.marks || !quiz || q?.kind !== "written") return DENIED;
    if (d.points > q.points) return { error: `The highest mark is ${q.points}.` };
    const marks = { ...a.marks, [q.id]: d.points }, score = total(marks);
    await tx.update(t.attempts).set({ marks, score }).where(eq(t.attempts.id, a.id));
    if (score !== null && a.score === null) await notify([a.studentId], `Your quiz was marked: ${quiz.title}`, `/quizzes/${quiz.id}`);
    return { ok: "Marked." };
  }));
}

// ---- Discussions ----
export async function startTopic(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher", "student");
  const r = await run(z.object({ classId: id, title: line("Title"), body: long("Message") }), fd, async (d) => {
    if (!(await findClass(me, d.classId))) return DENIED;
    const [x] = await db.insert(t.topics).values({ ...d, createdBy: me.id }).returning();
    return { ok: x!.id };
  });
  if (r.ok) redirect(`/discussions/${r.ok}`);
  return r;
}
export async function reply(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser("admin", "teacher", "student");
  return run(z.object({ topicId: id, body: long("Reply") }), fd, async (d) => {
    const [x] = await db.select().from(t.topics).where(eq(t.topics.id, d.topicId));
    if (!x || !(await findClass(me, x.classId))) return DENIED;
    if (x.locked && !isStaff(me)) return { error: "This discussion is closed." };
    await db.insert(t.posts).values({ ...d, createdBy: me.id });
    if (x.createdBy !== me.id) await notify([x.createdBy], `${me.name} replied: ${x.title}`, `/discussions/${x.id}`);
    return { ok: "Reply posted." };
  });
}
export async function moderate(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  let gone = "";
  const r = await run(z.object({ topicId: id, postId: blank(id), do: z.enum(["pin", "unpin", "lock", "unlock", "remove"]) }), fd, async (d) => {
    const [x] = await db.select().from(t.topics).where(eq(t.topics.id, d.topicId));
    if (!x || !(await staffClass(me, x.classId))) return DENIED;
    const here = eq(t.topics.id, x.id);
    if (d.do === "remove" && d.postId) await db.update(t.posts).set({ removed: true }).where(and(eq(t.posts.id, d.postId), eq(t.posts.topicId, x.id)));
    else if (d.do === "remove") { await db.delete(t.topics).where(here); gone = x.classId; }
    else if (d.do === "pin" || d.do === "unpin") await db.update(t.topics).set({ pinned: d.do === "pin" }).where(here);
    else await db.update(t.topics).set({ locked: d.do === "lock" }).where(here);
    return { ok: "Done." };
  });
  if (gone) redirect(`/classes/${gone}/discussions`);
  return r;
}

// ---- Messages, calendar and notices ----
export async function sendMessage(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser();
  return run(z.object({ to: id, body: line("Message", 5000) }), fd, async (d) => {
    if (!(await contacts(me)).some((c) => c.id === d.to)) return { error: "You can't message this person." };
    const [aId, bId] = [me.id, d.to].sort() as [string, string];
    await db.insert(t.conversations).values({ schoolId: me.schoolId, aId, bId }).onConflictDoNothing();
    const [c] = await db.select().from(t.conversations).where(and(eq(t.conversations.aId, aId), eq(t.conversations.bId, bId)));
    await db.insert(t.messages).values({ conversationId: c!.id, senderId: me.id, body: d.body });
    return { ok: "Sent." };
  });
}
/** Called when a conversation is on screen. */
export async function readMessages(conversationId: string) {
  const me = await requireUser();
  if (!id.safeParse(conversationId).success) return;
  const [c] = await db.select().from(t.conversations).where(eq(t.conversations.id, conversationId));
  if (!c || (c.aId !== me.id && c.bId !== me.id)) return;
  await db.update(t.messages).set({ readAt: new Date() }).where(and(eq(t.messages.conversationId, c.id), ne(t.messages.senderId, me.id), isNull(t.messages.readAt)));
  revalidatePath("/", "layout");
}
export async function readNotices() {
  const me = await requireUser();
  await db.update(t.notices).set({ readAt: new Date() }).where(and(eq(t.notices.userId, me.id), isNull(t.notices.readAt)));
  revalidatePath("/", "layout");
}
export async function addEvent(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ classId: blank(id), title: line("Title"), details: z.string().trim().max(2000), day, time: blank(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time.")) }), fd, async (d) => {
    if (d.classId ? !(await staffClass(me, d.classId)) : me.role !== "admin") return DENIED;
    await db.insert(t.events).values({ ...d, schoolId: me.schoolId });
    return { ok: "Added to the calendar." };
  });
}
export async function deleteEvent(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  return run(z.object({ eventId: id }), fd, async (d) => {
    const [e] = await db.select().from(t.events).where(and(eq(t.events.id, d.eventId), eq(t.events.schoolId, me.schoolId)));
    if (!e || (e.classId ? !(await staffClass(me, e.classId)) : me.role !== "admin")) return DENIED;
    await db.delete(t.events).where(eq(t.events.id, e.id));
    return { ok: "Removed." };
  });
}
