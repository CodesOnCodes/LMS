import { and, eq } from "drizzle-orm";
import { saveAttendance } from "@/app/actions";
import { Form } from "@/components/form";
import { ClassTabs, Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { attendance, presence } from "@/db/schema";
import { people } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { isRealDay, showDay, today } from "@/lib/dates";
export default async function Attendance({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const me = await requireUser("admin", "teacher"), c = await classOr404(me, (await params).id), q = (await searchParams).day;
  const day = typeof q === "string" && isRealDay(q) && q <= today() ? q : today();
  const list = await people(c.id, "student"), rows = await db.select().from(attendance).where(and(eq(attendance.classId, c.id), eq(attendance.day, day))), was = new Map(rows.map((r) => [r.studentId, r.status]));
  return <Page title={`Attendance for ${showDay(day)}`} intro={rows.length ? "Already taken. You can still change it." : "Not taken yet. Everyone starts as present."} extra={<ClassTabs me={me} c={c} on="/attendance" />}><Panel>
    <form className="row"><Field label="Day"><input type="date" name="day" defaultValue={day} max={today()} key={day} /></Field><button className="b o" style={{ alignSelf: "end" }}>Show day</button></form>
    {list.length ? <Form key={day} action={saveAttendance} hidden={{ classId: c.id, day }}><ul className="list">{list.map((s) => <li key={s.id}><fieldset className="row between" style={{ border: 0, margin: 0, padding: 0 }}><legend style={{ float: "left" }}><b>{s.name}</b></legend><span className="pick">{presence.enumValues.map((v) => <label key={v}><input type="radio" name={`s-${s.id}`} value={v} defaultChecked={(was.get(s.id) ?? "present") === v} />{v[0]!.toUpperCase() + v.slice(1)}</label>)}</span></fieldset></li>)}</ul><button className="b">Save attendance</button></Form> : <p>No students in this class yet.</p>}</Panel></Page>;
}
