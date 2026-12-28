import { desc, eq, inArray } from "drizzle-orm";
import { addPoll, managePoll, vote } from "@/app/school-actions";
import { db } from "@/db";
import { polls, votes } from "@/db/schema";
import { isStaff, type Me } from "@/lib/access";
import { Form } from "./form";
import { Field, Meter, Panel } from "./ui";
export async function Polls({ me, classId }: { me: Me; classId: string }) {
  const staff = isStaff(me), list = await db.select().from(polls).where(eq(polls.classId, classId)).orderBy(desc(polls.createdAt)), all = list.length ? await db.select().from(votes).where(inArray(votes.pollId, list.map((p) => p.id))) : [];
  if (!staff && !list.length) return null;
  return <Panel title="Polls">{staff && <details><summary>Start a poll</summary><Form action={addPoll} hidden={{ classId }} clear><Field label="Question"><input name="question" required /></Field><Field label="Answers, one on each line"><textarea name="options" required /></Field><button className="b">Start poll</button></Form></details>}
    {list.length ? <ul className="list">{list.map((p) => {
      const got = all.filter((v) => v.pollId === p.id), mine = got.find((v) => v.userId === me.id)?.choice, open = !staff && !p.closed;
      const pick = <Form action={vote} hidden={{ pollId: p.id }}><fieldset className="stack"><legend className="sr">{p.question}</legend>{p.options.map((o, i) => <label key={o} className="choice"><input type="radio" name="choice" value={i} defaultChecked={mine === i} required />{o}</label>)}</fieldset><button className="b">Vote</button></Form>;
      return <li key={p.id}><div className="row between"><h3>{p.question}</h3>{p.closed && <span className="tag">Closed</span>}</div>
        {open && mine === undefined ? pick : <><div className="stack">{p.options.map((o, i) => { const n = got.filter((v) => v.choice === i).length; return <div key={o} className="stack" style={{ gap: 6 }}><div className="row between"><span>{o}{mine === i && <b> (your vote)</b>}</span><span className="soft">{n}</span></div><Meter value={got.length ? (100 * n) / got.length : 0} label={o} /></div>; })}</div><span className="soft sm">{got.length} {got.length === 1 ? "vote" : "votes"}. No one is shown who chose what.</span>{open && <details><summary>Change your vote</summary>{pick}</details>}</>}
        {staff && <div className="row"><Form action={managePoll} hidden={{ pollId: p.id, do: p.closed ? "open" : "close" }}><button className="b o s">{p.closed ? "Open again" : "Close poll"}</button></Form><Form action={managePoll} hidden={{ pollId: p.id, do: "delete" }}><button className="b o s">Delete poll</button></Form></div>}</li>;
    })}</ul> : <p className="soft">No polls yet.</p>}</Panel>;
}
