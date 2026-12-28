import { Patch } from "@/components/cloth";
import { and, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import Link from "next/link";
import { settleCheckin } from "@/app/care-actions";
import { Form } from "@/components/form";
import { Face } from "@/components/mood";
import { Page, Panel } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { myClasses } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { addDays, showDay, today } from "@/lib/dates";
import { moodName } from "@/lib/mood";
export default async function Checkins() {
  const me = await requireUser("admin", "teacher"), mine = me.role === "admin" ? null : (await myClasses(me)).map((c) => c.id), now = today();
  const rows = mine && !mine.length ? [] : await db.select({ c: t.checkins, name: t.users.name }).from(t.checkins).innerJoin(t.users, eq(t.users.id, t.checkins.studentId)).where(and(eq(t.users.schoolId, me.schoolId), gte(t.checkins.day, addDays(now, -30)), or(eq(t.checkins.day, now), and(eq(t.checkins.talk, true), isNull(t.checkins.seenAt))), mine ? inArray(t.checkins.studentId, db.select({ id: t.members.userId }).from(t.members).where(inArray(t.members.classId, mine))) : undefined)).orderBy(desc(t.checkins.day), t.checkins.mood, t.users.name);
  const talk = rows.filter((r) => r.c.talk && !r.c.seenAt), day = rows.filter((r) => r.c.day === now);
  const one = (r: (typeof rows)[number]) => <div className="who"><Patch id={r.c.studentId} name={r.name} /><div><Link href={`/students/${r.c.studentId}`}><h3>{r.name}</h3></Link><span className="soft sm">{moodName(r.c.mood)}{r.c.day !== now && `, ${showDay(r.c.day)}`}</span></div><Face n={r.c.mood} /></div>;
  return <Page title="Check-ins" intro="How children say they feel today. Only their teachers and the office can see this."><div className="two"><div className="col">
    <Panel title="Would like to talk">{talk.length ? <ul className="list">{talk.map((r) => <li key={r.c.studentId + r.c.day}><div className="row between">{one(r)}<Form action={settleCheckin} hidden={{ studentId: r.c.studentId, day: r.c.day }}><button className="b s" aria-label={`I've talked to ${r.name}`}>I&apos;ve talked to them</button></Form></div>{r.c.note && <p className="pre">{r.c.note}</p>}</li>)}</ul> : <p className="soft">No one is waiting to talk.</p>}</Panel>
    <Panel title="Everyone today">{day.length ? <ul className="list">{day.map((r) => <li key={r.c.studentId}>{one(r)}{r.c.note && <p className="pre">{r.c.note}</p>}</li>)}</ul> : <p className="soft">No one has checked in yet today.</p>}</Panel>
  </div><Panel title="Before you act"><ul className="list"><li>Talk in private, and listen first.</li><li>If a child may be at risk, follow your school&apos;s child protection policy straight away.</li><li>Don&apos;t promise to keep a secret.</li></ul><p className="soft">This page isn&apos;t watched around the clock. It doesn&apos;t replace talking to children in person.</p></Panel></div></Page>;
}
