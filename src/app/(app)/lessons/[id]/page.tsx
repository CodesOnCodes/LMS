import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { deleteLesson, postLesson } from "@/app/actions";
import { setLessonDone } from "@/app/course-actions";
import { LessonFields } from "@/components/fields";
import { Form } from "@/components/form";
import { SaveOffline } from "@/components/offline";
import { FileLink, Page, Panel, Tick } from "@/components/ui";
import { db } from "@/db";
import { files, lessons, lessonsDone, modules } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
export default async function Lesson({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), id = z.uuid().safeParse((await params).id), [l] = id.success ? await db.select().from(lessons).where(eq(lessons.id, id.data)) : [];
  if (!l) notFound();
  const c = await classOr404(me, l.classId), staff = isStaff(me), fs = await db.select().from(files).where(eq(files.lessonId, l.id));
  const ms = await db.select().from(modules).where(eq(modules.classId, c.id)).orderBy(modules.createdAt), done = (await db.select().from(lessonsDone).where(and(eq(lessonsDone.lessonId, l.id), eq(lessonsDone.studentId, me.id)))).length > 0;
  const rank = new Map(ms.map((m, i) => [m.id, i])), order = (await db.select({ id: lessons.id, title: lessons.title, m: lessons.moduleId }).from(lessons).where(eq(lessons.classId, c.id)).orderBy(lessons.createdAt)).sort((a, b) => (rank.get(a.m ?? "") ?? 1e6) - (rank.get(b.m ?? "") ?? 1e6));
  const next = order[order.findIndex((x) => x.id === l.id) + 1];
  return <Page title={l.title} extra={<Link href={`/classes/${c.id}/lessons`}>{c.subject}, {c.name}</Link>}><Panel><p className="pre" style={{ fontSize: 18 }}>{l.body}</p>{l.link && <a className="b o" href={l.link} target="_blank" rel="noopener noreferrer">Open the link</a>}{fs.map((f) => <p key={f.id}><FileLink f={f} /></p>)}<SaveOffline owner={me.id} lesson={{ id: l.id, title: l.title, body: l.body, course: `${c.subject}, ${c.name}` }} /></Panel>
    <Panel><div className="row between">{me.role === "student" ? <div className="row"><Tick on={done} /><Form action={setLessonDone} hidden={{ lessonId: l.id, done: done ? "no" : "yes" }}><button className={done ? "b o" : "b"}>{done ? "Mark as not done" : "I've finished this"}</button></Form></div> : <span className="soft">You see this lesson as staff.</span>}{next && <Link className="b o" href={`/lessons/${next.id}`}>Next: {next.title}</Link>}</div></Panel>
    {staff && <Panel><details><summary>Edit lesson</summary><Form action={postLesson} hidden={{ classId: c.id, lessonId: l.id }}><LessonFields modules={ms} l={l} /><button className="b">Save changes</button></Form></details><details><summary>Delete lesson</summary><Form action={deleteLesson} hidden={{ lessonId: l.id }}><p>This also deletes its files. It can&apos;t be undone.</p><button className="b o">Delete for good</button></Form></details></Panel>}</Page>;
}
