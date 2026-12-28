import { ViewTransition } from "react";

// ground, main, accent, light
const DYES = [
  ["#3b0d2c", "#ff6a5b", "#e6cda6", "#a8326a"], ["#0c3540", "#e9b44c", "#f3e3c3", "#1d7a80"], ["#1f1a4f", "#f07a9b", "#f0d9b5", "#5a55c9"],
  ["#5a1a12", "#f3a65a", "#f7e2c4", "#c4412b"], ["#14302a", "#e8dcb8", "#d9694f", "#3f8468"], ["#2c1b12", "#d99a4e", "#f2e4d0", "#8f4a2a"],
] as const;
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const steps = (fill: string, n: number) => { // a stepped diamond, the way a loom builds one
  const u = 20 / n;
  return Array.from({ length: n }, (_, i) => <rect key={i} x={20 - u * (i + 1)} y={u * i} width={2 * u * (i + 1)} height={40 - 2 * u * i} fill={fill} />);
};
// Common subjects keep one set of colours in every grade. Others get theirs from the seed.
const SUBJECTS = ["english", "maths", "science", "french", "history", "geography"];
/** A woven strip cloth drawn from a seed. The same seed always gives the same cloth. */
export function Cloth({ seed, subject = "", dye }: { seed: string; subject?: string; /** A school's own colours. */ dye?: readonly [string, string, string, string] }) {
  const s = SUBJECTS.indexOf(subject.trim().toLowerCase()), h = hash(seed), [ground, main, accent, light] = dye ?? DYES[s < 0 ? h % DYES.length : s]!, k = `k${h.toString(36)}${s + 1}${dye ? dye[0].slice(1) : ""}`, alt = (h >>> 5) % 3, n = 4 + ((h >>> 9) % 2);
  return (
    <svg className="cloth weave" viewBox="0 0 480 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <g id={`${k}a`}><rect width="40" height="40" fill={ground} />{[2, 10, 18, 26, 34].map((y, i) => <rect key={y} y={y} width="40" height={i % 2 ? 2 : 4} fill={i === 2 ? main : i % 2 ? accent : light} />)}</g>
        <g id={`${k}b`}><rect width="40" height="40" fill={main} />{steps(ground, n)}<g transform="translate(9 9) scale(.55)">{steps(accent, n)}</g><rect x="17" y="17" width="6" height="6" fill={main} /></g>
        <g id={`${k}c`}><rect width="40" height="40" fill={light} />{alt === 0 ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={(i % 4) * 10 + (i > 3 ? 5 : 0)} y={i > 3 ? 20 : 0} width="5" height="20" fill={accent} />)
          : alt === 1 ? [0, 1, 2, 3].map((i) => <path key={i} d={`M0 ${i * 10 + 5}h10v-5h10v5h10v-5h10v5h0v4H30v-5H20v5H10v0H0z`} fill={i % 2 ? accent : ground} />)
          : [0, 1, 2, 3].map((i) => <rect key={i} x={i * 10} y={i * 10} width={40 - i * 10} height="10" fill={i % 2 ? ground : accent} />)}</g>
      </defs>
      {Array.from({ length: 12 }, (_, x) => <g key={x} className="strip" style={{ "--i": x } as React.CSSProperties}>
        {Array.from({ length: 6 }, (_, y) => <use key={y} href={`#${k}${(x + y) % 2 ? "a" : (x + 2 * y + (h >>> 3)) % 3 ? "b" : "c"}`} x={x * 40} y={y * 40} />)}
        <path d={`M${x * 40} 0v240`} stroke={ground} strokeWidth="1.5" /></g>)}
    </svg>
  );
}
/** A course's cloth. Card and course page share a name, so one grows into the other. */
export const Cover = ({ id, subject }: { id: string; subject: string }) => <ViewTransition name={`cloth-${id}`} share="morph" default="none"><div className="art"><Cloth seed={id} subject={subject} /></div></ViewTransition>;
