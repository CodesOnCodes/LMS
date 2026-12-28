import { and, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { assignments, classes, events, guardians, members, quizzes } from "@/db/schema";
import { myClasses, type Me } from "./access";

/** The classes whose news and dates this person sees. Parents see their children's. */
export async function followed(me: Me) {
  if (me.role !== "parent") return myClasses(me);
  return db.selectDistinct().from(classes).where(and(eq(classes.schoolId, me.schoolId), inArray(classes.id, db.select({ id: members.classId }).from(members)
    .innerJoin(guardians, eq(guardians.studentId, members.userId)).where(eq(guardians.parentId, me.id)))));
}
export type Entry = { key: string; day: string; time: string | null; title: string; kind: "Assignment" | "Quiz" | "Event"; course: string; href?: string; details?: string; eventId?: string };
export async function agenda(me: Me, from: string, to: string): Promise<Entry[]> {
  const cs = await followed(me), ids = cs.map((c) => c.id), name = new Map(cs.map((c) => [c.id, `${c.name}, ${c.subject}`])), open = me.role !== "parent";
  const [as, qs, es] = await Promise.all([
    ids.length ? db.select().from(assignments).where(and(inArray(assignments.classId, ids), gte(assignments.dueOn, from), lte(assignments.dueOn, to))) : [],
    ids.length ? db.select().from(quizzes).where(and(inArray(quizzes.classId, ids), eq(quizzes.published, true), gte(quizzes.dueOn, from), lte(quizzes.dueOn, to))) : [],
    db.select().from(events).where(and(eq(events.schoolId, me.schoolId), gte(events.day, from), lte(events.day, to), or(isNull(events.classId), ids.length ? inArray(events.classId, ids) : undefined))),
  ]);
  return [
    ...as.map((a) => ({ key: a.id, day: a.dueOn, time: null, title: a.title, kind: "Assignment" as const, course: name.get(a.classId)!, ...(open && { href: `/assignments/${a.id}` }) })),
    ...qs.map((q) => ({ key: q.id, day: q.dueOn, time: null, title: q.title, kind: "Quiz" as const, course: name.get(q.classId)!, ...(open && { href: `/quizzes/${q.id}` }) })),
    ...es.map((e) => ({ key: e.id, day: e.day, time: e.time, title: e.title, kind: "Event" as const, course: e.classId ? name.get(e.classId)! : "Whole school", details: e.details, eventId: me.role === "admin" || (me.role === "teacher" && e.classId) ? e.id : undefined })),
  ].sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? ""));
}
