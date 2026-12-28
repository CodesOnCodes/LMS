import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { myClasses, people, type Me } from "./access";

export const childrenOf = (me: Me) => db.select({ id: t.users.id, name: t.users.name }).from(t.guardians).innerJoin(t.users, eq(t.users.id, t.guardians.studentId))
  .where(and(eq(t.guardians.parentId, me.id), eq(t.users.schoolId, me.schoolId))).orderBy(t.users.name);
/** The students a slip is about. */
export const slipStudents = (s: { schoolId: string; classId: string | null }) => s.classId ? people(s.classId, "student")
  : db.select({ id: t.users.id, name: t.users.name }).from(t.users).where(and(eq(t.users.schoolId, s.schoolId), eq(t.users.role, "student"), eq(t.users.active, true))).orderBy(t.users.name);
/** Slips a parent has been sent, one row for each child, with any answer. */
export async function slipsForParent(me: Me) {
  const kids = await childrenOf(me);
  if (!kids.length) return [];
  const ids = kids.map((k) => k.id), joined = await db.select().from(t.members).where(inArray(t.members.userId, ids)), cs = [...new Set(joined.map((j) => j.classId))];
  const list = await db.select().from(t.slips).where(and(eq(t.slips.schoolId, me.schoolId), or(isNull(t.slips.classId), cs.length ? inArray(t.slips.classId, cs) : undefined))).orderBy(desc(t.slips.createdAt));
  const said = list.length ? await db.select().from(t.slipAnswers).where(and(inArray(t.slipAnswers.studentId, ids), inArray(t.slipAnswers.slipId, list.map((s) => s.id)))) : [];
  return list.flatMap((slip) => kids.filter((k) => !slip.classId || joined.some((j) => j.userId === k.id && j.classId === slip.classId)).map((kid) => ({ slip, kid, answer: said.find((a) => a.slipId === slip.id && a.studentId === kid.id) })));
}
/** Slips a member of staff can follow up. Only administrators see whole-school ones. */
export async function slipsForStaff(me: Me) {
  const ids = (await myClasses(me)).map((c) => c.id);
  if (me.role !== "admin" && !ids.length) return [];
  return db.select().from(t.slips).where(and(eq(t.slips.schoolId, me.schoolId), me.role === "admin" ? undefined : inArray(t.slips.classId, ids))).orderBy(desc(t.slips.createdAt));
}
