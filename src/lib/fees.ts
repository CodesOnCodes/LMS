import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import type { Me } from "./access";
import { today } from "./dates";

/** Fees this person may see: a school's for its administrators, and their own children's for parents. */
export async function feesFor(me: Me) {
  if (me.role !== "admin" && me.role !== "parent") return [];
  const kids = db.select({ id: t.guardians.studentId }).from(t.guardians).where(eq(t.guardians.parentId, me.id));
  const rows = await db.select({ fee: t.fees, student: t.users.name }).from(t.fees).innerJoin(t.users, eq(t.users.id, t.fees.studentId))
    .where(and(eq(t.fees.schoolId, me.schoolId), me.role === "parent" ? inArray(t.fees.studentId, kids) : undefined)).orderBy(t.fees.dueOn, t.users.name);
  const paid = rows.length ? await db.select().from(t.payments).where(inArray(t.payments.feeId, rows.map((r) => r.fee.id))).orderBy(t.payments.createdAt) : [];
  return rows.map(({ fee, student }) => {
    const payments = paid.filter((p) => p.feeId === fee.id), got = payments.reduce((a, p) => a + (p.voided ? 0 : p.amount), 0), left = fee.amount - got;
    return { ...fee, student, payments, got, left, state: left <= 0 ? "Paid" as const : fee.dueOn < today() ? "Overdue" as const : got ? "Part paid" as const : "Due" as const };
  });
}
