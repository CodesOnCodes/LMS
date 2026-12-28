export type Criterion = { name: string; points: number };
export const writeRubric = (r: Criterion[]) => r.map((c) => `${c.name} = ${c.points}`).join("\n");
/** Reads one "Name = points" per line. Returns null if any line is unclear. */
export function readRubric(text: string): Criterion[] | null {
  const out: Criterion[] = [];
  for (const l of text.split("\n").map((x) => x.trim()).filter(Boolean)) {
    const m = l.match(/^(.{1,120}?)\s*=\s*(\d{1,3})$/);
    if (!m || !Number(m[2])) return null;
    out.push({ name: m[1]!, points: Number(m[2]) });
  }
  return out.length > 12 ? null : out;
}
