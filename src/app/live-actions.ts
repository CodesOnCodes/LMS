"use server";
import { and, count, eq, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isStaff } from "@/lib/access";
import { DENIED, id, run, staffClass } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { today } from "@/lib/dates";
import type { FormState } from "@/lib/form";
import { findGame } from "@/lib/live";
import { next, phaseNow, playable } from "@/lib/live-rules";
import { notifyClass } from "@/lib/notify";

const staff = () => requireUser("admin", "teacher");
export async function startLive(_: FormState, fd: FormData): Promise<FormState> {
  const me = await staff();
  let to = "";
  const r = await run(z.object({ quizId: id, seconds: z.enum(["15", "30", "60"], "Choose a time.").transform(Number) }), fd, async (d) => {
    const [q] = await db.select().from(t.quizzes).where(eq(t.quizzes.id, d.quizId));
    if (!q || !(await staffClass(me, q.classId))) return DENIED;
    if (q.published && q.dueOn >= today()) return { error: "This quiz is still open for marks, and a live game would show the answers. Unpublish it or wait until it closes." };
    const questions = playable(await db.select().from(t.questions).where(eq(t.questions.quizId, q.id)).orderBy(t.questions.createdAt));
    if (!questions.length) return { error: "Add at least one question with a single right answer, or a true or false one." };
    to = await db.transaction(async (tx) => {
      await tx.update(t.games).set({ phase: "over" }).where(and(eq(t.games.classId, q.classId), ne(t.games.phase, "over")));
      return (await tx.insert(t.games).values({ classId: q.classId, title: q.title, questions, seconds: d.seconds, createdBy: me.id }).returning())[0]!.id;
    });
    await notifyClass(q.classId, `Live quiz starting: ${q.title}`, `/live/${to}`);
    return {};
  });
  if (to) redirect(`/live/${to}`);
  return r;
}
export async function joinLive(gameId: string): Promise<void> {
  const me = await requireUser("student"), g = await findGame(me, gameId);
  if (g && g.phase !== "over") await db.insert(t.players).values({ gameId: g.id, studentId: me.id }).onConflictDoNothing();
}
const GONE = { error: "Time is up for that question." };
/** The first tap counts. `place` stops a late tap from landing on the next question. */
export async function tapLive(gameId: string, place: number, choice: number): Promise<FormState> {
  const me = await requireUser("student"), found = await findGame(me, gameId);
  if (!found) return DENIED;
  return db.transaction(async (tx) => {
    const [g] = await tx.select().from(t.games).where(eq(t.games.id, found.id)).for("update");
    if (!g || g.place !== place || phaseNow(g) !== "ask") return GONE;
    if (!Number.isInteger(choice) || choice < 0 || choice >= g.questions[place]!.options.length) return { error: "Choose one of the answers." };
    await tx.insert(t.players).values({ gameId: g.id, studentId: me.id }).onConflictDoNothing();
    await tx.insert(t.taps).values({ gameId: g.id, studentId: me.id, place, choice }).onConflictDoNothing();
    const [[a], [p]] = [await tx.select({ n: count() }).from(t.taps).where(and(eq(t.taps.gameId, g.id), eq(t.taps.place, place))), await tx.select({ n: count() }).from(t.players).where(eq(t.players.gameId, g.id))];
    if (a!.n >= p!.n) await tx.update(t.games).set({ phase: "show" }).where(eq(t.games.id, g.id));
    return {};
  });
}
/** Moves on from what the teacher is looking at. A double tap, or a second screen, can't skip a question. */
export async function stepLive(gameId: string, place: number, phase: string): Promise<FormState> {
  const me = await staff(), found = await findGame(me, gameId);
  if (!found || !isStaff(me)) return DENIED;
  await db.transaction(async (tx) => {
    const [g] = await tx.select().from(t.games).where(eq(t.games.id, found.id)).for("update");
    if (!g || g.place !== place || phaseNow(g) !== phase) return;
    const to = next(g);
    await tx.update(t.games).set({ ...to, askedAt: to.phase === "ask" ? new Date() : g.askedAt }).where(eq(t.games.id, g.id));
  });
  return {};
}
export async function endLive(gameId: string): Promise<FormState> {
  const me = await staff(), found = await findGame(me, gameId);
  if (!found) return DENIED;
  await db.transaction(async (tx) => {
    const [g] = await tx.select().from(t.games).where(eq(t.games.id, found.id)).for("update");
    // A question cut short doesn't count.
    if (g && g.phase !== "over") await tx.update(t.games).set({ phase: "over", place: phaseNow(g) === "ask" ? g.place - 1 : g.place }).where(eq(t.games.id, g.id));
  });
  return {};
}
