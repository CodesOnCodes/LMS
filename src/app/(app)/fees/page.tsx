import Link from "next/link";
import { addFee } from "@/app/school-actions";
import { Form } from "@/components/form";
import { Field, Meter, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { myClasses } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { showDay } from "@/lib/dates";
import { feesFor } from "@/lib/fees";
import { cedis } from "@/lib/money";
import { and, eq } from "drizzle-orm";
const SHOW = { open: "To pay", overdue: "Overdue", paid: "Paid", all: "All" } as const;
export default async function Fees({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const me = await requireUser("admin", "parent"), admin = me.role === "admin", all = await feesFor(me), asked = (await searchParams).show ?? "", show = asked in SHOW ? (asked as keyof typeof SHOW) : "open";
  const list = all.filter((f) => (show === "all" ? true : show === "paid" ? f.left <= 0 : show === "overdue" ? f.state === "Overdue" : f.left > 0));
  const billed = all.reduce((a, f) => a + f.amount, 0), got = all.reduce((a, f) => a + f.got, 0), late = all.filter((f) => f.state === "Overdue").reduce((a, f) => a + f.left, 0);
  const kids = admin ? await db.select({ id: users.id, name: users.name }).from(users).where(and(eq(users.schoolId, me.schoolId), eq(users.role, "student"), eq(users.active, true))).orderBy(users.name) : [], classes = admin ? await myClasses(me) : [];
  return <Page title="School fees" intro={admin ? "What families owe, what they have paid, and what is late." : billed - got > 0 ? `You have ${cedis(billed - got)} left to pay.` : "Nothing to pay right now."}>
    {all.length > 0 && <Panel><div className="stats money"><div><b>{cedis(billed)}</b>Billed</div><div><b>{cedis(got)}</b>Received</div><div><b>{cedis(billed - got)}</b>Left to pay</div><div><b className={late ? "bad" : ""}>{cedis(late)}</b>Overdue</div></div><Meter value={billed ? (100 * got) / billed : 0} label="Received" /></Panel>}
    <div className={admin ? "two" : "col"}><Panel title="Fees"><nav className="row" aria-label="Show">{(Object.keys(SHOW) as (keyof typeof SHOW)[]).map((k) => <Link key={k} className={`b s${k === show ? "" : " o"}`} aria-current={k === show ? "page" : undefined} href={`/fees?show=${k}`}>{SHOW[k]}</Link>)}</nav>
      {list.length ? <ul className="list">{list.map((f) => <li key={f.id}><div className="row between"><Link href={`/fees/${f.id}`}><h3>{f.student}</h3></Link><span className={`tag${f.state === "Overdue" ? " hot" : ""}`}>{f.state}</span></div><div className="row between"><span className="soft">{f.title}, due {showDay(f.dueOn)}</span><b>{f.left > 0 ? `${cedis(f.left)} left` : cedis(f.amount)}</b></div></li>)}</ul> : <p className="soft">Nothing here.</p>}</Panel>
      {admin && <Panel title="Bill families"><Form action={addFee} clear><Field label="Who"><select name="who" required defaultValue=""><option value="" disabled>Choose</option><optgroup label="Everyone in a class">{classes.filter((c, i) => classes.findIndex((x) => x.name === c.name) === i).map((c) => <option key={c.id} value={`class:${c.id}`}>{c.name}</option>)}</optgroup><optgroup label="One student">{kids.map((k) => <option key={k.id} value={`student:${k.id}`}>{k.name}</option>)}</optgroup></select></Field><Field label="What it is for"><input name="title" placeholder="Term 2 tuition" required /></Field><Field label="Amount for each student, in cedis"><input name="amount" inputMode="decimal" placeholder="4500.00" required /></Field><Field label="Due date"><input type="date" name="dueOn" required /></Field><button className="b">Send bill</button></Form></Panel>}</div>
  </Page>;
}
