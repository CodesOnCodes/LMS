import { and, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { deleteAssignment, gradeWork, postAssignment, submitWork, zeroMissing } from "@/app/actions";
import { AssignmentFields } from "@/components/fields";
import { Form } from "@/components/form";
import { Field, FileLink, Meter, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { assignments, categories, files, submissions, users } from "@/db/schema";
import { people } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import { hasMap, skill } from "@/lib/skills";
export default async function Assignment({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("admin", "teacher", "student"), id = z.uuid().safeParse((await params).id);
  const [a] = id.success ? await db.select().from(assignments).where(eq(assignments.id, id.data)) : [];
  if (!a) notFound();
  const c = await classOr404(me, a.classId), student = me.role === "student";
  const subs = await db.select({ s: submissions, name: users.name }).from(submissions).innerJoin(users, eq(users.id, submissions.studentId)).where(and(eq(submissions.assignmentId, a.id), student ? eq(submissions.studentId, me.id) : undefined)).orderBy(users.name);
  const sent = subs.length ? await db.select().from(files).where(inArray(files.submissionId, subs.map((x) => x.s.id))) : [], cats = student ? [] : await db.select().from(categories).where(eq(categories.classId, c.id));
  const Sent = ({ of }: { of: string }) => sent.filter((f) => f.submissionId === of).map((f) => <p key={f.id}><FileLink f={f} /></p>);
  const Points = ({ of }: { of: number[] | null }) => (a.rubric.length && of ? <ul className="list">{a.rubric.map((r, i) => <li key={r.name}><div className="row between"><span>{r.name}</span><b>{of[i]} of {r.points}</b></div><Meter value={(100 * (of[i] ?? 0)) / r.points} label={r.name} /></li>)}</ul> : null);
  const mine = subs[0]?.s, missing = student ? [] : (await people(c.id, "student")).filter((p) => !subs.some((x) => x.s.studentId === p.id));
  const late = (d: Date | null) => !!d && d.toISOString().slice(0, 10) > a.dueOn;
  return <Page course={c} title={a.title} intro={`Due ${showDay(a.dueOn)}, ${a.maxScore} marks`} extra={<Link href={`/classes/${c.id}/work`}>{c.subject}, {c.name}</Link>}><div className="two"><div className="col">
    {student ? <Panel title="Your work">{mine?.gradedAt ? <><h3>{mine.score} out of {a.maxScore}</h3><Points of={mine.points} />{mine.feedback && <p className="pre">{mine.feedback}</p>}<p className="pre soft">{mine.body}</p><Sent of={mine.id} /></> : <Form action={submitWork} hidden={{ assignmentId: a.id }}><Field label="Your answer"><textarea name="body" defaultValue={mine?.body} /></Field>{mine && <Sent of={mine.id} />}<Field label={mine && sent.length ? "Replace your file, up to 10 MB" : "Add a file, up to 10 MB (optional)"}><input type="file" name="file" /></Field><button className="b">{mine ? "Hand in again" : "Hand in"}</button></Form>}</Panel>
    : <Panel title="Work handed in">{subs.length ? <ul className="list">{subs.map(({ s, name }) => <li key={s.id}><div className="row between"><h3>{name}</h3><span className="soft sm">{s.gradedAt ? `${s.score} out of ${a.maxScore}` : "To mark"}{late(s.submittedAt) ? ", handed in late" : ""}</span></div><p className="pre">{s.body}</p><Sent of={s.id} /><details open={!s.gradedAt}><summary>{s.gradedAt ? "Change mark" : "Mark this work"}</summary><Form action={gradeWork} hidden={{ submissionId: s.id }}>{a.rubric.length ? a.rubric.map((r, i) => <Field key={r.name} label={`${r.name}, out of ${r.points}`}><input name="part" type="number" min={0} max={r.points} defaultValue={s.points?.[i] ?? ""} required /></Field>) : <Field label={`Mark out of ${a.maxScore}`}><input name="score" type="number" min={0} max={a.maxScore} defaultValue={s.score ?? ""} required /></Field>}<Field label="Feedback for the student"><textarea name="feedback" defaultValue={s.feedback ?? ""} /></Field>{a.skill && <Field label={`What does this show about ${skill(a.skill).name.toLowerCase()}?`}><select name="level"><option value="">Leave the gap map as it is</option><option value="2">Secure</option><option value="1">Shaky</option><option value="0">Gap</option></select></Field>}<button className="b">Save mark</button></Form></details></li>)}</ul> : <p className="soft">Nothing handed in yet.</p>}</Panel>}
  </div><div className="col"><Panel title="Instructions"><p className="pre">{a.instructions}</p>{a.rubric.length > 0 && <><h3>How it is marked</h3><ul className="list">{a.rubric.map((r) => <li key={r.name} className="row between"><span>{r.name}</span><b>{r.points}</b></li>)}</ul></>}{!student && <><details><summary>Edit assignment</summary><Form action={postAssignment} hidden={{ classId: c.id, assignmentId: a.id }}><AssignmentFields cats={cats} map={hasMap(c)} a={a} /><button className="b">Save changes</button></Form></details><details><summary>Delete assignment</summary><Form action={deleteAssignment} hidden={{ assignmentId: a.id }}><p>This also deletes everything handed in for it, and its marks. It can&apos;t be undone.</p><button className="b o">Delete for good</button></Form></details></>}</Panel>{missing.length > 0 && <Panel title="Not handed in"><p>{missing.map((p) => p.name).join(", ")}</p>{a.dueOn < today() && <Form action={zeroMissing} hidden={{ assignmentId: a.id }}><p className="soft">This work is overdue. Giving 0 counts it in their grades and stops them handing it in.</p><button className="b o">Give 0 to everyone missing</button></Form>}</Panel>}</div></div></Page>;
}
