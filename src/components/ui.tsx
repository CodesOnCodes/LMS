import Link from "next/link";
import type { ReactNode } from "react";
import type { Me } from "@/lib/access";
import { levelName, type Level } from "@/lib/gaps";
import { hasMap } from "@/lib/skills";

export function Page({ title, intro, extra, children }: { title: string; intro?: ReactNode; extra?: ReactNode; children: ReactNode }) {
  return <><div className="head"><div className="w"><h1>{title}</h1>{intro && <p>{intro}</p>}{extra}</div></div><main className="w">{children}</main></>;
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
export const Swatch = ({ level }: { level: Level | undefined }) => <i className={`c s${level ?? "x"}`} title={levelName(level)} />;
export const Key = () => <div className="key">{([2, 1, 0, undefined] as const).map((l) => <span key={levelName(l)}><Swatch level={l} />{levelName(l)}</span>)}</div>;
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>;
export function ClassTabs({ me, c, on }: { me: Me; c: { id: string; subject: string; grade: number }; on: string }) {
  if (me.role === "student") return null;
  const tabs = [["", "Lessons and work"], ...(hasMap(c) ? [["/map", "Gap map"]] : []), ["/attendance", "Attendance"], ["/people", "People"]];
  return <nav className="tabs" aria-label="Class">{tabs.map(([p, n]) => <Link key={p} href={`/classes/${c.id}${p}`} aria-current={on === p ? "page" : undefined}>{n}</Link>)}</nav>;
}
