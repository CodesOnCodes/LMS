export type LiveQuestion = { prompt: string; options: string[]; right: number };
export type Phase = "lobby" | "ask" | "show" | "over";
type Game = { phase: Phase; place: number; askedAt: Date | null; seconds: number; questions: LiveQuestion[] };

/** Only questions answered with a single tap can be played live. */
export const playable = (qs: { kind: string; prompt: string; options: string[]; right: string[] }[]): LiveQuestion[] =>
  qs.filter((q) => (q.kind === "choice" || q.kind === "truefalse") && q.right.length === 1).map((q) => ({ prompt: q.prompt, options: q.options, right: Number(q.right[0]) }));
export const msLeft = (g: Game, now = Date.now()) => (g.phase === "ask" && g.askedAt ? Math.max(0, g.askedAt.getTime() + g.seconds * 1000 - now) : 0);
/** A question whose time has run out is already being shown, even if no one has pressed anything. */
export const phaseNow = (g: Game, now = Date.now()): Phase => (g.phase === "ask" && msLeft(g, now) === 0 ? "show" : g.phase);
export function next(g: Game, now = Date.now()): { phase: Phase; place: number } {
  const p = phaseNow(g, now);
  if (p === "ask") return { phase: "show", place: g.place };
  if (p === "over" || g.place + 1 >= g.questions.length) return { phase: "over", place: g.place };
  return { phase: "ask", place: g.place + 1 };
}
/** The first three places. Children with the same score share one. */
export function podium(scores: { name: string; score: number }[]) {
  const levels = [...new Set(scores.map((s) => s.score))].filter((x) => x > 0).sort((a, b) => b - a).slice(0, 3);
  return levels.map((score, i) => ({ rank: i + 1, score, names: scores.filter((s) => s.score === score).map((s) => s.name).sort() }));
}
