import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { levelsFor } from "./access";
import { addDays, today } from "./dates";
import { firstStep } from "./gaps";
import { gradebook } from "./grades";

export type Facts = { lessons: number; away: number; missing: number; low: { subject: string; grade: number }[] };
/** Plain reasons to check in with a child, or none. Every reason can be traced to something a teacher recorded. */
export function reasons(f: Facts): string[] {
  return [
    f.away >= 3 && f.away / f.lessons > 0.1 ? `Absent from ${f.away} of ${f.lessons} lessons` : "",
    f.missing >= 2 ? `${f.missing} pieces of work not handed in` : "",
    ...f.low.map((l) => `${Math.round(l.grade)}% in ${l.subject}`),
  ].filter(Boolean);
}
/** Students in these classes who may need help, those with the most reasons first. Looks at the last 30 days. */
export async function watchList(classes: { id: string; subject: string }[]) {
  const ids = classes.map((c) => c.id), from = addDays(today(), -30);
  if (!ids.length) return [];
  const joined = await db.select({ classId: t.members.classId, id: t.users.id, name: t.users.name }).from(t.members).innerJoin(t.users, eq(t.users.id, t.members.userId)).where(and(inArray(t.members.classId, ids), eq(t.users.role, "student"), eq(t.users.active, true)));
  const kids = [...new Map(joined.map((j) => [j.id, { id: j.id, name: j.name }])).values()];
  if (!kids.length) return [];
  const [att, due] = await Promise.all([
    db.select().from(t.attendance).where(and(inArray(t.attendance.classId, ids), gte(t.attendance.day, from))),
    db.select().from(t.assignments).where(and(inArray(t.assignments.classId, ids), gte(t.assignments.dueOn, from), lt(t.assignments.dueOn, today()))),
  ]);
  const sent = due.length ? await db.select().from(t.submissions).where(inArray(t.submissions.assignmentId, due.map((a) => a.id))) : [], handed = new Set(sent.filter((s) => s.submittedAt).map((s) => `${s.assignmentId} ${s.studentId}`));
  const books: { subject: string; id: string; g: Awaited<ReturnType<typeof gradebook>> }[] = [];
  // A few at a time, so one page never takes every database connection.
  for (let i = 0; i < classes.length; i += 3) books.push(...await Promise.all(classes.slice(i, i + 3).map(async (c) => ({ subject: c.subject, id: c.id, g: await gradebook(c.id, joined.filter((j) => j.classId === c.id).map((j) => j.id)) }))));
  const levels = await levelsFor(kids.map((k) => k.id));
  return kids.map((k) => {
    const mine = joined.filter((j) => j.id === k.id).map((j) => j.classId), seen = att.filter((a) => a.studentId === k.id);
    const why = reasons({
      lessons: seen.length, away: seen.filter((a) => a.status === "absent").length,
      missing: due.filter((a) => mine.includes(a.classId) && !handed.has(`${a.id} ${k.id}`)).length,
      low: books.filter((b) => mine.includes(b.id)).flatMap((b) => { const grade = b.g.overall(k.id); return grade !== null && grade < 50 ? [{ subject: b.subject, grade }] : []; }),
    });
    return { ...k, why, next: firstStep(levels.get(k.id)!) };
  }).filter((k) => k.why.length).sort((a, b) => b.why.length - a.why.length || a.name.localeCompare(b.name));
}
