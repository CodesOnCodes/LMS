import { and, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { guardians, members, users } from "@/db/schema";
import type { Me } from "./access";

/** Who this person may message. Children can write only to their own teachers, never to each other. */
export async function contacts(me: Me) {
  const cols = { id: users.id, name: users.name, role: users.role };
  const here = and(eq(users.schoolId, me.schoolId), eq(users.active, true), ne(users.id, me.id));
  const classmates = (ids: string[]) => db.select({ id: members.userId }).from(members).where(inArray(members.classId, db.select({ id: members.classId }).from(members).where(inArray(members.userId, ids))));
  const find = (w: ReturnType<typeof or>) => db.select(cols).from(users).where(and(here, w)).orderBy(users.name);
  if (me.role === "admin") return find(undefined);
  if (me.role === "student") return find(and(eq(users.role, "teacher"), inArray(users.id, classmates([me.id]))));
  if (me.role === "teacher") {
    const mine = classmates([me.id]);
    return find(or(inArray(users.role, ["admin", "teacher"]), and(eq(users.role, "student"), inArray(users.id, mine)),
      inArray(users.id, db.select({ id: guardians.parentId }).from(guardians).where(inArray(guardians.studentId, mine)))));
  }
  const kids = (await db.select({ id: guardians.studentId }).from(guardians).where(eq(guardians.parentId, me.id))).map((k) => k.id);
  return find(or(eq(users.role, "admin"), kids.length ? and(eq(users.role, "teacher"), inArray(users.id, classmates(kids))) : undefined));
}
