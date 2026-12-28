import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { postAssignment } from "@/app/actions";
import { createQuiz } from "@/app/course-actions";
import { AssignmentFields, CategoryField } from "@/components/fields";
import { Form } from "@/components/form";
import { Field, Panel, Section } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import { hasMap } from "@/lib/skills";
export default async function Work({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), c = await classOr404(me, (await params).id), staff = isStaff(me), cats = await db.select().from(t.categories).where(eq(t.categories.classId, c.id));
  const as = await db.select().from(t.assignments).where(eq(t.assignments.classId, c.id)).orderBy(desc(t.assignments.dueOn));
  const qs = await db.select().from(t.quizzes).where(and(eq(t.quizzes.classId, c.id), staff ? undefined : eq(t.quizzes.published, true))).orderBy(desc(t.quizzes.dueOn));
  const mine = staff ? [] : await db.select().from(t.submissions).where(eq(t.submissions.studentId, me.id)), tried = staff ? [] : await db.select().from(t.attempts).where(eq(t.attempts.studentId, me.id));
  const state = (a: { id: string; dueOn: string }) => { const s = mine.find((x) => x.assignmentId === a.id); return s ? (s.gradedAt ? "Marked" : "Handed in") : a.dueOn < today() ? "Overdue" : "To do"; };
  return <Section title="Work" intro="Assignments and quizzes for this course."><div className="two"><Panel title="Assignments">
    {staff && <details><summary>Set an assignment</summary><Form action={postAssignment} hidden={{ classId: c.id }} clear><AssignmentFields cats={cats} map={hasMap(c)} /><button className="b">Set assignment</button></Form></details>}
    {as.length ? <ul className="list">{as.map((a) => <li key={a.id}><div className="row between"><Link href={`/assignments/${a.id}`}><h3>{a.title}</h3></Link>{!staff && <span className={`tag${state(a) === "Overdue" ? " hot" : ""}`}>{state(a)}</span>}</div><span className="soft sm">Due {showDay(a.dueOn)}, {a.maxScore} marks</span></li>)}</ul> : <p className="soft">No assignments yet.</p>}
  </Panel><Panel title="Quizzes">
    {staff && <details><summary>Create a quiz</summary><Form action={createQuiz} hidden={{ classId: c.id }}><Field label="Title"><input name="title" required /></Field><Field label="Instructions (optional)"><textarea name="instructions" /></Field><Field label="Closes at the end of"><input name="dueOn" type="date" min={today()} required /></Field><Field label="Time limit in minutes (optional)"><input name="minutes" type="number" min={1} max={300} /></Field><Field label="Tries allowed"><input name="tries" type="number" min={1} max={10} defaultValue={1} required /></Field><CategoryField cats={cats} /><button className="b">Create and add questions</button></Form></details>}
    {qs.length ? <ul className="list">{qs.map((q) => <li key={q.id}><div className="row between"><Link href={`/quizzes/${q.id}`}><h3>{q.title}</h3></Link><span className="tag">{staff ? (q.published ? "Published" : "Draft") : tried.some((x) => x.quizId === q.id && x.submittedAt) ? "Done" : q.dueOn < today() ? "Closed" : "To do"}</span></div><span className="soft sm">Closes {showDay(q.dueOn)}{q.minutes ? `, ${q.minutes} minutes` : ""}</span></li>)}</ul> : <p className="soft">No quizzes yet.</p>}
  </Panel></div></Section>;
}
