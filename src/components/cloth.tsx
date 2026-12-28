import { ViewTransition, type CSSProperties } from "react";

// ground, main, accent, light
type Dye = readonly [string, string, string, string];
const DYES: readonly Dye[] = [
  ["#3b0d2c", "#ff6a5b", "#e6cda6", "#a8326a"], ["#0c3540", "#e9b44c", "#f3e3c3", "#1d7a80"], ["#1f1a4f", "#f07a9b", "#f0d9b5", "#5a55c9"],
  ["#5a1a12", "#f3a65a", "#f7e2c4", "#c4412b"], ["#14302a", "#e8dcb8", "#d9694f", "#3f8468"], ["#2c1b12", "#d99a4e", "#f2e4d0", "#8f4a2a"],
];
/** The school's own colours, wherever the page is. */
export const SCHOOL: Dye = ["var(--plum)", "var(--coral)", "var(--champ)", "var(--rose)"];
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
// Common subjects keep one weave and one set of colours in every grade. Others get theirs from the seed.
const SUBJECTS = ["english", "maths", "science", "french", "history", "geography"];
const subjectOf = (s: string) => SUBJECTS.indexOf(s.trim().toLowerCase());
export const dyeFor = (seed: string, subject = ""): Dye => { const s = subjectOf(subject); return DYES[s < 0 ? hash(seed) % DYES.length : s]!; };
/** A course's colours as --g, --m, --a and --l, for anything that should match its cloth. */
export const dyeVars = (seed: string, subject: string) => { const [g, m, a, l] = dyeFor(seed, subject); return { "--g": g, "--m": m, "--a": a, "--l": l } as CSSProperties; };

