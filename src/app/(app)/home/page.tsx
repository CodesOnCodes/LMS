import { and, count, desc, eq, inArray, isNull, or } from "drizzle-orm";
import Link from "next/link";
import { createClass, postAnnouncement } from "@/app/actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isStaff, myClasses } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";

export default async function Home() {
  const me = await requireUser(), classes = await myClasses(me), ids = classes.map((c) => c.id);
  const kids = me.role === "parent" ? await db.select({ id: t.users.id, name: t.users.name }).from(t.guardians).innerJoin(t.users, eq(t.users.id, t.guardians.studentId)).where(eq(t.guardians.parentId, me.id)).orderBy(t.users.name) : [];
  const seen = me.role === "parent" && kids.length ? (await db.select({ id: t.members.classId }).from(t.members).where(inArray(t.members.userId, kids.map((k) => k.id)))).map((x) => x.id) : ids;
  const news = await db.select().from(t.announcements).where(and(eq(t.announcements.schoolId, me.schoolId), or(isNull(t.announcements.classId), seen.length ? inArray(t.announcements.classId, seen) : undefined))).orderBy(desc(t.announcements.createdAt)).limit(10);
  const [school] = await db.select().from(t.schools).where(eq(t.schools.id, me.schoolId));
  const marking = isStaff(me) && ids.length ? await db.select({ id: t.assignments.id, title: t.assignments.title, n: count() }).from(t.submissions).innerJoin(t.assignments, eq(t.assignments.id, t.submissions.assignmentId)).where(and(inArray(t.assignments.classId, ids), isNull(t.submissions.gradedAt))).groupBy(t.assignments.id).orderBy(t.assignments.dueOn) : [];
  const todo = me.role === "student" && ids.length ? await db.select({ id: t.assignments.id, title: t.assignments.title, dueOn: t.assignments.dueOn }).from(t.assignments).leftJoin(t.submissions, and(eq(t.submissions.assignmentId, t.assignments.id), eq(t.submissions.studentId, me.id))).where(and(inArray(t.assignments.classId, ids), isNull(t.submissions.id))).orderBy(t.assignments.dueOn) : [];
  const waiting = marking.reduce((a, m) => a + m.n, 0);
  const title = me.role === "parent" ? "Your children" : me.role === "student" ? (todo.length ? `You have ${todo.length} ${todo.length > 1 ? "pieces" : "piece"} of work to do` : "You're all caught up") : waiting ? `${waiting} ${waiting > 1 ? "pieces" : "piece"} of work to mark` : "Nothing waiting to be marked";
  return <Page title={title} intro={`${me.name}, ${school!.name}`}><div className="two"><div className="col">
    {me.role === "parent" && <Panel>{kids.length ? <ul className="list">{kids.map((k) => <li key={k.id}><Link href={`/students/${k.id}`}><h3>{k.name}</h3></Link></li>)}</ul> : <p>No child is linked to your account yet. Please contact the school.</p>}</Panel>}
    {todo.length > 0 && <Panel title="To do"><ul className="list">{todo.map((a) => <li key={a.id} className="row between"><Link href={`/assignments/${a.id}`}><b>{a.title}</b></Link><span className={a.dueOn < today() ? "bad" : "soft"}>{a.dueOn < today() ? "Was due" : "Due"} {showDay(a.dueOn)}</span></li>)}</ul></Panel>}
    {marking.length > 0 && <Panel title="To mark"><ul className="list">{marking.map((a) => <li key={a.id} className="row between"><Link href={`/assignments/${a.id}`}><b>{a.title}</b></Link><span className="soft">{a.n} waiting</span></li>)}</ul></Panel>}
    {me.role !== "parent" && <Panel title={me.role === "admin" ? "Classes" : "Your classes"}>{classes.length ? <ul className="list">{classes.map((c) => <li key={c.id}><Link href={`/classes/${c.id}`}><h3>{c.name}</h3></Link><span className="soft">{c.subject}, Grade {c.grade}</span></li>)}</ul> : <p>No classes yet.</p>}
      {me.role === "admin" && <details open={!classes.length}><summary>Add a class</summary><Form action={createClass} clear><Field label="Class name"><input name="name" placeholder="Grade 5 Blue" required /></Field><Field label="Subject"><input name="subject" defaultValue="Maths" required /></Field><Field label="Grade"><input name="grade" type="number" min={1} max={12} required /></Field><p className="soft sm">The gap map covers Maths in Grades 4 to 6 for now.</p><button className="b">Add class</button></Form></details>}</Panel>}
  </div><Panel title="Announcements">{news.length ? <ul className="list">{news.map((n) => <li key={n.id}><h3>{n.title}</h3><p className="pre">{n.body}</p><span className="soft sm">{showDay(n.createdAt)}{n.classId ? "" : ", whole school"}</span></li>)}</ul> : <p className="soft">Nothing yet.</p>}
    {isStaff(me) && (me.role === "admin" || classes.length > 0) && <details><summary>Post an announcement</summary><Form action={postAnnouncement} clear><Field label="For"><select name="classId">{me.role === "admin" && <option value="">Whole school</option>}{classes.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.subject}</option>)}</select></Field><Field label="Title"><input name="title" required /></Field><Field label="Message"><textarea name="body" required /></Field><button className="b">Post</button></Form></details>}</Panel></div></Page>;
}
