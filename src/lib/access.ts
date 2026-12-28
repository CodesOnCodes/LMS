import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, evidence, guardians, members, users } from "@/db/schema";
import type { Level, Levels } from "./gaps";

export type Me = { id: string; schoolId: string; role: "admin" | "teacher" | "student" | "parent"; name: string; email: string; mustChangePassword: boolean };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Every page and action goes through these two functions. They return null for
 *  anything the person may not see, including anything in another school. */
export async function findClass(me: Me, id: string) {
  if (!UUID.test(id) || me.role === "parent") return null;
  const [c] = await db.select().from(classes).where(and(eq(classes.id, id), eq(classes.schoolId, me.schoolId)));
  if (!c) return null;
  if (me.role === "admin") return c;
  const [m] = await db.select().from(members).where(and(eq(members.classId, id), eq(members.userId, me.id)));
  return m ? c : null;
}

export async function findStudent(me: Me, id: string) {
  if (!UUID.test(id)) return null;
  const [s] = await db.select({ id: users.id, name: users.name, schoolId: users.schoolId }).from(users)
    .where(and(eq(users.id, id), eq(users.schoolId, me.schoolId), eq(users.role, "student")));
  if (!s) return null;
  if (me.role === "admin" || me.id === id) return s;
  if (me.role === "student") return null;
  const mine = me.role === "parent"
    ? await db.select({ x: guardians.studentId }).from(guardians).where(and(eq(guardians.parentId, me.id), eq(guardians.studentId, id)))
    : await db.select({ x: members.userId }).from(members).where(and(eq(members.userId, id),
        inArray(members.classId, db.select({ id: members.classId }).from(members).where(eq(members.userId, me.id))))).limit(1);
  return mine.length ? s : null;
}

export const isStaff = (me: Me) => me.role === "admin" || me.role === "teacher";

export async function myClasses(me: Me) {
  if (me.role === "parent") return [];
  const q = db.select().from(classes);
  return me.role === "admin"
    ? q.where(eq(classes.schoolId, me.schoolId)).orderBy(classes.grade, classes.name)
    : q.where(and(eq(classes.schoolId, me.schoolId), inArray(classes.id, db.select({ id: members.classId }).from(members).where(eq(members.userId, me.id))))).orderBy(classes.grade, classes.name);
}

export const people = (classId: string, role: "teacher" | "student") =>
  db.select({ id: users.id, name: users.name }).from(members).innerJoin(users, eq(users.id, members.userId))
    .where(and(eq(members.classId, classId), eq(users.role, role), eq(users.active, true))).orderBy(users.name);

/** The newest level per skill for each student. */
export async function levelsFor(ids: string[]) {
  const out = new Map<string, Levels>(ids.map((i) => [i, {}]));
  if (!ids.length) return out;
  const rows = await db.selectDistinctOn([evidence.studentId, evidence.skill], { s: evidence.studentId, k: evidence.skill, l: evidence.level })
    .from(evidence).where(inArray(evidence.studentId, ids)).orderBy(evidence.studentId, evidence.skill, sql`${evidence.createdAt} desc`);
  for (const r of rows) out.get(r.s)![r.k] = r.l as Level;
  return out;
}
