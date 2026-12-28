import Link from "next/link";
import { addEvent, deleteEvent } from "@/app/course-actions";
import { Form } from "@/components/form";
import { Field, Page, Panel, Leaf } from "@/components/ui";
import { isStaff, myClasses } from "@/lib/access";
import { agenda } from "@/lib/agenda";
import { requireUser } from "@/lib/auth";
import { addDays, showDay, today } from "@/lib/dates";
export default async function Calendar({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireUser(), q = (await searchParams).month, month = typeof q === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(q) ? q : today().slice(0, 7), first = `${month}-01`;
  const next = addDays(first, 31).slice(0, 7), prev = addDays(first, -1).slice(0, 7), last = addDays(`${next}-01`, -1), start = addDays(first, -((new Date(first).getUTCDay() + 6) % 7));
  const days = Array.from({ length: Math.ceil(((Date.parse(last) - Date.parse(start)) / 864e5 + 1) / 7) * 7 }, (_, i) => addDays(start, i)), list = await agenda(me, first, last), staff = isStaff(me), cs = staff ? await myClasses(me) : [];
  const title = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(first));
  return <Page title={title} extra={<div className="row"><Link className="b o s" href={`?month=${prev}`}>Previous</Link><Link className="b o s" href="/calendar">Today</Link><Link className="b o s" href={`?month=${next}`}>Next</Link><Link className="b s" href="/timetable">Timetable</Link>{me.role !== "student" && <><Link className="b s" href="/meetings">Meetings</Link><Link className="b s" href="/slips">Slips</Link></>}</div>}>
    <div className="month">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="dow">{d}</div>)}{days.map((d) => <div key={d} className={`${d.startsWith(month) ? "" : "out"}${d === today() ? " now" : ""}`}><span className={d.startsWith(month) ? "" : "soft"}>{Number(d.slice(8))}</span>{list.filter((e) => e.day === d).map((e) => (e.href ? <Link key={e.key} href={e.href} title={`${e.title}, ${e.course}`}>{e.title}</Link> : <b key={e.key} title={`${e.title}, ${e.course}`}>{e.title}</b>))}</div>)}</div>
    <div className="two"><Panel title="This month">{list.length ? <ul className="list">{list.map((e) => <li key={e.key} className="dated"><Leaf day={e.day} /><div><div className="row between">{e.href ? <Link href={e.href}><h3>{e.title}</h3></Link> : <h3>{e.title}</h3>}<span className="tag">{e.kind}</span></div>{e.details && <p className="pre">{e.details}</p>}<span className="soft sm">{showDay(e.day)}{e.time ? ` at ${e.time}` : ""}, {e.course}</span>{e.eventId && <Form action={deleteEvent} hidden={{ eventId: e.eventId }}><button className="b o s">Remove event</button></Form>}</div></li>)}</ul> : <p className="soft">Nothing this month.</p>}</Panel>
    {staff && (me.role === "admin" || cs.length > 0) && <Panel title="Add an event"><Form action={addEvent} clear><Field label="For"><select name="classId">{me.role === "admin" && <option value="">Whole school</option>}{cs.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.subject}</option>)}</select></Field><Field label="Title"><input name="title" required /></Field><Field label="Date"><input type="date" name="day" required /></Field><Field label="Time (optional)"><input type="time" name="time" /></Field><Field label="Details (optional)"><textarea name="details" /></Field><button className="b">Add event</button></Form></Panel>}</div></Page>;
}
