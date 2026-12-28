import { and, count, desc, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";
import Link from "next/link";
import { Crest } from "@/components/brand";
import { MeritCloth } from "@/components/merit";
import { PrintButton } from "@/components/print";
import { Page, Panel } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { myClasses, people } from "@/lib/access";
import { requireUser, studentOr404 } from "@/lib/auth";
import { addDays, showDay, today } from "@/lib/dates";
import { gradebook, percent } from "@/lib/grades";
import { schoolOf } from "@/lib/school";
import { isValue, VALUES } from "@/lib/values";
export default async function ReportCard({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ term?: string }> }) {
  const me = await requireUser(), s = await studentOr404(me, (await params).id), asked = (await searchParams).term;
  const school = await schoolOf(me.schoolId), year = await db.select().from(t.terms).where(eq(t.terms.schoolId, me.schoolId)).orderBy(desc(t.terms.startsOn));
  const term = year.find((x) => x.id === asked) ?? year.find((x) => x.startsOn <= today());
  const back = <Link className="noprint" href={`/students/${s.id}`}>{s.name}</Link>;
  if (!term) return <Page title="Report card" extra={back}><Panel><p>{me.role === "admin" ? <>Add a term on the <Link href="/timetable">timetable page</Link> first.</> : "The school hasn't added its terms yet."}</p></Panel></Page>;
  const mine = me.role === "teacher" ? new Set((await myClasses(me)).map((c) => c.id)) : null;
  const classes = (await db.select({ id: t.classes.id, name: t.classes.name, subject: t.classes.subject }).from(t.members).innerJoin(t.classes, eq(t.classes.id, t.members.classId)).where(eq(t.members.userId, s.id)).orderBy(t.classes.subject)).filter((c) => !mine || mine.has(c.id));
  const from = new Date(term.startsOn), to = new Date(Date.parse(addDays(term.endsOn, 1)) - 1), ids = classes.map((c) => c.id);
  const comments = ids.length ? await db.select().from(t.reports).where(and(eq(t.reports.studentId, s.id), isNotNull(t.reports.approvedAt), inArray(t.reports.classId, ids), gte(t.reports.approvedAt, from), lte(t.reports.approvedAt, to))).orderBy(desc(t.reports.approvedAt)) : [];
  const att = ids.length ? await db.select({ c: t.attendance.classId, status: t.attendance.status, n: count() }).from(t.attendance).where(and(eq(t.attendance.studentId, s.id), inArray(t.attendance.classId, ids), gte(t.attendance.day, term.startsOn), lte(t.attendance.day, term.endsOn))).groupBy(t.attendance.classId, t.attendance.status) : [];
  const rows = await Promise.all(classes.map(async (c) => { const a = att.filter((x) => x.c === c.id); return { ...c, grade: (await gradebook(c.id, [s.id], term)).overall(s.id), by: (await people(c.id, "teacher")).map((p) => p.name).join(", "), comment: comments.find((r) => r.classId === c.id)?.body, total: a.reduce((n, x) => n + x.n, 0), here: a.filter((x) => x.status === "present" || x.status === "late").reduce((n, x) => n + x.n, 0) }; }));
  const merits = (await db.select().from(t.merits).where(and(eq(t.merits.studentId, s.id), gte(t.merits.createdAt, from), lte(t.merits.createdAt, to))).orderBy(t.merits.createdAt)).flatMap((m) => (isValue(m.value) ? [{ ...m, value: m.value }] : []));
  return <Page title={`${term.name} report`} intro={`${s.name}, ${[...new Set(classes.map((c) => c.name))].join(", ")}. ${school.name}. ${showDay(term.startsOn)} to ${showDay(term.endsOn)}`} extra={<>{back}<Crest src={school.crest} /></>}>
    <div className="row noprint">{year.filter((x) => x.startsOn <= today()).map((x) => <Link key={x.id} className={`b s${x.id === term.id ? "" : " o"}`} aria-current={x.id === term.id ? "page" : undefined} href={`?term=${x.id}`}>{x.name}</Link>)}<PrintButton>Print or save as PDF</PrintButton></div>
    {term.endsOn >= today() && <p className="soft">This term is still running, so these results may change.</p>}{mine && <p className="soft">You see only the courses you teach.</p>}
    <Panel>{rows.length ? <ul className="list card-report">{rows.map((r) => <li key={r.id}><div className="row between"><div><h3>{r.subject}</h3><span className="soft sm">{r.by}</span></div><div className="mark"><b>{percent(r.grade)}</b><span className="soft sm">{r.grade === null ? "No marks this term" : "Term grade"}</span></div></div>{r.comment && <p className="pre">{r.comment}</p>}{r.total > 0 && <span className="soft sm">Attended {r.here} of {r.total} lessons</span>}</li>)}</ul> : <p className="soft">No courses yet.</p>}</Panel>
    {merits.length > 0 && <Panel title="Woven this term"><MeritCloth values={merits.map((m) => m.value)} name={s.name} /><ul className="list praise">{merits.map((m) => <li key={m.id}><b>{VALUES[m.value]}</b><span>{m.note}</span></li>)}</ul></Panel>}
  </Page>;
}
