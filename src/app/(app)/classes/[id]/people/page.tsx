import { Patch } from "@/components/cloth";
import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { setMember } from "@/app/actions";
import { Form } from "@/components/form";
import { Field, Section, Panel } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { people } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
export default async function ClassPeople({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("admin", "teacher"), c = await classOr404(me, (await params).id), admin = me.role === "admin";
  const cols = await Promise.all((["student", "teacher"] as const).map(async (role) => {
    const on = await people(c.id, role), all = admin ? await db.select({ id: users.id, name: users.name }).from(users).where(and(eq(users.schoolId, me.schoolId), eq(users.role, role), eq(users.active, true))).orderBy(users.name) : [];
    return { role, on, off: all.filter((u) => !on.some((o) => o.id === u.id)) };
  }));
  return <Section title="People" intro="Who teaches and learns here."><div className="two">{cols.map(({ role, on, off }) => <Panel key={role} title={role === "student" ? "Students" : "Teachers"}>
    {off.length > 0 && <Form action={setMember} hidden={{ classId: c.id, member: "yes" }}><Field label={`Add a ${role}`}><select name="userId">{off.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field><button className="b">Add {role}</button></Form>}
    {on.length ? <ul className="list">{on.map((u) => <li key={u.id} className="row between">{role === "student" ? <Link className="who" href={`/students/${u.id}`}><Patch id={u.id} name={u.name} /><b>{u.name}</b></Link> : <span className="who"><Patch id={u.id} name={u.name} /><b>{u.name}</b></span>}{admin && <Form action={setMember} hidden={{ classId: c.id, userId: u.id, member: "no" }}><button className="b o" aria-label={`Remove ${u.name}`}>Remove</button></Form>}</li>)}</ul> : <p className="soft">None yet.</p>}</Panel>)}</div></Section>;
}
