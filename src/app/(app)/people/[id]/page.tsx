import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { resetPassword, setActive, setGuardian } from "@/app/actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { guardians, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
export default async function Person({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("admin"), id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [u] = await db.select().from(users).where(and(eq(users.id, id.data), eq(users.schoolId, me.schoolId)));
  if (!u) notFound();
  const kids = await db.select({ id: users.id, name: users.name }).from(guardians).innerJoin(users, eq(users.id, guardians.studentId)).where(eq(guardians.parentId, u.id)).orderBy(users.name);
  const others = u.role === "parent" ? (await db.select({ id: users.id, name: users.name }).from(users).where(and(eq(users.schoolId, me.schoolId), eq(users.role, "student"))).orderBy(users.name)).filter((s) => !kids.some((k) => k.id === s.id)) : [];
  return <Page title={u.name} intro={`${u.email}, ${u.role}`} ><div className="two"><div className="col">
    {u.role === "student" && <Panel><Link className="b" href={`/students/${u.id}`}>See learning progress</Link></Panel>}
    {u.role === "parent" && <Panel title="Children">{kids.length ? <ul className="list">{kids.map((k) => <li key={k.id}><b>{k.name}</b><Form action={setGuardian} hidden={{ parentId: u.id, studentId: k.id, link: "no" }}><button className="b o">Remove link</button></Form></li>)}</ul> : <p className="soft">No children linked yet.</p>}
      {others.length > 0 && <Form action={setGuardian} hidden={{ parentId: u.id, link: "yes" }}><Field label="Link a child"><select name="studentId">{others.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><p className="soft sm">This parent will see the child&apos;s marks, attendance and approved reports.</p><button className="b">Link child</button></Form>}</Panel>}
  </div><Panel title="Account">{u.id === me.id ? <p>This is you. <Link href="/account">Change your password</Link></p> : <><Form action={resetPassword} hidden={{ userId: u.id }}><p>Give this person a new temporary password. It signs them out everywhere.</p><button className="b o">Reset password</button></Form><Form action={setActive} hidden={{ userId: u.id, active: u.active ? "no" : "yes" }}><p>{u.active ? "Turning the account off stops sign-in but keeps all records." : "This account is turned off."}</p><button className="b o">{u.active ? "Turn account off" : "Turn account on"}</button></Form></>}</Panel></div></Page>;
}
