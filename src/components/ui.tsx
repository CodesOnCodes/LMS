import { ViewTransition, type CSSProperties, type ReactNode } from "react";
import { levelName, type Level } from "@/lib/gaps";
import { showSize } from "@/lib/files";
import { today } from "@/lib/dates";
import { Cloth, SCHOOL } from "./cloth";

const Turn = ({ children }: { children: ReactNode }) => <ViewTransition enter="page-in" exit="page-out" default="none"><div>{children}</div></ViewTransition>;
export function Page({ title, intro, extra, course, children }: { title: string; intro?: ReactNode; extra?: ReactNode; /** Wears this course's cloth instead of the school's. */ course?: { id: string; subject: string }; children: ReactNode }) {
  return <Turn><div className="head"><div className="art">{course ? <Cloth seed={course.id} subject={course.subject} /> : <Cloth seed={title} dye={SCHOOL} />}</div><div className="w">{extra}<h1>{title}</h1>{intro && <p>{intro}</p>}</div></div><main className="w">{children}</main></Turn>;
}
/** A page inside a course, below the course's cover and tabs. */
export function Section({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return <Turn><main className="w"><div className="sec"><h2>{title}</h2>{intro && <p className="soft">{intro}</p>}</div>{children}</main></Turn>;
}
export const Panel = ({ title, children }: { title?: string; children: ReactNode }) => <section className="p">{title && <h2>{title}</h2>}{children}</section>;
/** Shows 3/4 as a stacked fraction. */
export function Maths({ children }: { children: string }) {
  return <>{children.split(/(\d+\/\d+)/).map((x, i) => {
    if (i % 2 === 0) return x;
    const [a, b] = x.split("/");
    return <span key={i} className="f" role="img" aria-label={`${a} over ${b}`}><b>{a}</b><b>{b}</b></span>;
  })}</>;
}
export const Swatch = ({ level, d = 0 }: { level: Level | undefined; d?: number }) => <i className={`c s${level ?? "x"}`} title={levelName(level)} style={{ "--d": d } as CSSProperties} />;
export const Key = () => <div className="key">{([2, 1, 0, undefined] as const).map((l) => <span key={levelName(l)}><Swatch level={l} />{levelName(l)}</span>)}</div>;
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>;
export function Ring({ value, label }: { value: number | null; label: string }) {
  const len = 2 * Math.PI * 52, v = Math.min(100, Math.max(0, value ?? 0)), text = value === null ? "–" : `${Math.round(value)}%`;
  return <svg className="ring" viewBox="0 0 118 118" role="img" aria-label={`${label}: ${value === null ? "none yet" : text}`}><circle cx="59" cy="59" r="52" />{v > 0 && <circle className="v" cx="59" cy="59" r="52" strokeDasharray={len} strokeDashoffset={len * (1 - v / 100)} style={{ "--len": len } as CSSProperties} />}<text x="59" y="60">{text}</text></svg>;
}
export const Meter = ({ value, label }: { value: number; label: string }) => <div className="meter" role="img" aria-label={`${label}: ${Math.round(value)}%`}><i style={{ width: `${value}%` }} /></div>;
export const Tick = ({ on }: { on: boolean }) => <svg className={`tick${on ? " on" : ""}`} viewBox="0 0 26 26" role="img" aria-label={on ? "Done" : "Not done"}><circle cx="13" cy="13" r="11.5" />{on && <path d="M8 13.5l3.5 3.5 7-7.5" />}</svg>;
export const FileLink = ({ f }: { f: { id: string; name: string; size: number } }) => <a href={`/files/${f.id}`} target="_blank" rel="noopener">{f.name} <span className="soft sm">{showSize(f.size)}</span></a>;
const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
/** A date as a small calendar leaf. The words beside it carry the same date for screen readers. */
export const Leaf = ({ day }: { day: string }) => <span className={`leaf${day < today() ? " late" : ""}`} aria-hidden="true"><small>{month.format(new Date(day))}</small><b>{Number(day.slice(8))}</b></span>;
