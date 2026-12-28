import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { postLesson } from "@/app/actions";
import { addModule, deleteModule } from "@/app/course-actions";
import { Form } from "@/components/form";
import { LessonFields } from "@/components/fields";
import { Field, Panel, Section, Tick } from "@/components/ui";
import { db } from "@/db";
import { lessons, lessonsDone, modules } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
export default async function Lessons({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), c = await classOr404(me, (await params).id), staff = isStaff(me);
  const ms = await db.select().from(modules).where(eq(modules.classId, c.id)).orderBy(modules.createdAt);
  const ls = await db.select({ id: lessons.id, title: lessons.title, moduleId: lessons.moduleId, done: lessonsDone.studentId }).from(lessons).leftJoin(lessonsDone, and(eq(lessonsDone.lessonId, lessons.id), eq(lessonsDone.studentId, me.id))).where(eq(lessons.classId, c.id)).orderBy(lessons.createdAt);
  const loose = ls.filter((l) => !l.moduleId), units = [...ms.map((m) => ({ ...m, list: ls.filter((l) => l.moduleId === m.id) })), ...(loose.length ? [{ id: "", title: ms.length ? "More lessons" : "Lessons", list: loose }] : [])];
  return <Section title="Lessons" intro={staff ? "Group lessons into units. Students see them in this order." : `${ls.filter((l) => l.done).length} of ${ls.length} done`}>
    {staff && <Panel><details><summary>Post a lesson</summary><Form action={postLesson} hidden={{ classId: c.id }} clear><LessonFields modules={ms} /><button className="b">Post lesson</button></Form></details><details><summary>Add a unit</summary><Form action={addModule} hidden={{ classId: c.id }} clear><Field label="Unit name"><input name="title" placeholder="Unit 1: Fractions" required /></Field><button className="b">Add unit</button></Form></details></Panel>}
    {units.length ? units.map((u) => <Panel key={u.id} title={u.title}>{u.list.length ? <ul className="list">{u.list.map((l) => <li key={l.id} className="row">{!staff && <Tick on={!!l.done} />}<Link href={`/lessons/${l.id}`}><b>{l.title}</b></Link></li>)}</ul> : <p className="soft">No lessons in this unit yet.</p>}{staff && u.id && <Form action={deleteModule} hidden={{ moduleId: u.id }}><button className="b o s">Remove unit, keep lessons</button></Form>}</Panel>) : <Panel><p className="soft">No lessons yet.</p></Panel>}</Section>;
}
