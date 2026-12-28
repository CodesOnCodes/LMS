import { Patch } from "@/components/cloth";
import { and, desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { addCollector, recordPickup, removeCollector, undoPickup } from "@/app/life-actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { pickups } from "@/db/schema";
import { myClasses, people } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import { collectorsFor } from "@/lib/pickup";
import { childrenOf } from "@/lib/slips";
const at = (d: Date) => d.toISOString().slice(11, 16);
export default async function Pickup({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const me = await requireUser("admin", "teacher", "parent");
  if (me.role === "parent") {
    const kids = await childrenOf(me), ids = kids.map((k) => k.id), who = await collectorsFor(ids), past = ids.length ? await db.select().from(pickups).where(inArray(pickups.studentId, ids)).orderBy(desc(pickups.day)).limit(20) : [];
    return <Page title="Pick-up" intro="Choose who may collect your child. The school lets them leave with no one else.">{kids.length ? kids.map((k) => <div key={k.id} className="two"><Panel title={`Who may collect ${k.name}`}><ul className="list">{who.filter((w) => w.studentId === k.id).map((w) => <li key={w.key} className="row between"><div><b>{w.name}</b><br /><span className="soft sm">{[w.relation, w.phone].filter(Boolean).join(", ")}</span></div>{w.id && <Form action={removeCollector} hidden={{ collectorId: w.id }}><button className="b o s" aria-label={`Remove ${w.name}`}>Remove</button></Form>}</li>)}</ul>
      <details><summary>Add a person</summary><Form action={addCollector} hidden={{ studentId: k.id }} clear><Field label="Full name, as on their ID"><input name="name" autoComplete="off" required /></Field><Field label="Relationship to the child"><input name="relation" placeholder="Aunt, driver" required /></Field><Field label="Phone number"><input name="phone" type="tel" autoComplete="off" required /></Field><button className="b">Allow this person</button></Form></details></Panel>
      <Panel title="Recent pick-ups">{past.some((p) => p.studentId === k.id) ? <ul className="list">{past.filter((p) => p.studentId === k.id).slice(0, 7).map((p) => <li key={p.id}><b>{p.collector}</b><span className="soft sm">{showDay(p.day)} at {at(p.createdAt)}</span></li>)}</ul> : <p className="soft">None recorded yet.</p>}</Panel></div>) : <Panel><p>No child is linked to your account yet. Please contact the school.</p></Panel>}</Page>;
  }
  const cs = await myClasses(me), names = [...new Set(cs.map((c) => c.name))], asked = (await searchParams).class, pick = names.includes(asked ?? "") ? asked! : names[0];
  const kids = [...new Map((await Promise.all(cs.filter((c) => c.name === pick).map((c) => people(c.id, "student")))).flat().map((k) => [k.id, k])).values()].sort((a, b) => a.name.localeCompare(b.name)), ids = kids.map((k) => k.id);
  const who = await collectorsFor(ids), gone = ids.length ? await db.select().from(pickups).where(and(inArray(pickups.studentId, ids), eq(pickups.day, today()))) : [], left = kids.length - gone.length;
  return <Page title="Pick-up" intro={kids.length ? (left ? `${left} of ${kids.length} children in ${pick} still to be collected today.` : "Everyone has been collected today.") : "No students yet."}>{names.length > 1 && <nav className="row" aria-label="Class">{names.map((n) => <Link key={n} className={`b s${n === pick ? "" : " o"}`} aria-current={n === pick ? "page" : undefined} href={`/pickup?class=${encodeURIComponent(n)}`}>{n}</Link>)}</nav>}
    <Panel><p className="soft">Check the person&apos;s ID against the list. If they aren&apos;t on it, call the family first.</p><ul className="list">{kids.map((k) => { const g = gone.find((x) => x.studentId === k.id), ok = who.filter((w) => w.studentId === k.id); return <li key={k.id}>{g ? <div className="row between"><div className="who"><Patch id={k.id} name={k.name} /><div><h3>{k.name}</h3><span className="soft sm">Left at {at(g.createdAt)} with {g.collector}</span></div></div><Form action={undoPickup} hidden={{ studentId: k.id }}><button className="link" aria-label={`Undo pick-up for ${k.name}`}>Undo</button></Form></div>
      : <details><summary className="end"><Patch id={k.id} name={k.name} />{k.name}</summary>{ok.length ? <ul className="list">{ok.map((w) => <li key={w.key} className="row between"><div><b>{w.name}</b><br /><span className="soft sm">{[w.relation, w.phone].filter(Boolean).join(", ")}</span></div><Form action={recordPickup} hidden={{ studentId: k.id, who: w.key }}><button className="b s" aria-label={`${k.name} collected by ${w.name}`}>Collected</button></Form></li>)}</ul> : <p className="bad">No one is on this child&apos;s list yet. Call the family.</p>}</details>}</li>; })}</ul></Panel></Page>;
}
