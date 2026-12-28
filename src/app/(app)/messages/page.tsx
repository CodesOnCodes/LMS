import { Patch } from "@/components/cloth";
import { desc, eq, inArray, or } from "drizzle-orm";
import Link from "next/link";
import { sendMessage } from "@/app/course-actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { conversations, messages, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { contacts } from "@/lib/contacts";
import { showDay } from "@/lib/dates";
export default async function Messages() {
  const me = await requireUser(), who = await contacts(me), cs = await db.select().from(conversations).where(or(eq(conversations.aId, me.id), eq(conversations.bId, me.id)));
  const last = cs.length ? await db.selectDistinctOn([messages.conversationId]).from(messages).where(inArray(messages.conversationId, cs.map((c) => c.id))).orderBy(messages.conversationId, desc(messages.createdAt)) : [];
  const other = (c: typeof cs[number]) => (c.aId === me.id ? c.bId : c.aId), names = new Map(cs.length ? (await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, cs.map(other)))).map((u) => [u.id, u.name]) : []);
  const list = last.map((m) => { const c = cs.find((x) => x.id === m.conversationId)!; return { m, id: c.id, to: other(c), name: names.get(other(c)) }; }).sort((a, b) => +b.m.createdAt - +a.m.createdAt);
  return <Page title="Messages" intro={me.role === "student" ? "You can write to your teachers here." : me.role === "parent" ? "Write to your child's teachers and the school office." : "Private messages with staff, students and families."}><div className="two"><Panel>{list.length ? <ul className="list">{list.map(({ m, id, to, name }) => <li key={id}><div className="row between"><Link className="who" href={`/messages/${id}`}><Patch id={to} name={name ?? ""} /><h3>{name}</h3></Link>{m.senderId !== me.id && !m.readAt ? <span className="tag hot">New</span> : <span className="soft sm">{showDay(m.createdAt)}</span>}</div><p className="soft">{m.senderId === me.id ? "You: " : ""}{m.body.slice(0, 90)}{m.body.length > 90 ? "…" : ""}</p></li>)}</ul> : <p className="soft">No messages yet.</p>}</Panel>
    <Panel title="New message">{who.length ? <Form action={sendMessage} clear><Field label="To"><select name="to">{who.map((u) => <option key={u.id} value={u.id}>{u.name}, {u.role}</option>)}</select></Field><Field label="Message"><textarea name="body" required /></Field><button className="b">Send</button></Form> : <p className="soft">There is no one you can message yet.</p>}</Panel></div></Page>;
}
