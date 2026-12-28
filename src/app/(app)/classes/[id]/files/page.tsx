import { and, eq, isNull } from "drizzle-orm";
import { addFile, deleteFile } from "@/app/course-actions";
import { Form } from "@/components/form";
import { Field, FileLink, Panel, Section } from "@/components/ui";
import { db } from "@/db";
import { files, lessons } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { showDay } from "@/lib/dates";
export default async function Files({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), c = await classOr404(me, (await params).id), staff = isStaff(me);
  const list = await db.select({ f: files, lesson: lessons.title }).from(files).leftJoin(lessons, eq(lessons.id, files.lessonId)).where(and(eq(files.classId, c.id), isNull(files.submissionId), isNull(files.pieceId))).orderBy(files.name);
  return <Section title="Files" intro="Everything shared in this course, including files from lessons.">{staff && <Panel><Form action={addFile} hidden={{ classId: c.id }} clear><Field label="Add a file, up to 10 MB"><input type="file" name="file" required /></Field><button className="b">Add file</button></Form></Panel>}<Panel>{list.length ? <ul className="list">{list.map(({ f, lesson }) => <li key={f.id} className="row between"><span><FileLink f={f} /><br /><span className="soft sm">{lesson ? `From ${lesson}` : `Added ${showDay(f.createdAt)}`}</span></span>{staff && <Form action={deleteFile} hidden={{ fileId: f.id }}><button className="b o s" aria-label={`Delete ${f.name}`}>Delete</button></Form>}</li>)}</ul> : <p className="soft">No files yet.</p>}</Panel></Section>;
}
