import { and, count, desc, eq, gte, inArray, isNotNull, isNull, or } from "drizzle-orm";
import Link from "next/link";
import { createClass, postAnnouncement } from "@/app/actions";
import { Cloth, Cover } from "@/components/cloth";
import { Form } from "@/components/form";
import { CheckIn } from "@/components/mood";
import { Field, Meter, Panel } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isStaff } from "@/lib/access";
import { agenda, followed } from "@/lib/agenda";
import { requireUser } from "@/lib/auth";
import { addDays, showDay, today } from "@/lib/dates";
import { feesFor } from "@/lib/fees";
import { openGames } from "@/lib/live";
import { cedis } from "@/lib/money";
import { schoolOf } from "@/lib/school";
import { slipsForParent } from "@/lib/slips";
import { dyeOf } from "@/lib/themes";
import { slotsFor, weekday } from "@/lib/timetable";
export default async function Home() {
  const me = await requireUser(), classes = await followed(me), ids = classes.map((c) => c.id), now = today(), staff = isStaff(me);
  const kids = me.role === "parent" ? await db.select({ id: t.users.id, name: t.users.name }).from(t.guardians).innerJoin(t.users, eq(t.users.id, t.guardians.studentId)).where(eq(t.guardians.parentId, me.id)).orderBy(t.users.name) : [];
  const news = await db.select().from(t.announcements).where(and(eq(t.announcements.schoolId, me.schoolId), or(isNull(t.announcements.classId), ids.length ? inArray(t.announcements.classId, ids) : undefined))).orderBy(desc(t.announcements.createdAt)).limit(8);
  const school = await schoolOf(me.schoolId), games = me.role === "parent" ? [] : await openGames(me.role === "admin" ? [] : ids);
  const [mood] = me.role === "student" ? await db.select().from(t.checkins).where(and(eq(t.checkins.studentId, me.id), eq(t.checkins.day, now))) : [];
  const marking = staff && ids.length ? [
    ...(await db.select({ id: t.assignments.id, title: t.assignments.title, n: count() }).from(t.submissions).innerJoin(t.assignments, eq(t.assignments.id, t.submissions.assignmentId)).where(and(inArray(t.assignments.classId, ids), isNull(t.submissions.gradedAt))).groupBy(t.assignments.id)).map((x) => ({ ...x, href: `/assignments/${x.id}` })),
    ...(await db.select({ id: t.quizzes.id, title: t.quizzes.title, n: count() }).from(t.attempts).innerJoin(t.quizzes, eq(t.quizzes.id, t.attempts.quizId)).where(and(inArray(t.quizzes.classId, ids), isNotNull(t.attempts.submittedAt), isNull(t.attempts.score))).groupBy(t.quizzes.id)).map((x) => ({ ...x, href: `/quizzes/${x.id}` })),
  ] : [];
  const student = me.role === "student" && ids.length > 0;
  const todo = student ? [
    ...(await db.select({ id: t.assignments.id, title: t.assignments.title, dueOn: t.assignments.dueOn }).from(t.assignments).leftJoin(t.submissions, and(eq(t.submissions.assignmentId, t.assignments.id), eq(t.submissions.studentId, me.id))).where(and(inArray(t.assignments.classId, ids), isNull(t.submissions.id)))).map((x) => ({ ...x, href: `/assignments/${x.id}` })),
    ...(await db.select({ id: t.quizzes.id, title: t.quizzes.title, dueOn: t.quizzes.dueOn }).from(t.quizzes).leftJoin(t.attempts, and(eq(t.attempts.quizId, t.quizzes.id), eq(t.attempts.studentId, me.id), isNotNull(t.attempts.submittedAt))).where(and(inArray(t.quizzes.classId, ids), eq(t.quizzes.published, true), isNull(t.attempts.id)))).filter((q) => q.dueOn >= now).map((x) => ({ ...x, href: `/quizzes/${x.id}` })),
  ].sort((a, b) => a.dueOn.localeCompare(b.dueOn)) : [];
  const lessons = student ? await db.select({ c: t.lessons.classId, done: t.lessonsDone.studentId }).from(t.lessons).leftJoin(t.lessonsDone, and(eq(t.lessonsDone.lessonId, t.lessons.id), eq(t.lessonsDone.studentId, me.id))).where(inArray(t.lessons.classId, ids)) : [];
  const soon = (await agenda(me, now, addDays(now, 14))).filter((e) => !student || e.kind === "Event").slice(0, 6);
  const lessonsToday = me.role === "admin" ? [] : (await slotsFor(ids)).filter((s) => s.weekday === weekday()), owed = (me.role === "parent" ? await feesFor(me) : []).filter((f) => f.left > 0);
  const unsigned = me.role === "parent" ? (await slipsForParent(me)).filter((x) => !x.answer && x.slip.dueOn >= now) : [];
  const meets = me.role === "parent" || me.role === "teacher" ? (await db.select().from(t.meetings).where(and(eq(me.role === "parent" ? t.meetings.parentId : t.meetings.teacherId, me.id), isNotNull(t.meetings.parentId), gte(t.meetings.day, now))).orderBy(t.meetings.day, t.meetings.starts).limit(4)) : [];
  const practise = student ? (await db.select({ id: t.decks.id, title: t.decks.title, due: t.boxes.dueOn }).from(t.cards).innerJoin(t.decks, eq(t.decks.id, t.cards.deckId)).leftJoin(t.boxes, and(eq(t.boxes.cardId, t.cards.id), eq(t.boxes.studentId, me.id))).where(inArray(t.decks.classId, ids))).filter((x) => !x.due || x.due <= now) : [];
  const around = [["Timetable", "/timetable"], ["Clubs", "/clubs"], ["Library", "/library"], ...(me.role === "student" ? [] : [["Meetings", "/meetings"], ["Slips", "/slips"], ["Pick-up", "/pickup"]]), ...(staff ? [["Check-ins", "/checkins"], ["Needs a hand", "/watch"]] : []), ...(me.role === "admin" ? [["Overview", "/overview"], ["School look", "/school"]] : [])] as [string, string][];
  const waiting = marking.reduce((a, m) => a + m.n, 0), hour = new Date().getUTCHours(), hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const line = me.role === "parent" ? "Here is how your family is doing at school." : student ? (todo.length ? `You have ${todo.length} ${todo.length > 1 ? "pieces" : "piece"} of work to do.` : "You're all caught up. Enjoy it.") : waiting ? `${waiting} ${waiting > 1 ? "pieces" : "piece"} of work ${waiting > 1 ? "are" : "is"} waiting to be marked.` : "Nothing is waiting to be marked.";
  return <><div className="hero"><div className="art"><Cloth seed={me.schoolId} dye={dyeOf(school.dye)} /></div><div className="w"><span>{school.name}{school.motto && `. ${school.motto}`}</span><h1>{hello}, {me.name}</h1><p>{line}</p></div></div>
    <main className="w" style={{ paddingTop: 34 }}>
    {games.map((g) => <Link key={g.id} className="now-live" href={`/live/${g.id}`}><span><b>Live quiz: {g.title}</b>{classes.find((c) => c.id === g.classId)?.subject}</span><em>{staff ? "Open" : "Join"}</em></Link>)}
    {me.role === "parent" ? <Panel title="Your children">{kids.length ? <ul className="list">{kids.map((k) => <li key={k.id} className="row between"><h3>{k.name}</h3><Link className="b" href={`/students/${k.id}`}>See progress</Link></li>)}</ul> : <p>No child is linked to your account yet. Please contact the school.</p>}</Panel>
    : <><h2>{me.role === "admin" ? "Courses" : "Your courses"}</h2>{classes.length ? <ul className="cards">{classes.map((c) => { const ls = lessons.filter((l) => l.c === c.id), done = ls.filter((l) => l.done).length; return <li key={c.id}><Link className="card" href={`/classes/${c.id}`}><Cover id={c.id} subject={c.subject} /><div><h3>{c.subject}</h3><span className="soft">{c.name}</span>{ls.length > 0 && <><Meter value={(100 * done) / ls.length} label="Lessons done" /><span className="soft sm">{done} of {ls.length} lessons done</span></>}</div></Link></li>; })}</ul> : <p className="soft">No courses yet.</p>}</>}
    <nav className="around" aria-label="Around school">{around.map(([n, h]) => <Link key={h} className="b o s" href={h}>{n}</Link>)}</nav>
    <div className="two"><div className="col">
      {me.role === "student" && <CheckIn today={mood} />}
      {unsigned.length > 0 && <Panel title="Waiting for your answer"><ul className="list">{unsigned.map(({ slip, kid }) => <li key={slip.id + kid.id} className="row between"><Link href="/slips"><b>{slip.title}</b></Link><span className="soft">{kid.name}, by {showDay(slip.dueOn)}</span></li>)}</ul></Panel>}
      {owed.length > 0 && <Panel title="School fees"><ul className="list">{owed.map((f) => <li key={f.id} className="row between"><Link href={`/fees/${f.id}`}><b>{f.title}</b></Link><span className={f.state === "Overdue" ? "bad" : "soft"}>{cedis(f.left)}, {f.state === "Overdue" ? "was due" : "due"} {showDay(f.dueOn)}</span></li>)}</ul></Panel>}
      {todo.length > 0 && <Panel title="To do"><ul className="list">{todo.map((a) => <li key={a.id} className="row between"><Link href={a.href}><b>{a.title}</b></Link><span className={a.dueOn < now ? "bad" : "soft"}>{a.dueOn < now ? "Was due" : "Due"} {showDay(a.dueOn)}</span></li>)}</ul></Panel>}
      {practise.length > 0 && <Panel title="Flashcards for today"><ul className="list">{[...Map.groupBy(practise, (x) => x.id).values()].map((g) => <li key={g[0]!.id} className="row between"><Link href={`/decks/${g[0]!.id}`}><b>{g[0]!.title}</b></Link><span className="soft">{g.length} to practise</span></li>)}</ul></Panel>}
      {marking.length > 0 && <Panel title="To mark"><ul className="list">{marking.map((a) => <li key={a.id} className="row between"><Link href={a.href}><b>{a.title}</b></Link><span className="soft">{a.n} waiting</span></li>)}</ul></Panel>}
      <Panel title="Announcements">{news.length ? <ul className="list">{news.map((n) => <li key={n.id}><h3>{n.title}</h3><p className="pre">{n.body}</p><span className="soft sm">{showDay(n.createdAt)}, {classes.find((c) => c.id === n.classId)?.subject ?? "whole school"}</span></li>)}</ul> : <p className="soft">Nothing yet.</p>}
        {staff && (me.role === "admin" || classes.length > 0) && <details><summary>Post an announcement</summary><Form action={postAnnouncement} clear><Field label="For"><select name="classId">{me.role === "admin" && <option value="">Whole school</option>}{classes.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.subject}</option>)}</select></Field><Field label="Title"><input name="title" required /></Field><Field label="Message"><textarea name="body" required /></Field><button className="b">Post</button></Form></details>}</Panel>
    </div><div className="col">{lessonsToday.length > 0 && <Panel title="Today's lessons"><ul className="list">{lessonsToday.map((s) => { const c = classes.find((x) => x.id === s.classId)!; return <li key={s.id} className="row between"><b>{c.subject}</b><span className="soft sm">{s.starts} to {s.ends}{s.room && `, ${s.room}`}</span></li>; })}</ul><Link href="/timetable">Open the timetable</Link></Panel>}{meets.length > 0 && <Panel title="Your meetings"><ul className="list">{meets.map((m) => <li key={m.id} className="row between"><Link href="/meetings"><b>{m.starts} to {m.ends}</b></Link><span className="soft sm">{showDay(m.day)}</span></li>)}</ul></Panel>}{staff && classes.length > 0 && <Panel title="Who needs a hand"><p>See which children may need help, and why.</p><Link className="b o" href="/watch">Open the list</Link></Panel>}<Panel title="Coming up">{soon.length ? <ul className="list">{soon.map((e) => <li key={e.key}>{e.href ? <Link href={e.href}><b>{e.title}</b></Link> : <b>{e.title}</b>}<span className="soft sm">{showDay(e.day)}{e.time ? ` at ${e.time}` : ""}, {e.course}</span></li>)}</ul> : <p className="soft">Nothing in the next two weeks.</p>}<Link href="/calendar">Open the calendar</Link></Panel>
      {me.role === "admin" && <Panel><details open={!classes.length}><summary>Add a course</summary><Form action={createClass} clear><Field label="Class name"><input name="name" placeholder="Grade 5 Blue" required /></Field><Field label="Subject"><input name="subject" placeholder="Maths" required /></Field><Field label="Grade"><input name="grade" type="number" min={1} max={12} required /></Field><p className="soft sm">The gap map covers Maths in Grades 4 to 6 for now.</p><button className="b">Add course</button></Form></details></Panel>}</div></div></main></>;
}
