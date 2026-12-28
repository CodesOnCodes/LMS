import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteFee, recordPayment, voidPayment } from "@/app/school-actions";
import { Form } from "@/components/form";
import { PrintButton } from "@/components/print";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { schools } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import { feesFor } from "@/lib/fees";
import { cedis } from "@/lib/money";
export default async function Fee({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("admin", "parent"), id = (await params).id, f = (await feesFor(me)).find((x) => x.id === id), admin = me.role === "admin";
  if (!f) notFound();
  const [school] = await db.select().from(schools).where(eq(schools.id, me.schoolId));
  return <Page title={f.title} intro={`${f.student}, due ${showDay(f.dueOn)}`} extra={<Link className="noprint" href="/fees">School fees</Link>}><div className="two"><Panel title="Statement"><p className="soft">{school!.name}</p><div className="stats money"><div><b>{cedis(f.amount)}</b>Billed</div><div><b>{cedis(f.got)}</b>Received</div><div><b>{cedis(Math.max(0, f.left))}</b>Left to pay</div></div>
    {f.payments.length ? <ul className="list">{f.payments.map((p) => <li key={p.id}><div className="row between"><b className={p.voided ? "gone" : ""}>{cedis(p.amount)}</b><span>{p.voided ? <span className="tag">Cancelled</span> : showDay(p.paidOn)}</span></div><span className="soft sm">{p.method}{p.reference && `, reference ${p.reference}`}. Receipt {p.id.slice(0, 8).toUpperCase()}</span>{admin && !p.voided && <details className="noprint"><summary>Cancel this payment</summary><Form action={voidPayment} hidden={{ paymentId: p.id }}><p>Use this if it was recorded by mistake. It stays in the record as cancelled.</p><button className="b o">Cancel payment</button></Form></details>}</li>)}</ul> : <p className="soft">No payments yet.</p>}<PrintButton>Print statement</PrintButton></Panel>
    <div className="col noprint">{admin && f.left > 0 && <Panel title="Record a payment"><Form action={recordPayment} hidden={{ feeId: f.id }} clear><Field label="Amount in cedis"><input name="amount" inputMode="decimal" defaultValue={(f.left / 100).toFixed(2)} required /></Field><Field label="How it was paid"><select name="method">{["Mobile money", "Bank transfer", "Cash", "Card", "Cheque"].map((m) => <option key={m}>{m}</option>)}</select></Field><Field label="Reference (optional)"><input name="reference" /></Field><Field label="Date paid"><input type="date" name="paidOn" defaultValue={today()} max={today()} required /></Field><button className="b">Record payment</button></Form></Panel>}
      {admin && !f.payments.length && <Panel><details><summary>Delete this fee</summary><Form action={deleteFee} hidden={{ feeId: f.id }}><button className="b o">Delete fee</button></Form></details></Panel>}{!admin && f.left > 0 && <Panel title="How to pay"><p>Pay the school the way you usually do. The office will record it here and you&apos;ll get an update.</p></Panel>}</div></div></Page>;
}
