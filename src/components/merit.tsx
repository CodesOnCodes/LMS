import type { CSSProperties } from "react";
import { VALUES, type Value } from "@/lib/values";

// ground, main, accent
const DYE: Record<Value, [string, string, string]> = {
  kindness: ["#a8326a", "#ffd0c9", "#ff6a5b"], courage: ["#c4412b", "#f7e2c4", "#5a1a12"], effort: ["#e9b44c", "#0c3540", "#f3e3c3"],
  curiosity: ["#1d7a80", "#f3e3c3", "#e9b44c"], teamwork: ["#3f8468", "#e8dcb8", "#14302a"], leadership: ["#5a55c9", "#f0d9b5", "#1f1a4f"],
};
/** One 40 by 40 block. Each value has its own shape as well as its own colours. */
function Motif({ v }: { v: Value }) {
  const [g, m, a] = DYE[v], bg = <rect width="40" height="40" fill={g} />;
  if (v === "kindness") return <>{bg}{[0, 1, 2, 3].map((i) => <rect key={i} x={15 - i * 5} y={i * 5} width={10 + i * 10} height={40 - i * 10} fill={i % 2 ? a : m} />)}</>;
  if (v === "courage") return <>{bg}{[0, 1, 2, 3].map((i) => <rect key={i} x={i * 5} y={30 - i * 10} width={40 - i * 10} height="10" fill={i % 2 ? a : m} />)}</>;
  if (v === "effort") return <>{bg}{[0, 10, 20, 30].map((y, i) => <rect key={y} y={y} width={i % 2 ? 40 : 30 - i * 5} height="5" fill={i % 2 ? a : m} />)}</>;
  if (v === "curiosity") return <>{bg}<rect x="5" y="5" width="30" height="30" fill={m} /><rect x="10" y="10" width="20" height="20" fill={g} /><rect x="15" y="15" width="10" height="10" fill={a} /></>;
  if (v === "teamwork") return <>{bg}{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={(i % 2) * 20 + (i % 4 > 1 ? 10 : 0)} y={Math.floor(i / 2) * 10} width="10" height="10" fill={i % 4 > 1 ? a : m} />)}</>;
  return <>{bg}<rect x="15" width="10" height="40" fill={m} /><rect y="15" width="40" height="10" fill={m} /><rect x="15" y="15" width="10" height="10" fill={a} /></>;
}
export const Swatchlet = ({ v }: { v: Value }) => <svg className="chip" viewBox="0 0 40 40" aria-hidden="true"><Motif v={v} /></svg>;
/** A child's own cloth. Every merit adds a strip, and bare threads wait for the next ones. */
export function MeritCloth({ values, name, size }: { values: Value[]; name: string; /** Strips in a finished cloth. Without it, the cloth keeps growing. */ size?: number }) {
  const last = values.slice(-(size ?? 36)), slots = size ?? Math.max(12, Math.ceil((last.length + 1) / 6) * 6);
  return (
    <div className="loom"><svg className="merit weave" viewBox={`0 0 ${slots * 40} 240`} preserveAspectRatio="none" role="img" aria-label={`${name}'s cloth has ${values.length} woven ${values.length === 1 ? "strip" : "strips"}`}>
      {Array.from({ length: slots }, (_, x) => {
        const v = last[x];
        return <g key={x} className={v ? "strip" : ""} style={{ "--i": x } as CSSProperties}>{v
          ? <>{[0, 1, 2, 3, 4, 5].map((y) => <g key={y} transform={`translate(${x * 40} ${y * 40})`}><Motif v={v} /></g>)}<path d={`M${x * 40} 0v240`} stroke="#2a0b20" strokeWidth="2" /></>
          : [5, 15, 25, 35].map((d) => <path key={d} d={`M${x * 40 + d} 0v240`} className="warp" />)}</g>;
      })}
      {last.length < slots && <rect className="shuttle" x={last.length * 40 + 12} y="4" width="16" height="44" rx="8" />}
    </svg></div>
  );
}
export const ValueKey = () => <div className="key">{(Object.keys(VALUES) as Value[]).map((v) => <span key={v}><Swatchlet v={v} />{VALUES[v]}</span>)}</div>;
