import { and, count, eq, inArray, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { saveAbout } from "@/app/course-actions";
import { copyCourse } from "@/app/care-actions";
import { Form } from "@/components/form";
import { MeritCloth } from "@/components/merit";
import { Field, Panel, Ring, Section } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isStaff, people } from "@/lib/access";
import { agenda } from "@/lib/agenda";
import { classOr404, requireUser } from "@/lib/auth";
import { addDays, showDay, today } from "@/lib/dates";
import { gradebook, percent } from "@/lib/grades";
import { joinWords } from "@/lib/gaps";
import { isValue } from "@/lib/values";

const CLOTH = 48; // strips in one finished class cloth
export default async function Overview({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), c = await classOr404(me, (await params).id), staff = isStaff(me);
  const teachers = await people(c.id, "teacher"), kids = staff ? (await people(c.id, "student")).map((s) => s.id) : [me.id], g = await gradebook(c.id, kids);
  const [ls] = await db.select({ n: count() }).from(t.lessons).where(eq(t.lessons.classId, c.id));
  const done = await db.select({ s: t.lessonsDone.studentId }).from(t.lessonsDone).innerJoin(t.lessons, eq(t.lessons.id, t.lessonsDone.lessonId)).where(eq(t.lessons.classId, c.id));
  const handed = staff ? (await db.select({ n: count() }).from(t.submissions).innerJoin(t.assignments, eq(t.assignments.id, t.submissions.assignmentId)).where(and(eq(t.assignments.classId, c.id), isNotNull(t.submissions.submittedAt))))[0]!.n : 0;
  const tasks = g.items.filter((i) => i.type === "assignment").length, all = kids.map(g.overall).filter((x) => x !== null), mean = all.length ? all.reduce((a, x) => a + x, 0) / all.length : null;
  const read = ls!.n && kids.length ? (100 * done.filter((d) => kids.includes(d.s)).length) / (ls!.n * kids.length) : null;
  const woven = (await db.select({ v: t.merits.value }).from(t.merits).where(inArray(t.merits.studentId, db.select({ id: t.members.userId }).from(t.members).where(eq(t.members.classId, c.id)))).orderBy(t.merits.createdAt)).map((m) => m.v).filter(isValue), whole = Math.floor(woven.length / CLOTH), onLoom = woven.slice(whole * CLOTH), cloth = onLoom.length || !whole ? onLoom : woven.slice(-CLOTH), left = CLOTH - onLoom.length;
  const label = `${c.name}, ${c.subject}`, soon = (await agenda(me, today(), addDays(today(), 21))).filter((e) => e.course === label).slice(0, 6);
  return <Section title="Welcome" intro={teachers.length ? `Taught by ${joinWords(teachers.map((x) => x.name))}` : "No teacher has been added yet."}><div className="two"><div className="col">
    <Panel title="About this course">{c.about ? <p className="pre">{c.about}</p> : <p className="soft">{staff ? "Tell students and families what this course covers." : "Your teacher hasn't written about this course yet."}</p>}
      {staff && <details><summary>Edit</summary><Form action={saveAbout} hidden={{ classId: c.id }}><Field label="Course overview and syllabus"><textarea name="about" defaultValue={c.about} style={{ minHeight: 200 }} /></Field><button className="b">Save</button></Form></details>}</Panel>
    <Panel title="Our class cloth"><MeritCloth values={cloth} name="The class" size={CLOTH} /><p>{onLoom.length || !whole ? `${left} more ${left === 1 ? "merit finishes" : "merits finish"} this cloth.` : "This cloth is finished. The next merit starts a new one."}{whole > 0 && ` ${whole} finished so far.`}</p><p className="soft sm">Every merit anyone in the class earns adds a strip, so everyone weaves it together.</p></Panel>
    <Panel title="Coming up">{soon.length ? <ul className="list">{soon.map((e) => <li key={e.key} className="row between">{e.href ? <Link href={e.href}><b>{e.title}</b></Link> : <b>{e.title}</b>}<span className="soft">{showDay(e.day)}</span></li>)}</ul> : <p className="soft">Nothing in the next three weeks.</p>}</Panel>
  </div><div className="col"><Panel title={staff ? "How the class is doing" : "How you're doing"}><div className="row"><Ring value={read} label="Lessons done" /><div><b>Lessons done</b><p className="soft sm">{staff ? "Across every student" : `${done.filter((d) => d.s === me.id).length} of ${ls!.n}`}</p></div></div>
    <div className="stats"><div><b>{percent(mean)}</b><span className="soft">{staff ? "Class average" : "Your grade so far"}</span></div>{staff && <><div><b>{kids.length}</b><span className="soft">Students</span></div><div><b>{tasks && kids.length ? percent((100 * handed) / (tasks * kids.length)) : "–"}</b><span className="soft">Work handed in</span></div></>}</div></Panel>{me.role === "admin" && <Panel><details><summary>Copy this course</summary><Form action={copyCourse} hidden={{ classId: c.id }}><p className="soft">Copies lessons, files, assignments, quizzes (as drafts), flashcards and grade weights. No students or marks are copied.</p><Field label="New class name"><input name="name" placeholder="Grade 5 Green" required /></Field><Field label="Grade"><input name="grade" type="number" min={1} max={12} defaultValue={c.grade} required /></Field><Field label="Move due dates later by how many weeks?"><input name="weeks" type="number" min={0} max={104} defaultValue={0} required /></Field><button className="b">Copy course</button></Form></details></Panel>}</div></div></Section>;
}
