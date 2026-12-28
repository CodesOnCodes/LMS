import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { readNotices } from "@/app/course-actions";
import { OnView } from "@/components/nav";
import { Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { notices } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { showDay } from "@/lib/dates";
export default async function Notices() {
  const me = await requireUser(), list = await db.select().from(notices).where(eq(notices.userId, me.id)).orderBy(desc(notices.createdAt)).limit(50);
  return <Page title="Updates" intro="What's new for you."><OnView run={readNotices} when={list.filter((n) => !n.readAt).length} /><Panel>{list.length ? <ul className="list">{list.map((n) => <li key={n.id} className="row between"><Link href={n.href}><b>{n.text}</b></Link><span className="soft sm">{showDay(n.createdAt)}</span></li>)}</ul> : <p className="soft">Nothing new yet.</p>}</Panel></Page>;
}
