import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findClass, isStaff, type Me } from "./access";
import { msLeft, phaseNow, podium, type Phase } from "./live-rules";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** The game, for the class's staff and students only. */
export async function findGame(me: Me, id: string) {
  if (!UUID.test(id)) return null;
  const [g] = await db.select().from(t.games).where(eq(t.games.id, id));
  return g && (await findClass(me, g.classId)) ? g : null;
}
export type View = {
  phase: Phase; place: number; total: number; title: string; seconds: number; left: number; players: number;
  ask?: { prompt: string; options: string[] }; right?: number;
  // For a student
  mine?: number; score?: number;
  // For the teacher's screen, which the whole class can see
  names?: string[]; answered?: number; counts?: number[]; podium?: ReturnType<typeof podium>; share?: number | null; again?: string[];
};
/** What one person may know right now. The right answer is left out until the question has closed. */
export async function viewOf(me: Me, g: typeof t.games.$inferSelect): Promise<View> {
  const phase = phaseNow(g), q = g.questions[g.place], staff = isStaff(me);
  const [who, all] = await Promise.all([
    db.select({ id: t.users.id, name: t.users.name }).from(t.players).innerJoin(t.users, eq(t.users.id, t.players.studentId)).where(eq(t.players.gameId, g.id)).orderBy(t.users.name),
    db.select().from(t.taps).where(eq(t.taps.gameId, g.id)),
  ]);
  const taps = all.filter((x) => x.place <= g.place), ok = (x: { place: number; choice: number }) => g.questions[x.place]!.right === x.choice, here = taps.filter((x) => x.place === g.place);
  const v: View = { phase, place: g.place, total: g.questions.length, title: g.title, seconds: g.seconds, left: msLeft(g), players: who.length };
  if (q && (phase === "ask" || phase === "show")) v.ask = { prompt: q.prompt, options: q.options };
  if (q && phase === "show") v.right = q.right;
  if (!staff) {
    v.mine = here.find((x) => x.studentId === me.id)?.choice;
    // Counting the open question would give its answer away.
    v.score = taps.filter((x) => x.studentId === me.id && (phase !== "ask" || x.place < g.place) && ok(x)).length;
    return v;
  }
  if (phase === "lobby") v.names = who.map((w) => w.name);
  v.answered = here.length;
  if (q && phase === "show") v.counts = q.options.map((_, i) => here.filter((x) => x.choice === i).length);
  if (phase === "over") {
    v.podium = podium(who.map((w) => ({ name: w.name, score: taps.filter((x) => x.studentId === w.id && ok(x)).length })));
    v.share = taps.length ? (100 * taps.filter(ok).length) / taps.length : null;
    v.again = g.questions.slice(0, g.place + 1).filter((_, i) => { const a = taps.filter((x) => x.place === i); return a.length > 0 && a.filter(ok).length / a.length < 0.6; }).map((x) => x.prompt);
  }
  return v;
}
/** Games a student could join now. One left open is forgotten after three hours. */
export async function openGames(classIds: string[]) {
  if (!classIds.length) return [];
  return (await db.select({ id: t.games.id, title: t.games.title, phase: t.games.phase, classId: t.games.classId, createdAt: t.games.createdAt }).from(t.games).where(and(inArray(t.games.classId, classIds), inArray(t.games.phase, ["lobby", "ask", "show"])))).filter((g) => Date.now() - g.createdAt.getTime() < 3 * 36e5);
}
