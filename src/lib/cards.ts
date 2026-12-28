import { addDays } from "./dates";
const WAIT = [0, 1, 3, 7, 14];
/** Moves a card up a box when it was known, or back to the start. Each box waits longer: today, 1, 3, 7, then 14 days. */
export function nextBox(box: number, knew: boolean, today: string) {
  const to = knew ? Math.min(5, box + 1) : 1;
  return { box: to, dueOn: addDays(today, WAIT[to - 1]!) };
}
/** Reads one "front = back" per line. Returns null if any line is unclear. */
export function readCards(text: string): { front: string; back: string }[] | null {
  const out = text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(" = "); return i < 1 ? null : { front: l.slice(0, i).trim(), back: l.slice(i + 3).trim() }; });
  return out.length && out.length <= 100 && out.every((c) => c && c.back && c.front.length <= 300 && c.back.length <= 300) ? (out as { front: string; back: string }[]) : null;
}