const box = (x: number, y: number, w: number, h: number, fill: string) => <rect key={`${x} ${y} ${w} ${fill}`} x={x} y={y} width={w} height={h} fill={fill} />;
const up = (n: number) => Array.from({ length: n }, (_, i) => i);
/** 40 by 40 blocks, all built from steps, the way a loom builds a shape. */
const MOTIFS: ((d: Dye) => React.ReactNode)[] = [
  ([g, m, a]) => <>{box(0, 0, 40, 40, m)}{up(4).map((i) => box(15 - i * 5, i * 5, 10 + i * 10, 40 - i * 10, g))}{up(2).map((i) => box(15 - i * 5, 10 + i * 5, 10 + i * 10, 20 - i * 10, a))}{box(17.5, 17.5, 5, 5, m)}</>, // diamond
  ([g, m, a, l]) => <>{box(0, 0, 40, 40, l)}{up(4).flatMap((r) => up(4).map((c) => (r + c) % 2 ? null : box(c * 10, r * 10, 10, 10, r % 2 ? g : a)))}{box(15, 15, 10, 10, m)}</>, // chequer
  ([g, m, a]) => <>{box(0, 0, 40, 40, g)}{up(4).flatMap((i) => [box(i * 5, 15 - i * 5, 5, 10, m), box(35 - i * 5, 15 - i * 5, 5, 10, m), box(i * 5, 35 - i * 5, 5, 5, a), box(35 - i * 5, 35 - i * 5, 5, 5, a), box(i * 5, 25 - i * 5, 5, 5, a), box(35 - i * 5, 25 - i * 5, 5, 5, a)])}</>, // chevron
  ([g, m, a, l]) => <>{box(0, 0, 40, 40, a)}{box(4, 4, 32, 32, g)}{box(9, 9, 22, 22, m)}{box(13, 13, 14, 14, l)}{box(17, 17, 6, 6, a)}</>, // rings
  ([g, m, a, l]) => <>{box(0, 0, 40, 40, l)}{up(4).map((i) => box(i * 5, i * 5, 40 - i * 10, 5, m))}{up(4).map((i) => box(i * 5, 35 - i * 5, 40 - i * 10, 5, m))}{box(0, 15, 5, 10, g)}{box(35, 15, 5, 10, g)}{box(17.5, 15, 5, 10, a)}</>, // hourglass
  ([g, m, a, l]) => <>{box(0, 0, 40, 40, g)}{up(4).map((i) => box(i * 10, 30 - i * 10, 40 - i * 10, 10, [m, l, m, l][i]!))}{up(4).map((i) => box(i * 10, 30 - i * 10, 4, 10, a))}</>, // stairs
  ([g, m, a, l]) => <>{box(0, 0, 40, 40, a)}{up(4).map((i) => box(i * 10, 0, 6, 40, i % 2 ? l : g))}{box(0, 8, 40, 5, m)}{box(0, 27, 40, 5, m)}</>, // ladder
  ([g, m, a, l]) => <>{box(0, 0, 40, 40, m)}{box(14, 0, 12, 40, g)}{box(0, 14, 40, 12, g)}{box(17, 0, 6, 40, a)}{box(0, 17, 40, 6, a)}{box(15, 15, 10, 10, l)}</>, // cross
];
const PAIRS: readonly [number, number][] = [[2, 6], [0, 1], [3, 4], [6, 5], [5, 7], [2, 3], [0, 4], [7, 1], [0, 6]];
const FOLDS: [number, string, number][] = [[0, "#000", 0.3], [0.1, "#fff", 0.1], [0.24, "#000", 0.14], [0.38, "#fff", 0.09], [0.55, "#000", 0.22], [0.7, "#fff", 0.12], [0.85, "#000", 0.1], [1, "#000", 0.26]];
/** A woven strip cloth drawn from a seed. The same seed always gives the same cloth. `fine` has more, smaller blocks. */
export function Cloth({ seed, subject = "", dye, fine }: { seed: string; subject?: string; dye?: Dye; fine?: boolean }) {
  const s = subjectOf(subject), h = hash(seed), d = dye ?? dyeFor(seed, subject), [ground, main, accent, light] = d, [b, c] = PAIRS[s < 0 ? 6 + (h % 3) : s]!;
  const k = `k${h.toString(36)}${s + 1}${d[0].replace(/\W/g, "")}${fine ? "f" : ""}`, cols = fine ? 12 : 8, rows = cols / 2, w = cols * 40, t = rows * 40, turn = (h >>> 3) % 3;
  return (
    <svg className="cloth weave" viewBox={`0 0 ${w} ${t}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <g id={`${k}a`}>{box(0, 0, 40, 40, ground)}{[2, 10, 18, 26, 34].map((y, i) => box(0, y, 40, i % 2 ? 2 : 4, i === 2 ? main : i % 2 ? accent : light))}</g>
        <g id={`${k}b`}>{MOTIFS[b]!(d)}</g><g id={`${k}c`}>{MOTIFS[c]!(d)}</g>
        <pattern id={`${k}t`} width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 .4h2M.4 0v2" stroke="#000" strokeOpacity=".09" strokeWidth=".5" /></pattern>
        <linearGradient id={`${k}l`} x2="1" y2=".16">{FOLDS.map(([at, fill, o]) => <stop key={at} offset={at} stopColor={fill} stopOpacity={o} />)}</linearGradient>
      </defs>
      {up(cols).map((x) => <g key={x} className="strip" style={{ "--i": x } as CSSProperties}>
        {up(rows).map((y) => <use key={y} href={`#${k}${(x + y) % 2 ? "a" : (x + 2 * y + turn) % 3 ? "b" : "c"}`} x={x * 40} y={y * 40} />)}
        <path d={`M${x * 40} 0v${t}`} stroke={ground} strokeWidth="1.5" /></g>)}
      <rect width={w} height={t} fill={`url(#${k}t)`} /><rect width={w} height={t} fill={`url(#${k}l)`} />
    </svg>
  );
}
/** A course's cloth. Card and course page share a name, so one grows into the other. */
export const Cover = ({ id, subject }: { id: string; subject: string }) => <ViewTransition name={`cloth-${id}`} share="morph" default="none"><div className="art"><Cloth seed={id} subject={subject} /></div></ViewTransition>;
/** A person's own woven badge: their initials over a hem in their colours. */
export function Patch({ id, name }: { id: string; name: string }) {
  const [ground, main, accent, light] = dyeFor(id), words = name.trim().split(/\s+/), letters = `${words[0]?.[0] ?? ""}${words.length > 1 ? words.at(-1)![0] : ""}`.toUpperCase(), v = hash(id) >>> 7;
  return <svg className="patch" viewBox="0 0 40 40" aria-hidden="true">{box(0, 0, 40, 40, ground)}<text x="20" y="16.500">{letters}</text>{box(0, 29, 40, 11, light)}{up(4).map((i) => v % 3 === 0 ? <path key={i} d={`M${i * 10} 40v-4h2.500v-3.500h5v3.500h2.500v4z`} fill={main} /> : box(i * 10 + (v % 3 === 1 ? 0 : 2.5), 32, 5, v % 3 === 1 ? 8 : 5, main))}{box(0, 28, 40, 2, accent)}</svg>;
}
