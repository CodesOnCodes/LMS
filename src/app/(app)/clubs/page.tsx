import { eq, inArray } from "drizzle-orm";
import { addClub, deleteClub, setClub } from "@/app/life-actions";
import { Form } from "@/components/form";
import { Field, Meter, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { clubMembers, clubs, users } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { childrenOf } from "@/lib/slips";
import { DAYS } from "@/lib/timetable";
export default async function Clubs() {
  const me = await requireUser(), admin = me.role === "admin", staff = isStaff(me), list = await db.select().from(clubs).where(eq(clubs.schoolId, me.schoolId)).orderBy(clubs.weekday, clubs.starts);
  const all = list.length ? await db.select({ clubId: clubMembers.clubId, id: users.id, name: users.name }).from(clubMembers).innerJoin(users, eq(users.id, clubMembers.studentId)).where(inArray(clubMembers.clubId, list.map((c) => c.id))).orderBy(clubMembers.joinedAt, clubMembers.studentId) : [];
  const kids = me.role === "parent" ? await childrenOf(me) : me.role === "student" ? [{ id: me.id, name: "You" }] : [];
  return <Page title="Clubs" intro={staff ? "After-school clubs, who is in, and who is waiting." : me.role === "parent" ? "Sign your child up. If a club is full, they join the line." : "What's on after school. Ask a parent to sign you up."}><div className={admin ? "two" : "col"}><div className="col">{list.length ? list.map((c) => {
    const line = all.filter((m) => m.clubId === c.id), left = Math.max(0, c.places - line.length);
    return <Panel key={c.id} title={c.name}><p className="soft">{DAYS[c.weekday - 1]}, {c.starts} to {c.ends}</p>{c.details && <p className="pre">{c.details}</p>}<Meter value={(100 * Math.min(line.length, c.places)) / c.places} label="Places taken" /><span className="soft sm">{left ? `${left} of ${c.places} places left` : line.length > c.places ? `Full, with ${line.length - c.places} waiting` : "Full"}</span>
      {kids.map((k) => { const at = line.findIndex((m) => m.id === k.id); if (at < 0 && me.role === "student") return null; return <div key={k.id} className="row between"><span><b>{k.name}</b>{at < 0 ? "" : at < c.places ? (k.name === "You" ? " have a place" : " has a place") : `: number ${at - c.places + 1} in line`}</span>{me.role === "parent" && <Form action={setClub} hidden={{ clubId: c.id, studentId: k.id, join: at < 0 ? "yes" : "no" }}><button className={at < 0 ? "b s" : "b o s"} aria-label={`${at < 0 ? "Sign up" : "Take out"} ${k.name}, ${c.name}`}>{at < 0 ? (left ? "Sign up" : "Join the line") : "Take out"}</button></Form>}</div>; })}
      {staff && line.length > 0 && <details><summary>See the register</summary><ol className="list">{line.map((m, i) => <li key={m.id} className="row between"><span>{m.name}</span>{i >= c.places && <span className="tag">Waiting</span>}</li>)}</ol></details>}
      {admin && <details><summary>Remove this club</summary><Form action={deleteClub} hidden={{ clubId: c.id }}><p>Families of everyone in it will be told.</p><button className="b o">Remove club</button></Form></details>}</Panel>;
  }) : <Panel><p className="soft">No clubs yet.</p></Panel>}</div>
    {admin && <Panel title="Add a club"><Form action={addClub} clear><Field label="Name"><input name="name" placeholder="Chess club" required /></Field><Field label="About it (optional)"><textarea name="details" /></Field><Field label="Day"><select name="weekday">{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></Field><div className="pair"><Field label="Starts"><input type="time" name="starts" required /></Field><Field label="Ends"><input type="time" name="ends" required /></Field></div><Field label="Places"><input type="number" name="places" min={1} max={500} defaultValue={15} required /></Field><button className="b">Add club</button></Form></Panel>}</div></Page>;
}
