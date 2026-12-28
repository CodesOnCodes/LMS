import { Patch } from "@/components/cloth";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { addPerson } from "@/app/actions";
import { importPeople } from "@/app/school-actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
export default async function People() {
  const me = await requireUser("admin");
  const all = await db.select().from(users).where(eq(users.schoolId, me.schoolId)).orderBy(users.name);
  return <Page title="People" intro="Everyone with an account at your school."><div className="two"><div className="col">{(["admin", "teacher", "student", "parent"] as const).map((r) => { const list = all.filter((u) => u.role === r); return <Panel key={r} title={{ admin: "Administrators", teacher: "Teachers", student: "Students", parent: "Parents" }[r]}>{list.length ? <ul className="list">{list.map((u) => <li key={u.id} className="row between"><Link className="who" href={`/people/${u.id}`}><Patch id={u.id} name={u.name} /><b>{u.name}</b></Link><span className="soft sm">{u.active ? u.email : "Turned off"}</span></li>)}</ul> : <p className="soft">None yet.</p>}</Panel>; })}</div>
    <div className="col"><Panel title="Add a person"><Form action={addPerson} clear><Field label="Role"><select name="role" defaultValue="student"><option value="student">Student</option><option value="parent">Parent</option><option value="teacher">Teacher</option><option value="admin">Administrator</option></select></Field><Field label="Full name"><input name="name" required /></Field><Field label="Email"><input name="email" type="email" autoComplete="off" required /></Field><button className="b">Add person</button></Form></Panel>
    <Panel title="Import a list"><p className="soft">Add up to 200 people from a spreadsheet. The first line names the columns. Only name, email and role are needed.</p><pre className="code" tabIndex={0}>{"name,email,role,class,child email\nAma Owusu,ama@school.com,student,Grade 5 Blue,\nYaw Owusu,yaw@mail.com,parent,,ama@school.com"}</pre><p className="soft sm">A class name adds them to all its subjects. For one subject, write Grade 5 Blue: Maths. Separate several with a vertical bar.</p>
      <Form action={importPeople}><Field label="CSV file"><input type="file" name="file" accept=".csv,.txt,text/csv" /></Field><Field label="Or paste from your spreadsheet"><textarea name="text" /></Field><button className="b">Import people</button></Form></Panel></div></div></Page>;
}
