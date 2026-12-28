import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { answerCheck, startCheck } from "@/app/actions";
import { Form } from "@/components/form";
import { Maths, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { checks } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { NOT_SURE, question } from "@/lib/check";
import { lower } from "@/lib/gaps";
export default async function Check() {
  const me = await requireUser("student");
  const [c] = await db.select().from(checks).where(eq(checks.studentId, me.id)).orderBy(desc(checks.createdAt)).limit(1);
  if (c && !c.finishedAt) {
    const q = question(c.state);
    return <Page title="Fractions check" intro={`Question ${c.state.asked + 1}. Take your time.`}><Panel><Form key={c.state.asked} action={answerCheck} hidden={{ checkId: c.id, asked: c.state.asked }}><p className="ask"><Maths>{q.ask}</Maths></p>{q.bars.map(([a, b], i) => <div key={i} className="bar" role="img" aria-label={`Bar with ${a} of ${b} parts shaded`}>{Array.from({ length: b }, (_, x) => <i key={x} className={x < a ? "on" : ""} />)}</div>)}<div className="opts">{q.options.map((o, i) => <button key={o} name="choice" value={i}><Maths>{o}</Maths></button>)}</div><button className="b o" name="choice" value={NOT_SURE}>I&apos;m not sure yet</button></Form></Panel></Page>;
  }
  const weak = c?.state.results.filter((r) => r.level < 2).at(-1);
  return <Page title={!c ? "Find your next step in fractions" : weak ? `Next, we'll work on ${lower(weak.skill)}` : "You're ready for harder fractions"} intro={c ? "Thank you. Your teacher can see how you did." : "This is not a test. It helps your teacher know what to teach you next."}><Panel><p>{c ? "You can do the check again when your teacher asks you to." : "There are up to six questions. If you're not sure, just say so."}</p><div className="row"><form action={startCheck}><button className={c ? "b o" : "b"}>{c ? "Do it again" : "Start"}</button></form>{c && <Link className="b" href={`/students/${me.id}`}>See my progress</Link>}</div></Panel></Page>;
}
