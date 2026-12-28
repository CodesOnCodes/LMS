import { dyeVars } from "@/components/cloth";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { addSlot, addTerm, deleteSlot, deleteTerm } from "@/app/school-actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { terms } from "@/db/schema";
import { followed } from "@/lib/agenda";
import { requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import { DAYS, slotsFor, weekday } from "@/lib/timetable";
export default async function Timetable({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const me = await requireUser(), admin = me.role === "admin", all = await followed(me), names = [...new Set(all.map((c) => c.name))];
  const asked = (await searchParams).class, pick = names.includes(asked ?? "") ? asked : admin ? names[0] : undefined, shown = pick ? all.filter((c) => c.name === pick) : all;
  const list = await slotsFor(shown.map((c) => c.id)), year = await db.select().from(terms).where(eq(terms.schoolId, me.schoolId)).orderBy(terms.startsOn), now = weekday();
  const days = DAYS.map((name, i) => ({ name, n: i + 1, list: list.filter((s) => s.weekday === i + 1) })).filter((d) => d.n < 6 || d.list.length);
  const term = year.find((t) => t.startsOn <= today() && t.endsOn >= today());
  return <Page title="Timetable" intro={term ? `${term.name}, ${showDay(term.startsOn)} to ${showDay(term.endsOn)}` : "Lessons for a normal school week."} extra={<Link href="/calendar">Open the calendar</Link>}>
    {names.length > 1 && <nav className="row" aria-label="Class">{!admin && <Link className={`b s${pick ? " o" : ""}`} href="/timetable">All</Link>}{names.map((n) => <Link key={n} className={`b s${n === pick ? "" : " o"}`} aria-current={n === pick ? "page" : undefined} href={`/timetable?class=${encodeURIComponent(n)}`}>{n}</Link>)}</nav>}
    <div className="week" style={{ "--n": days.length } as React.CSSProperties}>{days.map((d) => <section key={d.n} className={d.n === now ? "now" : ""}><h2>{d.name}</h2>{d.list.length ? <ul>{d.list.map((s) => { const c = shown.find((x) => x.id === s.classId)!; return <li key={s.id} style={dyeVars(c.id, c.subject)}><span className="sm">{s.starts} to {s.ends}</span>{me.role === "parent" ? <b>{c.subject}</b> : <Link href={`/classes/${c.id}`}><b>{c.subject}</b></Link>}<span className="soft sm">{[pick || new Set(shown.map((x) => x.name)).size < 2 ? "" : c.name, s.room].filter(Boolean).join(", ")}</span>
      {admin && <Form action={deleteSlot} hidden={{ slotId: s.id }}><button className="link" aria-label={`Remove ${c.subject}, ${d.name} at ${s.starts}`}>Remove</button></Form>}</li>; })}</ul> : <p className="soft sm">No lessons</p>}</section>)}</div>
    {admin && <div className="two"><Panel title="Add a lesson">{shown.length ? <Form action={addSlot}><Field label="Course"><select name="classId">{shown.map((c) => <option key={c.id} value={c.id}>{c.subject}, {c.name}</option>)}</select></Field><Field label="Day"><select name="weekday">{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></Field><div className="pair"><Field label="Starts"><input type="time" name="starts" required /></Field><Field label="Ends"><input type="time" name="ends" required /></Field></div><Field label="Room (optional)"><input name="room" /></Field><p className="soft sm">You&apos;ll be told if the room, a teacher or a student is already busy.</p><button className="b">Add lesson</button></Form> : <p>Add a course on the home page first.</p>}</Panel>
      <Panel title="Terms">{year.length > 0 && <ul className="list">{year.map((t) => <li key={t.id}><b>{t.name}</b><span className="soft sm">{showDay(t.startsOn)} to {showDay(t.endsOn)}</span><Form action={deleteTerm} hidden={{ termId: t.id }}><button className="link" aria-label={`Remove ${t.name}`}>Remove</button></Form></li>)}</ul>}<Form action={addTerm} clear><Field label="Name"><input name="name" placeholder="Term 2" required /></Field><Field label="First day"><input type="date" name="startsOn" required /></Field><Field label="Last day"><input type="date" name="endsOn" required /></Field><p className="soft sm">Report cards use these dates.</p><button className="b">Add term</button></Form></Panel></div>}
  </Page>;
}
