import { eq, and, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
/** Everyone who may collect these children: their linked parents, then the people the family added. */
export async function collectorsFor(ids: string[]) {
  if (!ids.length) return [];
  const [parents, added] = await Promise.all([
    db.select({ studentId: t.guardians.studentId, id: t.users.id, name: t.users.name }).from(t.guardians).innerJoin(t.users, eq(t.users.id, t.guardians.parentId)).where(and(inArray(t.guardians.studentId, ids), eq(t.users.active, true))).orderBy(t.users.name),
    db.select().from(t.collectors).where(inArray(t.collectors.studentId, ids)).orderBy(t.collectors.createdAt),
  ]);
  return [...parents.map((p) => ({ key: `parent:${p.id}`, studentId: p.studentId, name: p.name, relation: "parent", phone: "", id: "" })), ...added.map((c) => ({ key: `added:${c.id}`, studentId: c.studentId, name: c.name, relation: c.relation, phone: c.phone, id: c.id }))];
}
