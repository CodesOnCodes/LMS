import { SKILLS, skill } from "./skills";

/** 0 gap, 1 shaky, 2 secure. A missing skill has not been checked. */
export type Level = 0 | 1 | 2;
export type Levels = Partial<Record<string, Level>>;
export const LEVEL_NAMES = ["Gap", "Shaky", "Secure"] as const;
export const levelName = (l: Level | undefined) => (l === undefined ? "Not checked" : LEVEL_NAMES[l]);
export const isWeak = (l: Levels, id: string) => l[id] === 0 || l[id] === 1;

/** Follow a weak skill down to the deepest weak skill it is built on. */
export function trace(l: Levels, id: string): string {
  const below = skill(id).needs.find((n) => isWeak(l, n));
  return below ? trace(l, below) : id;
}

/** What to teach first: the cause that holds back the most skills. Gaps beat shaky skills on a tie. */
export function firstStep(l: Levels): string | null {
  const score = new Map<string, number>();
  for (const s of SKILLS) if (isWeak(l, s.id)) {
    const r = trace(l, s.id);
    score.set(r, (score.get(r) ?? (l[r] === 0 ? 0.5 : 0)) + 1);
  }
  return [...score].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Group children who are weak in a skill by the cause, biggest group first. */
export function groups<T extends { levels: Levels }>(children: T[], id: string) {
  const out = new Map<string, T[]>();
  for (const c of children) if (isWeak(c.levels, id)) {
    const r = trace(c.levels, id);
    out.set(r, [...(out.get(r) ?? []), c]);
  }
  return [...out].map(([cause, list]) => ({ cause, children: list })).sort((a, b) => b.children.length - a.children.length);
}

export const joinWords = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
export const lower = (id: string) => skill(id).name.toLowerCase();

export function draftReport(name: string, l: Levels): string {
  const good = SKILLS.filter((s) => l[s.id] === 2).slice(-3).map((s) => s.name.toLowerCase());
  const next = firstStep(l);
  const out: string[] = [];
  if (good.length) out.push(`${name} works confidently with ${joinWords(good)}.`);
  if (next) out.push(`The next step is ${lower(next)}, which ${l[next] === 0 ? "is not yet in place" : "is developing"}. We will practise this with practical materials before written work.`);
  else if (good.length) out.push(`${name} is ready for problems that combine several skills.`);
  return out.join(" ");
}
