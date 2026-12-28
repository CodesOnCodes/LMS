export type Kind = "choice" | "multi" | "truefalse" | "short" | "written";
export type Answers = Record<string, string[]>;
/** Points per question. null waits for the teacher. */
export type Marks = Record<string, number | null>;
export type Question = { id: string; kind: Kind; right: string[]; points: number };
export const KINDS: Record<Kind, string> = { choice: "One right answer", multi: "Several right answers", truefalse: "True or false", short: "Short answer", written: "Written answer, marked by you" };

const tidy = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
export function markQuiz(qs: Question[], answers: Answers): Marks {
  return Object.fromEntries(qs.map((q) => {
    const a = (answers[q.id] ?? []).filter((x) => x.trim());
    if (!a.length) return [q.id, 0];
    if (q.kind === "written") return [q.id, null];
    const ok = q.kind === "short" ? q.right.some((r) => tidy(r) === tidy(a[0]!)) : new Set(a).size === q.right.length && q.right.every((r) => a.includes(r));
    return [q.id, ok ? q.points : 0];
  }));
}
export const total = (m: Marks): number | null => {
  const v = Object.values(m);
  return v.some((x) => x === null) ? null : v.reduce<number>((a, x) => a + x!, 0);
};
/** When a timed attempt closes. The extra seconds cover a slow connection. */
const GRACE = 20_000;
export const endsAt = (started: Date, minutes: number | null) => (minutes ? new Date(started.getTime() + minutes * 60_000) : null);
export const isOver = (started: Date, minutes: number | null, now = Date.now()) => !!minutes && now > endsAt(started, minutes)!.getTime() + GRACE;
