import { eq } from "drizzle-orm";
import Link from "next/link";
import { addPerson } from "@/app/actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
export default async function People() {
  const me = await requireUser("admin");
  const all = await db.select().from(users).where(eq(users.schoolId, me.schoolId)).orderBy(users.name);
  return <Page title="People" intro="Everyone with an account at your school."><div className="two"><div className="col">{(["admin", "teacher", "student", "parent"] as const).map((r) => { const list = all.filter((u) => u.role === r); return <Panel key={r} title={{ admin: "Administrators", teacher: "Teachers", student: "Students", parent: "Parents" }[r]}>{list.length ? <ul className="list">{list.map((u) => <li key={u.id} className="row between"><Link href={`/people/${u.id}`}><b>{u.name}</b></Link><span className="soft sm">{u.active ? u.email : "Turned off"}</span></li>)}</ul> : <p className="soft">None yet.</p>}</Panel>; })}</div>
    <Panel title="Add a person"><Form action={addPerson} clear><Field label="Role"><select name="role" defaultValue="student"><option value="student">Student</option><option value="parent">Parent</option><option value="teacher">Teacher</option><option value="admin">Administrator</option></select></Field><Field label="Full name"><input name="name" required /></Field><Field label="Email"><input name="email" type="email" autoComplete="off" required /></Field><button className="b">Add person</button></Form></Panel></div></Page>;
}
