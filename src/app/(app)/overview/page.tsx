import { and, count, eq, gte, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import Link from "next/link";
import { Trend } from "@/components/trend";
import { Meter, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { myClasses } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { addDays, showDay, today } from "@/lib/dates";
import { gradebook, percent } from "@/lib/grades";
import { cedis } from "@/lib/money";
const here = sql<number>`(count(*) filter (where ${t.attendance.status} in ('present','late')))::int`;
export default async function Overview() {
  const me = await requireUser("admin"), classes = await myClasses(me), ids = classes.map((c) => c.id), now = today(), from = addDays(now, -30), school = eq(t.users.schoolId, me.schoolId);
  const [kids] = await db.select({ n: count() }).from(t.users).where(and(school, eq(t.users.role, "student"), eq(t.users.active, true)));
  const [fee] = await db.select({ billed: sql<number>`coalesce(sum(${t.fees.amount}),0)::float8` }).from(t.fees).where(eq(t.fees.schoolId, me.schoolId));
  const [paid] = await db.select({ n: sql<number>`coalesce(sum(${t.payments.amount}),0)::float8` }).from(t.payments).innerJoin(t.fees, eq(t.fees.id, t.payments.feeId)).where(and(eq(t.fees.schoolId, me.schoolId), eq(t.payments.voided, false)));
  const [talk] = await db.select({ n: count() }).from(t.checkins).innerJoin(t.users, eq(t.users.id, t.checkins.studentId)).where(and(school, eq(t.checkins.talk, true), isNull(t.checkins.seenAt), gte(t.checkins.day, from)));
  const days = ids.length ? await db.select({ day: t.attendance.day, here, all: count() }).from(t.attendance).where(and(inArray(t.attendance.classId, ids), gte(t.attendance.day, from))).groupBy(t.attendance.day).orderBy(t.attendance.day) : [];
  const each = ids.length ? await db.select({ id: t.attendance.classId, here, all: count() }).from(t.attendance).where(and(inArray(t.attendance.classId, ids), gte(t.attendance.day, from))).groupBy(t.attendance.classId) : [];
  const roll = ids.length ? await db.select({ c: t.members.classId, id: t.users.id }).from(t.members).innerJoin(t.users, eq(t.users.id, t.members.userId)).where(and(inArray(t.members.classId, ids), eq(t.users.role, "student"), eq(t.users.active, true))) : [];
  const due = ids.length ? await db.select({ id: t.assignments.id, c: t.assignments.classId }).from(t.assignments).where(and(inArray(t.assignments.classId, ids), gte(t.assignments.dueOn, from), lt(t.assignments.dueOn, now))) : [];
  const sent = due.length ? await db.select({ a: t.submissions.assignmentId, s: t.submissions.studentId }).from(t.submissions).where(and(inArray(t.submissions.assignmentId, due.map((d) => d.id)), isNotNull(t.submissions.submittedAt))) : [];
  const onRoll = new Set(roll.map((r) => `${r.c} ${r.id}`)), course = new Map(due.map((d) => [d.id, d.c])), handed = sent.filter((s) => onRoll.has(`${course.get(s.a)} ${s.s}`)).length, wanted = due.reduce((n, d) => n + roll.filter((r) => r.c === d.c).length, 0);
  const grades = new Map<string, number | null>();
  // A few at a time, so one page never takes every database connection.
  for (let i = 0; i < classes.length; i += 3) await Promise.all(classes.slice(i, i + 3).map(async (c) => { const who = roll.filter((r) => r.c === c.id).map((r) => r.id), g = await gradebook(c.id, who), all = who.map(g.overall).filter((x) => x !== null); grades.set(c.id, all.length ? all.reduce((a, x) => a + x, 0) / all.length : null); }));
  const sum = days.reduce((a, d) => ({ here: a.here + d.here, all: a.all + d.all }), { here: 0, all: 0 }), points = days.map((d) => ({ day: showDay(d.day), value: (100 * d.here) / d.all })), collected = fee!.billed ? (100 * paid!.n) / fee!.billed : null;
  return <Page title="School overview" intro="Attendance and handed-in work cover the last 30 days. Grades and fees cover everything so far.">
    <Panel><div className="stats"><div><b>{kids!.n}</b><span className="soft">Students</span></div><div><b>{percent(sum.all ? (100 * sum.here) / sum.all : null)}</b><span className="soft">Attendance</span></div><div><b>{percent(wanted ? (100 * handed) / wanted : null)}</b><span className="soft">Work handed in</span></div><div><b>{percent(collected)}</b><span className="soft">Fees collected</span></div></div></Panel>
    <div className="two"><div className="col"><Panel title="Attendance, day by day">{points.length > 1 ? <><Trend points={points} label="Children present or late, out of everyone marked" /><details><summary>See the numbers</summary><div className="scroll"><table><thead><tr><th>Day</th><th>Present or late</th><th>Marked</th><th>Attendance</th></tr></thead><tbody>{days.map((d, i) => <tr key={d.day}><td>{showDay(d.day)}</td><td>{d.here}</td><td>{d.all}</td><td>{percent(points[i]!.value)}</td></tr>)}</tbody></table></div></details></> : <p className="soft">This fills in once attendance has been taken on two days.</p>}</Panel>
      <Panel title="Courses">{classes.length ? <div className="scroll"><table><thead><tr><th>Course</th><th>Students</th><th>Attendance</th><th>Average grade</th></tr></thead><tbody>{classes.map((c) => { const a = each.find((x) => x.id === c.id); return <tr key={c.id}><td><Link href={`/classes/${c.id}`}>{c.subject}, {c.name}</Link></td><td>{roll.filter((r) => r.c === c.id).length}</td><td>{percent(a ? (100 * a.here) / a.all : null)}</td><td>{percent(grades.get(c.id) ?? null)}</td></tr>; })}</tbody></table></div> : <p className="soft">No courses yet.</p>}</Panel></div>
      <div className="col"><Panel title="Fees">{collected === null ? <p className="soft">No fees have been billed yet.</p> : <><Meter value={Math.min(100, collected)} label="Fees collected" /><p><b className="nowrap">{cedis(paid!.n)}</b> collected of <span className="nowrap">{cedis(fee!.billed)}</span></p></>}<Link href="/fees">Open fees</Link></Panel>
        <Panel title="Children"><p>{talk!.n ? <b>{talk!.n} {talk!.n === 1 ? "child is" : "children are"} waiting to talk to an adult.</b> : "No child is waiting to talk to an adult."}</p><Link href="/checkins">Open check-ins</Link><Link href="/watch">See who needs a hand</Link></Panel>
        <Panel title="Your school's look"><p>Change the name, crest, motto and colours everyone sees.</p><Link className="b o" href="/school">Change the look</Link></Panel></div></div></Page>;
}
