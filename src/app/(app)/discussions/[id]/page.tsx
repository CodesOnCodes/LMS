import { Patch } from "@/components/cloth";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { moderate, reply } from "@/app/course-actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { posts, topics, users } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { showDay } from "@/lib/dates";
export default async function Topic({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), id = z.uuid().safeParse((await params).id), [x] = id.success ? await db.select({ t: topics, by: users.name }).from(topics).innerJoin(users, eq(users.id, topics.createdBy)).where(eq(topics.id, id.data)) : [];
  if (!x) notFound();
  const c = await classOr404(me, x.t.classId), staff = isStaff(me), list = await db.select({ p: posts, by: users.name, role: users.role }).from(posts).innerJoin(users, eq(users.id, posts.createdBy)).where(eq(posts.topicId, x.t.id)).orderBy(posts.createdAt);
  return <Page title={x.t.title} course={c} extra={<Link href={`/classes/${c.id}/discussions`}>{c.subject}, {c.name}</Link>} intro={`${x.by}, ${showDay(x.t.createdAt)}`}><Panel><p className="pre read">{x.t.body}</p>{staff && <div className="row">{([[x.t.pinned ? "unpin" : "pin", x.t.pinned ? "Unpin" : "Pin to top"], [x.t.locked ? "unlock" : "lock", x.t.locked ? "Reopen" : "Close to replies"]] as const).map(([d, n]) => <Form key={d} action={moderate} hidden={{ topicId: x.t.id, do: d }}><button className="b o s">{n}</button></Form>)}<details><summary>Delete</summary><Form action={moderate} hidden={{ topicId: x.t.id, do: "remove" }}><p>This deletes the discussion and every reply.</p><button className="b o s">Delete for good</button></Form></details></div>}</Panel>
    <Panel title={`${list.length} ${list.length === 1 ? "reply" : "replies"}`}>{list.length > 0 && <ul className="list">{list.map(({ p, by, role }) => <li key={p.id}><div className="row between"><span className="who"><Patch id={p.createdBy} name={by} /><b>{by}</b> {role !== "student" && <span className="tag">Staff</span>} <span className="soft sm">{showDay(p.createdAt)}</span></span>{staff && !p.removed && <Form action={moderate} hidden={{ topicId: x.t.id, postId: p.id, do: "remove" }}><button className="b o s">Remove</button></Form>}</div><p className={p.removed ? "soft" : "pre"}>{p.removed ? "Removed by a teacher." : p.body}</p></li>)}</ul>}
      {x.t.locked && !staff ? <p className="soft">This discussion is closed to new replies.</p> : <Form action={reply} hidden={{ topicId: x.t.id }} clear><Field label="Your reply"><textarea name="body" required /></Field><button className="b">Reply</button></Form>}</Panel></Page>;
}
