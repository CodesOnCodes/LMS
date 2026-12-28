import { count, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { startTopic } from "@/app/course-actions";
import { Form } from "@/components/form";
import { Polls } from "@/components/polls";
import { Field, Panel, Section } from "@/components/ui";
import { db } from "@/db";
import { posts, topics, users } from "@/db/schema";
import { classOr404, requireUser } from "@/lib/auth";
import { showDay } from "@/lib/dates";
export default async function Discussions({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), c = await classOr404(me, (await params).id);
  const list = await db.select({ t: topics, by: users.name, n: count(posts.id) }).from(topics).innerJoin(users, eq(users.id, topics.createdBy)).leftJoin(posts, eq(posts.topicId, topics.id)).where(eq(topics.classId, c.id)).groupBy(topics.id, users.name).orderBy(desc(topics.pinned), desc(topics.createdAt));
  return <Section title="Discussions" intro="Ask, answer and share ideas. Everyone in the class can read this."><Panel><details><summary>Start a discussion</summary><Form action={startTopic} hidden={{ classId: c.id }}><Field label="Title"><input name="title" required /></Field><Field label="Message"><textarea name="body" required /></Field><button className="b">Start discussion</button></Form></details></Panel><Polls me={me} classId={c.id} />
    <Panel>{list.length ? <ul className="list">{list.map(({ t, by, n }) => <li key={t.id}><div className="row between"><Link href={`/discussions/${t.id}`}><h3>{t.title}</h3></Link><span className="row">{t.pinned && <span className="tag">Pinned</span>}{t.locked && <span className="tag">Closed</span>}</span></div><span className="soft sm">{by}, {showDay(t.createdAt)}, {n} {n === 1 ? "reply" : "replies"}</span></li>)}</ul> : <p className="soft">No discussions yet. Be the first to start one.</p>}</Panel></Section>;
}
