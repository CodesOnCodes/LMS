"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, ViewTransition } from "react";

const ICONS = {
  overview: "M4 20h16M6 16l4-5 4 3 5-8", mood: "M12 21a9 9 0 100-18 9 9 0 000 18zM9 10v.1M15 10v.1M8.500 14.500c1 1.300 2.200 1.800 3.500 1.800s2.500-.5 3.500-1.800",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", calendar: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", messages: "M4 5h16v11H11l-5 4v-4H4z", people: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 010 6M18 14c2 .7 3 2.600 3 6",
  check: "M4 4h16v16H4zM4 9.300h16M4 14.600h16M9.300 4v16M14.600 4v16", progress: "M4 20V10M10 20V4M16 20v-7M21 20H3", clubs: "M12 3l2.700 5.600 6.100.900-4.400 4.300 1 6.100-5.400-2.900-5.400 2.900 1-6.100L3.200 9.500l6.100-.900z", library: "M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14", pickup: "M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 12.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z", slips: "M6 3h9l4 4v14H6zM9 12h7M9 16h5", meetings: "M4 5h11v8H8l-4 3zM17 9h3v11l-3-3h-6v-2", timetable: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2", watch: "M12 20s-8-5-8-11a4.500 4.500 0 018-2.500A4.500 4.500 0 0120 9c0 6-8 11-8 11z", search: "M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5", fees: "M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6zM6 9v.01M18 15v.01", bell: "M6 17V11a6 6 0 0112 0v6l2 1H4zM10 21h4", account: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 4-7 8-7s8 2 8 7", out: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
} as const;
export type Icon = keyof typeof ICONS;
export const Glyph = ({ name }: { name: Icon }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
const Wait = () => (useLinkStatus().pending ? <span className="wait" /> : null);
export function NavLink({ href, icon, children, n = 0, wide }: { href: string; icon: Icon; children: string; n?: number; /** Only in the wide sidebar. Phones reach it from the calendar or home page. */ wide?: boolean }) {
  const path = usePathname(), on = path === href || path.startsWith(`${href}/`);
  return <Link href={href} className={wide ? "wide" : undefined} aria-current={on ? "page" : undefined}>{on && icon !== "bell" && icon !== "account" && icon !== "search" && <ViewTransition name="nav-pill" share="morph" default="none"><span className="pill" /></ViewTransition>}<Glyph name={icon} /><span>{children}</span>{n > 0 && <em aria-label={`${n} unread`}>{n > 99 ? "99+" : n}</em>}<Wait /></Link>;
}
export function Tabs({ base, tabs }: { base: string; tabs: [string, string][] }) {
  const path = usePathname();
  return <nav className="tabs" aria-label="Course"><div className="w">{tabs.map(([p, n]) => { const on = path === base + p; return <Link key={p} href={base + p} scroll={false} aria-current={on ? "page" : undefined}>{n}<Wait />{on && <ViewTransition name="tab-ink" share="morph" default="none"><span className="ink" /></ViewTransition>}</Link>; })}</div></nav>;
}
/** Runs an action once the page is on screen, such as marking messages as read. */
export function OnView({ run, when }: { run: () => Promise<void>; when: string | number }) {
  useEffect(() => { if (when) void run(); }, [when]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
