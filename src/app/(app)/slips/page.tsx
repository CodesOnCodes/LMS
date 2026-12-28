import { inArray } from "drizzle-orm";
import { deleteSlip, remindSlip, sendSlip, signSlip } from "@/app/family-actions";
import { Form } from "@/components/form";
import { Field, Meter, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { slipAnswers } from "@/db/schema";
import { myClasses } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import { slipsForParent, slipsForStaff, slipStudents } from "@/lib/slips";
export default async function Slips() {
  const me = await requireUser("admin", "teacher", "parent");
  if (me.role === "parent") {
    const all = await slipsForParent(me), open = all.filter((x) => x.slip.dueOn >= today()), wait = open.filter((x) => !x.answer).length;
    return <Page title="Permission slips" intro={wait ? `${wait} ${wait > 1 ? "slips need" : "slip needs"} your answer.` : "You have answered everything."}><div className="col">{all.length ? all.map(({ slip: s, kid, answer: a }) => {
      const form = <Form action={signSlip} hidden={{ slipId: s.id, studentId: kid.id }}><fieldset className="stack"><legend className="sr">Your answer for {kid.name}</legend><label className="choice"><input type="radio" name="agreed" value="yes" defaultChecked={a?.agreed === true} required />Yes, I give permission</label><label className="choice"><input type="radio" name="agreed" value="no" defaultChecked={a?.agreed === false} required />No, I don&apos;t give permission</label></fieldset><Field label="Anything the school should know (optional)"><textarea name="note" defaultValue={a?.note} /></Field><Field label="Type your full name to sign"><input name="signedName" autoComplete="name" defaultValue={a?.signedName} required /></Field><button className="b">Sign and send</button></Form>;
      return <Panel key={s.id + kid.id} title={s.title}><div className="row"><span className="tag">{kid.name}</span><span className="soft sm">Answer by {showDay(s.dueOn)}</span></div><p className="pre">{s.details}</p>{a && <p className="good">You said {a.agreed ? "yes" : "no"}. Signed by {a.signedName}, {showDay(a.signedAt)}.</p>}{s.dueOn < today() ? !a && <p className="bad">The last day to answer has passed. Please contact the school.</p> : a ? <details><summary>Change your answer</summary>{form}</details> : form}</Panel>;
    }) : <Panel><p className="soft">Nothing to sign yet.</p></Panel>}</div></Page>;
  }
  const cs = await myClasses(me), list = await slipsForStaff(me), said = list.length ? await db.select().from(slipAnswers).where(inArray(slipAnswers.slipId, list.map((s) => s.id))) : [];
  const rows = await Promise.all(list.map(async (s) => ({ s, kids: await slipStudents(s) })));
  return <Page title="Permission slips" intro="Ask families, see who has answered, and remind the rest."><div className="two"><div className="col">{rows.length ? rows.map(({ s, kids }) => {
    const got = kids.map((k) => ({ ...k, a: said.find((x) => x.slipId === s.id && x.studentId === k.id) })), yes = got.filter((k) => k.a?.agreed), no = got.filter((k) => k.a && !k.a.agreed), wait = got.filter((k) => !k.a), c = cs.find((x) => x.id === s.classId);
    return <Panel key={s.id} title={s.title}><p className="soft">{c ? `${c.name}, ${c.subject}` : "Whole school"}. Answer by {showDay(s.dueOn)}</p><div className="stats"><div><b>{yes.length}</b>Yes</div><div><b>{no.length}</b>No</div><div><b>{wait.length}</b>Waiting</div></div><Meter value={kids.length ? (100 * (yes.length + no.length)) / kids.length : 0} label="Answered" />
      <details><summary>See the slip and every answer</summary><div className="stack"><p className="pre">{s.details}</p><ul className="list">{got.map((k) => <li key={k.id}><div className="row between"><b>{k.name}</b><span className={`tag${k.a && !k.a.agreed ? " hot" : ""}`}>{k.a ? (k.a.agreed ? "Yes" : "No") : "Waiting"}</span></div>{k.a && <span className="soft sm">Signed by {k.a.signedName}, {showDay(k.a.signedAt)}</span>}{k.a?.note && <p className="pre">{k.a.note}</p>}</li>)}</ul></div></details>
      <div className="row">{wait.length > 0 && s.dueOn >= today() && <Form action={remindSlip} hidden={{ slipId: s.id }}><button className="b s">Remind those waiting</button></Form>}{wait.length === kids.length && <Form action={deleteSlip} hidden={{ slipId: s.id }}><button className="b o s">Delete slip</button></Form>}</div></Panel>;
  }) : <Panel><p className="soft">No slips yet.</p></Panel>}</div>
    <Panel title="Send a slip">{me.role === "admin" || cs.length ? <Form action={sendSlip} clear><Field label="For"><select name="classId">{me.role === "admin" && <option value="">Whole school</option>}{cs.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.subject}</option>)}</select></Field><Field label="Title"><input name="title" placeholder="Trip to the Science Museum" required /></Field><Field label="What parents are agreeing to"><textarea name="details" required /></Field><Field label="Last day to answer"><input type="date" name="dueOn" min={today()} required /></Field><p className="soft sm">Slips can&apos;t be edited once sent, so every family signs the same words.</p><button className="b">Send to families</button></Form> : <p>You need a course first.</p>}</Panel></div></Page>;
}
