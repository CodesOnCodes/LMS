"use client";
import { useState } from "react";
/** One line of percentages over time. Point, touch or use the arrow keys to read a day. */
export function Trend({ points, label }: { points: { day: string; value: number }[]; label: string }) {
  const [at, setAt] = useState<number | null>(null), low = Math.min(90, Math.floor(Math.min(...points.map((p) => p.value)) / 20) * 20), y = (v: number) => (100 * (100 - v)) / (100 - low), x = (i: number) => (points.length > 1 ? (100 * i) / (points.length - 1) : 50), on = at === null ? null : points[at]!, end = points.at(-1)!;
  const find = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - r.left) / r.width) * (points.length - 1))))); };
  return <figure className="trend"><div className="axis" aria-hidden="true">{[100, (100 + low) / 2, low].map((v) => <span key={v}>{v}%</span>)}</div>
    <div className="plot" tabIndex={0} role="img" aria-label={`${label}. ${points[0]!.day}: ${Math.round(points[0]!.value)}%. ${end.day}: ${Math.round(end.value)}%. The table below has every day.`} onPointerMove={find} onPointerDown={find} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); setAt(Math.max(0, Math.min(points.length - 1, (at ?? points.length) + d))); } }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{[0, 50, 100].map((g) => <path key={g} className="grid" d={`M0 ${g}H100`} />)}<path className="line" pathLength={1} d={points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.value)}`).join("")} /></svg>
      {on && <><i className="hair" style={{ left: `${x(at!)}%` }} /><i className="dot" style={{ left: `${x(at!)}%`, top: `${y(on.value)}%` }} /><div className="tip" style={{ [y(on.value) < 50 ? "bottom" : "top"]: 10, left: `${Math.min(82, Math.max(18, x(at!)))}%` }}><b>{Math.round(on.value)}%</b><span>{on.day}</span></div></>}
      {!on && <i className="dot" style={{ left: `${x(points.length - 1)}%`, top: `${y(end.value)}%` }} />}</div>
    <figcaption className="row between soft sm"><span>{points[0]!.day}</span><span>{end.day}</span></figcaption></figure>;
}
