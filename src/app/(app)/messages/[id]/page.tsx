import { and, asc, eq, or } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { readMessages, sendMessage } from "@/app/course-actions";
import { Form } from "@/components/form";
import { OnView } from "@/components/nav";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { conversations, messages, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { contacts } from "@/lib/contacts";
import { showDay } from "@/lib/dates";
export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), id = z.uuid().safeParse((await params).id), [c] = id.success ? await db.select().from(conversations).where(and(eq(conversations.id, id.data), or(eq(conversations.aId, me.id), eq(conversations.bId, me.id)))) : [];
  if (!c) notFound();
  const to = c.aId === me.id ? c.bId : c.aId, [u] = await db.select({ name: users.name, role: users.role }).from(users).where(eq(users.id, to)), can = (await contacts(me)).some((x) => x.id === to);
  const list = await db.select().from(messages).where(eq(messages.conversationId, c.id)).orderBy(asc(messages.createdAt)), unread = list.filter((m) => m.senderId !== me.id && !m.readAt).length;
  return <Page title={u!.name} intro={u!.role[0]!.toUpperCase() + u!.role.slice(1)} extra={<Link href="/messages">All messages</Link>}><OnView run={readMessages.bind(null, c.id)} when={unread} /><Panel><div className="chat">{list.map((m) => <div key={m.id} className={m.senderId === me.id ? "me" : ""}><p className="pre">{m.body}</p><span className="soft sm">{showDay(m.createdAt)} at {m.createdAt.toISOString().slice(11, 16)}{m.senderId === me.id && m.readAt ? ", read" : ""}</span></div>)}</div>{can ? <Form action={sendMessage} hidden={{ to }} clear><Field label="Your message"><textarea name="body" required /></Field><button className="b">Send</button></Form> : <p className="soft">You can no longer message this person.</p>}</Panel></Page>;
}
