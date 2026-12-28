import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { findClass, findStudent, type Me } from "./access";

const COOKIE = "session", DAYS = 14;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url"), expiresAt = new Date(Date.now() + DAYS * 864e5);
  await db.insert(sessions).values({ tokenHash: hash(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: expiresAt });
}
export async function endSession() {
  const jar = await cookies(), t = jar.get(COOKIE)?.value;
  if (t) await db.delete(sessions).where(eq(sessions.tokenHash, hash(t)));
  jar.delete(COOKIE);
}
export const currentUser = cache(async (): Promise<Me | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const [u] = await db.select({ id: users.id, schoolId: users.schoolId, role: users.role, name: users.name, email: users.email, mustChangePassword: users.mustChangePassword })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hash(t)), gt(sessions.expiresAt, new Date()), eq(users.active, true)));
  return u ?? null;
});
/** The signed-in person. Sends everyone else to sign in, and people with a temporary password to change it. */
export async function requireUser(...roles: Me["role"][]): Promise<Me> {
  const me = await currentUser();
  if (!me) redirect("/login");
  if (me.mustChangePassword) redirect("/account");
  if (roles.length && !roles.includes(me.role)) notFound();
  return me;
}
export const classOr404 = async (me: Me, id: string) => (await findClass(me, id)) ?? notFound();
export const studentOr404 = async (me: Me, id: string) => (await findStudent(me, id)) ?? notFound();
