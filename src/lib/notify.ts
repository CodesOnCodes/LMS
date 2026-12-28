import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { guardians, members, notices, users } from "@/db/schema";

export async function notify(ids: string[], text: string, href: string) {
  const to = [...new Set(ids)];
  if (to.length) await db.insert(notices).values(to.map((userId) => ({ userId, text: text.slice(0, 200), href })));
}
export const familyOf = async (students: string[]) => students.length
  ? (await db.select({ id: guardians.parentId }).from(guardians).where(inArray(guardians.studentId, students))).map((x) => x.id) : [];

type Reach = { families?: boolean; schoolId?: string; except?: string };
/** Tells a class's students, and with `families` everyone in it and their parents. No class means the whole school. */
export async function notifyClass(classId: string | null, text: string, href: string, { families, schoolId, except }: Reach = {}) {
  const rows = classId
    ? await db.select({ id: users.id, role: users.role }).from(members).innerJoin(users, eq(users.id, members.userId)).where(and(eq(members.classId, classId), eq(users.active, true)))
    : await db.select({ id: users.id, role: users.role }).from(users).where(and(eq(users.schoolId, schoolId!), eq(users.active, true), ne(users.id, except ?? users.id)));
  const students = rows.filter((r) => r.role === "student").map((r) => r.id);
  const ids = !classId ? rows.map((r) => r.id) : families ? [...rows.map((r) => r.id), ...(await familyOf(students))] : students;
  await notify(ids.filter((i) => i !== except), text, href);
}
