import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { gradeWork, submitWork } from "@/app/actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { assignments, submissions, users } from "@/db/schema";
import { people } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { showDay } from "@/lib/dates";
import { skill } from "@/lib/skills";
export default async function Assignment({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("admin", "teacher", "student"), id = z.uuid().safeParse((await params).id);
  const [a] = id.success ? await db.select().from(assignments).where(eq(assignments.id, id.data)) : [];
  if (!a) notFound();
  const c = await classOr404(me, a.classId), student = me.role === "student";
  const subs = await db.select({ s: submissions, name: users.name }).from(submissions).innerJoin(users, eq(users.id, submissions.studentId)).where(and(eq(submissions.assignmentId, a.id), student ? eq(submissions.studentId, me.id) : undefined)).orderBy(users.name);
  const mine = subs[0]?.s, missing = student ? [] : (await people(c.id, "student")).filter((p) => !subs.some((x) => x.s.studentId === p.id));
  const late = (d: Date) => d.toISOString().slice(0, 10) > a.dueOn;
  return <Page title={a.title} intro={`Due ${showDay(a.dueOn)}, ${a.maxScore} marks`} extra={<nav className="tabs"><Link href={`/classes/${c.id}`}>Back to {c.name}</Link></nav>}><div className="two"><div className="col">
    {student ? <Panel title="Your work">{mine?.gradedAt ? <><h3>{mine.score} out of {a.maxScore}</h3>{mine.feedback && <p className="pre">{mine.feedback}</p>}<p className="pre soft">{mine.body}</p></> : <Form action={submitWork} hidden={{ assignmentId: a.id }}><Field label="Your answer"><textarea name="body" defaultValue={mine?.body} required /></Field><button className="b">{mine ? "Hand in again" : "Hand in"}</button></Form>}</Panel>
    : <Panel title="Work handed in">{subs.length ? <ul className="list">{subs.map(({ s, name }) => <li key={s.id}><div className="row between"><h3>{name}</h3><span className="soft sm">{s.gradedAt ? `${s.score} out of ${a.maxScore}` : "To mark"}{late(s.submittedAt) ? ", handed in late" : ""}</span></div><p className="pre">{s.body}</p><details open={!s.gradedAt}><summary>{s.gradedAt ? "Change mark" : "Mark this work"}</summary><Form action={gradeWork} hidden={{ submissionId: s.id }}><Field label={`Mark out of ${a.maxScore}`}><input name="score" type="number" min={0} max={a.maxScore} defaultValue={s.score ?? ""} required /></Field><Field label="Feedback for the student"><textarea name="feedback" defaultValue={s.feedback ?? ""} /></Field>{a.skill && <Field label={`What does this show about ${skill(a.skill).name.toLowerCase()}?`}><select name="level"><option value="">Leave the gap map as it is</option><option value="2">Secure</option><option value="1">Shaky</option><option value="0">Gap</option></select></Field>}<button className="b">Save mark</button></Form></details></li>)}</ul> : <p className="soft">Nothing handed in yet.</p>}</Panel>}
  </div><div className="col"><Panel title="Instructions"><p className="pre">{a.instructions}</p></Panel>{missing.length > 0 && <Panel title="Not handed in"><p>{missing.map((p) => p.name).join(", ")}</p></Panel>}</div></div></Page>;
}
