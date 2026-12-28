"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, ViewTransition } from "react";

const ICONS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", calendar: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", messages: "M4 5h16v11H11l-5 4v-4H4z", people: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 010 6M18 14c2 .7 3 2.600 3 6",
  check: "M4 4h16v16H4zM4 9.300h16M4 14.600h16M9.300 4v16M14.600 4v16", progress: "M4 20V10M10 20V4M16 20v-7M21 20H3", fees: "M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6zM6 9v.01M18 15v.01", bell: "M6 17V11a6 6 0 0112 0v6l2 1H4zM10 21h4", account: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 4-7 8-7s8 2 8 7", out: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
} as const;
export type Icon = keyof typeof ICONS;
export const Glyph = ({ name }: { name: Icon }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
const Wait = () => (useLinkStatus().pending ? <span className="wait" /> : null);
export function NavLink({ href, icon, children, n = 0 }: { href: string; icon: Icon; children: string; n?: number }) {
  const path = usePathname(), on = path === href || path.startsWith(`${href}/`);
  return <Link href={href} aria-current={on ? "page" : undefined}>{on && icon !== "bell" && icon !== "account" && <ViewTransition name="nav-pill" share="morph" default="none"><span className="pill" /></ViewTransition>}<Glyph name={icon} /><span>{children}</span>{n > 0 && <em aria-label={`${n} unread`}>{n > 99 ? "99+" : n}</em>}<Wait /></Link>;
}
export function Tabs({ base, tabs }: { base: string; tabs: [string, string][] }) {
  const path = usePathname();
  return <nav className="tabs" aria-label="Course"><div className="w">{tabs.map(([p, n]) => { const on = path === base + p; return <Link key={p} href={base + p} scroll={false} aria-current={on ? "page" : undefined}>{n}{on && <ViewTransition name="tab-ink" share="morph" default="none"><span className="ink" /></ViewTransition>}</Link>; })}</div></nav>;
}
/** Runs an action once the page is on screen, such as marking messages as read. */
export function OnView({ run, when }: { run: () => Promise<void>; when: string | number }) {
  useEffect(() => { if (when) void run(); }, [when]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
