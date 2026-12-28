import type { Level } from "./gaps";

type Question = { ask: string; bars: [number, number][]; options: string[]; right: number; why: Record<number, string> };
/** Skills in order, each built on the one before. Answers stay on the server. */
const LADDER = ["parts-of-a-whole", "equivalent-fractions", "adding-fractions", "decimals-percentages"] as const;
const START = 2;
const BANK: Question[][] = [
  [
    { ask: "What fraction of the bar is shaded?", bars: [[3, 5]], options: ["3/2", "3/5", "2/5"], right: 1, why: { 0: "compared shaded parts with unshaded parts", 2: "counted the unshaded parts" } },
    { ask: "Which is bigger?", bars: [], options: ["1/5", "1/3", "The same"], right: 1, why: { 0: "may think a bigger bottom number means a bigger fraction" } },
  ],
  [
    { ask: "Which is the same amount as 1/2 ?", bars: [[1, 2]], options: ["1/4", "2/3", "3/6"], right: 2, why: {} },
    { ask: "Which is the same amount as 2/3 ?", bars: [[2, 3]], options: ["4/6", "3/4", "2/6"], right: 0, why: { 1: "added 1 to the top and bottom", 2: "changed only the bottom number" } },
  ],
  [
    { ask: "What is 1/2 + 1/4 ?", bars: [[1, 2], [1, 4]], options: ["2/6", "3/4", "2/4"], right: 1, why: { 0: "added the tops and the bottoms" } },
    { ask: "What is 2/3 + 1/6 ?", bars: [[2, 3], [1, 6]], options: ["3/9", "3/6", "5/6"], right: 2, why: { 0: "added the tops and the bottoms", 1: "added the tops without making equal parts" } },
  ],
  [
    { ask: "Which is the same as 3/4 ?", bars: [[3, 4]], options: ["34%", "75%", "43%"], right: 1, why: { 0: "read the digits 3 and 4 as 34%" } },
    { ask: "Which is the same as 0.2 ?", bars: [], options: ["1/2", "2/1", "1/5"], right: 2, why: { 0: "read 0.2 as one over two" } },
  ],
];
export const NOT_SURE = 9;
export type CheckState = {
  rung: number; q: number; hits: number; asked: number; done: boolean;
  results: { skill: string; level: Level; note: string }[]; notes: string[];
};
export const newCheck = (): CheckState => ({ rung: START, q: 0, hits: 0, asked: 0, done: false, results: [], notes: [] });

export function question(s: CheckState) {
  const { ask, bars, options } = BANK[s.rung]![s.q]!;
  return { ask, bars, options };
}

/** Wrong answers step down to the skill beneath. Two right answers step up. */
export function answer(s: CheckState, choice: number): CheckState {
  if (s.done) return s;
  const x = BANK[s.rung]![s.q]!;
  if (choice !== NOT_SURE && x.options[choice] === undefined) throw new Error("Not one of the options");
  const right = choice === x.right, reason = x.why[choice];
  const notes = right ? s.notes : [...s.notes, choice === NOT_SURE ? `Was not sure: ${x.ask}` : `${x.ask} Chose ${x.options[choice]}${reason ? `: ${reason}` : ""}.`];
  const n = { ...s, notes, asked: s.asked + 1, hits: s.hits + (right ? 1 : 0) };
  if (s.q === 0) return { ...n, q: 1 };
  const level = n.hits as Level;
  const results = [...s.results, { skill: LADDER[s.rung]!, level, note: notes.join(" ") }];
  const rung = s.rung + (level === 2 ? 1 : -1);
  const done = LADDER[rung] === undefined || results.some((r) => r.skill === LADDER[rung]);
  return { ...n, results, notes: [], q: 0, hits: 0, done, rung: done ? s.rung : rung };
}
