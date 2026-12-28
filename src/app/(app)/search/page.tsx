import { and, eq, ilike, inArray, or } from "drizzle-orm";
import Link from "next/link";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isStaff, myClasses } from "@/lib/access";
import { requireUser } from "@/lib/auth";
export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const me = await requireUser("admin", "teacher", "student"), raw = (await searchParams).q, q = (typeof raw === "string" ? raw : "").trim().slice(0, 100), like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const cs = q.length > 1 ? await myClasses(me) : [], ids = cs.map((c) => c.id), of = (id: string) => { const c = cs.find((x) => x.id === id)!; return `${c.subject}, ${c.name}`; };
  const kids = q.length < 2 || !isStaff(me) || (me.role === "teacher" && !ids.length) ? [] : await db.select({ id: t.users.id, name: t.users.name }).from(t.users).where(and(eq(t.users.schoolId, me.schoolId), eq(t.users.role, "student"), eq(t.users.active, true), ilike(t.users.name, like), me.role === "teacher" ? inArray(t.users.id, db.select({ id: t.members.userId }).from(t.members).where(inArray(t.members.classId, ids))) : undefined)).orderBy(t.users.name).limit(12);
  const [ls, as, qs, ts] = ids.length ? await Promise.all([
    db.select().from(t.lessons).where(and(inArray(t.lessons.classId, ids), or(ilike(t.lessons.title, like), ilike(t.lessons.body, like)))).limit(12),
    db.select().from(t.assignments).where(and(inArray(t.assignments.classId, ids), or(ilike(t.assignments.title, like), ilike(t.assignments.instructions, like)))).limit(12),
    db.select().from(t.quizzes).where(and(inArray(t.quizzes.classId, ids), ilike(t.quizzes.title, like), isStaff(me) ? undefined : eq(t.quizzes.published, true))).limit(12),
    db.select().from(t.topics).where(and(inArray(t.topics.classId, ids), or(ilike(t.topics.title, like), ilike(t.topics.body, like)))).limit(12),
  ]) : [[], [], [], []];
  const found = [
    { name: "Students", list: kids.map((k) => ({ id: k.id, title: k.name, href: `/students/${k.id}`, sub: "" })) },
    { name: "Courses", list: cs.filter((c) => `${c.name} ${c.subject}`.toLowerCase().includes(q.toLowerCase())).slice(0, 12).map((c) => ({ id: c.id, title: c.subject, href: `/classes/${c.id}`, sub: c.name })) },
    ...([["Lessons", ls, "lessons"], ["Assignments", as, "assignments"], ["Quizzes", qs, "quizzes"], ["Discussions", ts, "discussions"]] as const).map(([name, list, path]) => ({ name, list: list.map((x) => ({ id: x.id, title: x.title, href: `/${path}/${x.id}`, sub: of(x.classId) })) })),
  ].filter((g) => g.list.length);
  return <Page title="Search" intro={isStaff(me) ? "Students, courses, lessons, work and discussions." : "Your courses, lessons, work and discussions."}><Panel><form className="stack" role="search"><Field label="What are you looking for?"><input type="search" name="q" defaultValue={q} key={q} minLength={2} required autoFocus /></Field><button className="b">Search</button></form></Panel>
    {q && (found.length ? <div className="col">{found.map((g) => <Panel key={g.name} title={g.name}><ul className="list">{g.list.map((x) => <li key={x.id} className="row between"><Link href={x.href}><b>{x.title}</b></Link><span className="soft sm">{x.sub}</span></li>)}</ul></Panel>)}</div> : <Panel><p>{q.length < 2 ? "Type at least 2 letters." : `Nothing found for "${q}". Try fewer letters.`}</p></Panel>)}</Page>;
}
