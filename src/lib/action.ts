import "server-only";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { findClass, isStaff, people, type Me } from "./access";
import { isRealDay } from "./dates";
import type { FormState } from "./form";
import { isSkill } from "./skills";

export const line = (label: string, max = 160) => z.string().trim().min(1, `${label} is needed.`).max(max, `${label} is too long.`);
export const long = (label: string) => line(label, 20000);
export const id = z.uuid("Choose an item from the list.");
export const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
export const newPassword = z.string().min(10, "Use at least 10 characters for the password.").max(200);
export const skillId = z.string().refine(isSkill, "Choose a skill.");
export const level = z.enum(["0", "1", "2"], "Choose a level.").transform((x) => Number(x) as 0 | 1 | 2);
export const day = z.string().refine(isRealDay, "Enter a valid date.");
export const blank = <T extends z.ZodType>(s: T) => z.preprocess((v) => (v === "" || v === undefined ? null : v), s.nullable());
export const DENIED: FormState = { error: "You don't have access to that." };

export async function run<T>(schema: z.ZodType<T>, fd: FormData, fn: (d: T) => Promise<FormState>): Promise<FormState> {
  const p = schema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]!.message };
  const out = await fn(p.data);
  if (!out.error) revalidatePath("/", "layout");
  return out;
}
export const staffClass = async (me: Me, classId: string) => (isStaff(me) ? findClass(me, classId) : null);
export const inSchool = async (me: Me, userId: string) =>
  (await db.select().from(users).where(and(eq(users.id, userId), eq(users.schoolId, me.schoolId))))[0];
export const enrolled = async (classId: string, studentId: string) => (await people(classId, "student")).some((p) => p.id === studentId);
