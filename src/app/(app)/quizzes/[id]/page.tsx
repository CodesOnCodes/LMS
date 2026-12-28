import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { addQuestion, deleteQuestion, deleteQuiz, markWritten, publishQuiz, startQuiz } from "@/app/course-actions";
import { Form } from "@/components/form";
import { TakeQuiz } from "@/components/quiz";
import { Field, Page, Panel, Ring } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isStaff } from "@/lib/access";
import { closeExpired } from "@/lib/attempts";
import { classOr404, requireUser } from "@/lib/auth";
import { showDay, today } from "@/lib/dates";
import { endsAt, KINDS, type Kind } from "@/lib/quiz";
type Q = typeof t.questions.$inferSelect;
const say = (q: Q, a: string[] | undefined) => !a?.some((x) => x.trim()) ? "No answer" : q.options.length ? a.map((i) => q.options[Number(i)] ?? "").join(", ") : a[0]!;
const truth = (q: Q) => (q.options.length ? q.right.map((i) => q.options[Number(i)]).join(", ") : q.right.join(" or "));
export default async function Quiz({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("admin", "teacher", "student"), id = z.uuid().safeParse((await params).id), [quiz] = id.success ? await db.select().from(t.quizzes).where(eq(t.quizzes.id, id.data)) : [];
  if (!quiz) notFound();
  const c = await classOr404(me, quiz.classId), staff = isStaff(me);
  if (!staff && !quiz.published) notFound();
  await closeExpired(quiz.id);
  const qs = await db.select().from(t.questions).where(eq(t.questions.quizId, quiz.id)).orderBy(t.questions.createdAt), max = qs.reduce((a, q) => a + q.points, 0);
  const tries = await db.select({ a: t.attempts, name: t.users.name }).from(t.attempts).innerJoin(t.users, eq(t.users.id, t.attempts.studentId)).where(and(eq(t.attempts.quizId, quiz.id), staff ? undefined : eq(t.attempts.studentId, me.id))).orderBy(t.users.name, t.attempts.startedAt);
  const back = <Link href={`/classes/${c.id}/work`}>{c.subject}, {c.name}</Link>, facts = `${qs.length} ${qs.length === 1 ? "question" : "questions"}, ${max} points. Closes ${showDay(quiz.dueOn)}.${quiz.minutes ? ` You get ${quiz.minutes} minutes.` : ""}`;
  if (!staff) {
    const open = tries.find((x) => !x.a.submittedAt)?.a, done = tries.filter((x) => x.a.submittedAt).map((x) => x.a), last = done.at(-1), left = quiz.tries - done.length, closed = quiz.dueOn < today();
    if (open) return <Page title={quiz.title} extra={back} intro={quiz.instructions}><TakeQuiz key={open.id} attemptId={open.id} saved={open.answers} ends={endsAt(open.startedAt, quiz.minutes)?.getTime() ?? null} questions={qs.map(({ id, kind, prompt, options, points }) => ({ id, kind, prompt, options, points }))} /></Page>;
    const best = Math.max(-1, ...done.map((d) => d.score ?? -1)), start = left > 0 && !closed && <Form action={startQuiz} hidden={{ quizId: quiz.id }}><button className={last ? "b o" : "b"}>{last ? `Try again, ${left} left` : "Start the quiz"}</button></Form>;
    if (!last) return <Page title={quiz.title} extra={back} intro={facts}><Panel>{quiz.instructions && <p className="pre">{quiz.instructions}</p>}{closed ? <p>This quiz has closed.</p> : <><p>{quiz.minutes ? "The clock starts when you do, and keeps going if you leave. Your answers save as you go." : "Take your time. Your answers save as you go."}</p>{start}</>}</Panel></Page>;
    return <Page title={best >= 0 ? `You scored ${best} out of ${max}` : "Handed in. Your teacher will mark it soon."} extra={back} intro={quiz.title}><div className="two"><Panel title="Your last try"><ul className="list">{qs.map((q) => { const m = last.marks?.[q.id]; return <li key={q.id}><div className="row between"><h3 className="pre">{q.prompt}</h3><span className={`tag${m === 0 ? " hot" : ""}`}>{m === null || m === undefined ? "To be marked" : `${m} out of ${q.points}`}</span></div><p className="pre">{say(q, last.answers[q.id])}</p>{(left <= 0 || closed) && q.kind !== "written" && m !== q.points && <p className="soft">Right answer: {truth(q)}</p>}</li>; })}</ul></Panel><Panel><Ring value={best >= 0 && max ? (100 * best) / max : null} label="Your score" />{done.length > 1 && <p className="soft">Your best of {done.length} tries counts.</p>}{start}</Panel></div></Page>;
  }
  const done = tries.filter((x) => x.a.submittedAt);
  return <Page title={quiz.title} extra={back} intro={`${quiz.published ? "Published" : "Draft, hidden from students"}. ${facts.replace("You get", "Time limit:")} ${quiz.tries} ${quiz.tries > 1 ? "tries" : "try"} each.`}><div className="two"><div className="col"><Panel title="Questions">{qs.length ? <ul className="list">{qs.map((q) => <li key={q.id}><h3 className="pre">{q.prompt}</h3>{q.kind !== "written" && <p>Right answer: {truth(q)}</p>}{q.options.length > 0 && <p className="soft">Options: {q.options.join(", ")}</p>}<span className="soft sm">{KINDS[q.kind]}, {q.points} {q.points > 1 ? "points" : "point"}</span>{!quiz.published && <Form action={deleteQuestion} hidden={{ quizId: quiz.id, questionId: q.id }}><button className="b o s">Remove question</button></Form>}</li>)}</ul> : <p className="soft">No questions yet.</p>}
    {!quiz.published && <details open={!qs.length}><summary>Add a question</summary><Form action={addQuestion} hidden={{ quizId: quiz.id }} clear><Field label="Kind"><select name="kind">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k as Kind}>{v}</option>)}</select></Field><Field label="Question"><textarea name="prompt" required /></Field><Field label="Options or accepted answers, one on each line"><textarea name="options" placeholder={"Accra\n*Kumasi\nTamale"} /></Field><p className="soft sm">Put a * in front of each right option. For a short answer, list every answer you would accept. Leave this empty for true or false and written answers.</p><Field label="If it's true or false, the right answer is"><select name="truth"><option value="0">True</option><option value="1">False</option></select></Field><Field label="Points"><input name="points" type="number" min={1} max={100} defaultValue={1} required /></Field><button className="b">Add question</button></Form></details>}</Panel>
    <Panel title="Results">{done.length ? <ul className="list">{done.map(({ a, name }) => <li key={a.id}><div className="row between"><h3>{name}</h3><span className={`tag${a.score === null ? " hot" : ""}`}>{a.score === null ? "To mark" : `${a.score} out of ${max}`}</span></div><details open={a.score === null}><summary>See answers</summary><ul className="list">{qs.map((q) => <li key={q.id}><b className="pre">{q.prompt}</b><p className="pre">{say(q, a.answers[q.id])}</p>{q.kind === "written" ? <Form className="row" action={markWritten} hidden={{ attemptId: a.id, questionId: q.id }}><input name="points" type="number" min={0} max={q.points} defaultValue={a.marks?.[q.id] ?? ""} aria-label={`Points out of ${q.points}`} style={{ width: 96 }} required /><span>out of {q.points}</span><button className="b s">Save mark</button></Form> : <span className="soft sm">{a.marks?.[q.id] ?? 0} out of {q.points}</span>}</li>)}</ul></details></li>)}</ul> : <p className="soft">No one has taken it yet.</p>}</Panel></div>
    <Panel title="Settings"><Form action={publishQuiz} hidden={{ quizId: quiz.id, publish: quiz.published ? "no" : "yes" }}><p>{quiz.published ? "Students can see and take this quiz." : "Students can't see this quiz until you publish it."}</p><button className={quiz.published ? "b o" : "b"}>{quiz.published ? "Unpublish" : "Publish"}</button></Form><details><summary>Delete quiz</summary><Form action={deleteQuiz} hidden={{ quizId: quiz.id }}><p>This also deletes every student&apos;s answers and marks. It can&apos;t be undone.</p><button className="b o">Delete for good</button></Form></details></Panel></div></Page>;
}
