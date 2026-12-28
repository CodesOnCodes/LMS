import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { deleteLesson, postAssignment, postLesson } from "@/app/actions";
import { Form } from "@/components/form";
import { ClassTabs, Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { assignments, lessons } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import { hasMap, skill, SKILLS } from "@/lib/skills";
export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), c = await classOr404(me, (await params).id), staff = isStaff(me);
  const ls = await db.select().from(lessons).where(eq(lessons.classId, c.id)).orderBy(desc(lessons.createdAt));
  const as = await db.select().from(assignments).where(eq(assignments.classId, c.id)).orderBy(desc(assignments.dueOn));
  return <Page title={c.name} intro={`${c.subject}, Grade ${c.grade}`} extra={<ClassTabs me={me} c={c} on="" />}><div className="two"><Panel title="Lessons">
    {staff && <details><summary>Post a lesson</summary><Form action={postLesson} hidden={{ classId: c.id }} clear><Field label="Title"><input name="title" required /></Field><Field label="Lesson text"><textarea name="body" required /></Field><Field label="Link to a video or file (optional)"><input name="link" type="url" placeholder="https://" /></Field><button className="b">Post lesson</button></Form></details>}
    {ls.length ? <ul className="list">{ls.map((l) => <li key={l.id}><h3>{l.title}</h3><p className="pre">{l.body}</p>{l.link && <a href={l.link} target="_blank" rel="noopener noreferrer">Open the link</a>}<span className="soft sm">{showDay(l.createdAt)}</span>{staff && <details><summary className="sm">Delete</summary><Form action={deleteLesson} hidden={{ lessonId: l.id }}><p>This can&apos;t be undone.</p><button className="b o">Delete lesson</button></Form></details>}</li>)}</ul> : <p className="soft">No lessons yet.</p>}
  </Panel><Panel title="Assignments">
    {staff && <details><summary>Set an assignment</summary><Form action={postAssignment} hidden={{ classId: c.id }} clear><Field label="Title"><input name="title" required /></Field><Field label="Instructions"><textarea name="instructions" required /></Field>{hasMap(c) && <Field label="Skill it checks (optional)"><select name="skill"><option value="">None</option>{SKILLS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}<Field label="Due date"><input name="dueOn" type="date" min={today()} required /></Field><Field label="Marks available"><input name="maxScore" type="number" min={1} max={1000} defaultValue={10} required /></Field><button className="b">Set assignment</button></Form></details>}
    {as.length ? <ul className="list">{as.map((a) => <li key={a.id}><Link href={`/assignments/${a.id}`}><h3>{a.title}</h3></Link><span className="soft sm">Due {showDay(a.dueOn)}{a.skill ? `, ${skill(a.skill).name.toLowerCase()}` : ""}</span></li>)}</ul> : <p className="soft">No assignments yet.</p>}
  </Panel></div></Page>;
}
