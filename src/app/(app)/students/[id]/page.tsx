import { and, count, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import Link from "next/link";
import { recordEvidence, saveReport } from "@/app/actions";
import { giveMerit, removeMerit } from "@/app/school-actions";
import { Form } from "@/components/form";
import { MeritCloth, Swatchlet, ValueKey } from "@/components/merit";
import { Field, Key, Maths, Page, Panel, Ring, Swatch } from "@/components/ui";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isStaff, levelsFor, myClasses } from "@/lib/access";
import { requireUser, studentOr404 } from "@/lib/auth";
import { showDay } from "@/lib/dates";
import { draftReport, firstStep, levelName, lower } from "@/lib/gaps";
import { gradebook } from "@/lib/grades";
import { hasMap, skill, SKILLS } from "@/lib/skills";
import { isValue, VALUES } from "@/lib/values";
export default async function Student({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), s = await studentOr404(me, (await params).id), staff = isStaff(me), self = me.id === s.id;
  const levels = (await levelsFor([s.id])).get(s.id)!, next = firstStep(levels), any = Object.keys(levels).length > 0;
  const classes = await db.select({ id: t.classes.id, name: t.classes.name, subject: t.classes.subject, grade: t.classes.grade }).from(t.members).innerJoin(t.classes, eq(t.classes.id, t.members.classId)).where(eq(t.members.userId, s.id)).orderBy(t.classes.name);
  const allowed = new Set((staff ? await myClasses(me) : []).map((c) => c.id)), shared = classes.filter((c) => allowed.has(c.id)), sees = staff && me.role === "teacher" ? shared : classes;
  const none = ["00000000-0000-0000-0000-000000000000"], ids = sees.length ? sees.map((c) => c.id) : none;
  const marks = await db.select({ id: t.submissions.id, title: t.assignments.title, max: t.assignments.maxScore, score: t.submissions.score, feedback: t.submissions.feedback, at: t.submissions.gradedAt }).from(t.submissions).innerJoin(t.assignments, eq(t.assignments.id, t.submissions.assignmentId)).where(and(eq(t.submissions.studentId, s.id), isNotNull(t.submissions.gradedAt), inArray(t.assignments.classId, ids))).orderBy(desc(t.submissions.gradedAt)).limit(20);
  const att = await db.select({ status: t.attendance.status, n: count() }).from(t.attendance).where(and(eq(t.attendance.studentId, s.id), inArray(t.attendance.classId, ids))).groupBy(t.attendance.status);
  const reports = await db.select({ id: t.reports.id, body: t.reports.body, at: t.reports.approvedAt, c: t.classes.name, classId: t.reports.classId }).from(t.reports).innerJoin(t.classes, eq(t.classes.id, t.reports.classId)).where(and(eq(t.reports.studentId, s.id), isNotNull(t.reports.approvedAt), inArray(t.reports.classId, ids))).orderBy(desc(t.reports.approvedAt));
  const drafts = staff ? await db.select().from(t.reports).where(and(eq(t.reports.studentId, s.id), isNull(t.reports.approvedAt), inArray(t.reports.classId, ids))) : [];
  const seen = staff ? await db.select().from(t.evidence).where(eq(t.evidence.studentId, s.id)).orderBy(desc(t.evidence.createdAt)).limit(12) : [];
  const grades = await Promise.all(sees.map(async (c) => ({ ...c, g: (await gradebook(c.id, [s.id])).overall(s.id) })));
  const merits = (await db.select({ m: t.merits, by: t.users.name }).from(t.merits).leftJoin(t.users, eq(t.users.id, t.merits.createdBy)).where(eq(t.merits.studentId, s.id)).orderBy(t.merits.createdAt)).flatMap((x) => (isValue(x.m.value) ? [{ ...x.m, value: x.m.value, by: x.by }] : []));
  const total = att.reduce((a, x) => a + x.n, 0), here = att.filter((x) => x.status === "present" || x.status === "late").reduce((a, x) => a + x.n, 0);
  const title = !any ? s.name : next ? (self ? `Your next step is ${lower(next)}` : `${s.name}'s next step is ${lower(next)}`) : `${self ? "You are" : `${s.name} is`} secure in every skill checked`;
  return <Page title={title} intro={[any && !self ? "" : s.name, ...classes.map((c) => `${c.name}, ${c.subject}`)].filter(Boolean).join(" · ")} extra={<Link href={`/students/${s.id}/report`}>Open the report card</Link>}><div className="two"><div className="col">
    <Panel title={self ? "Your cloth" : `${s.name}'s cloth`}><MeritCloth values={merits.map((m) => m.value)} name={s.name} />{merits.length ? <ul className="list">{merits.slice(-3).reverse().map((m) => <li key={m.id} className="merit-row"><Swatchlet v={m.value} /><div><b>{VALUES[m.value]}</b><p>{m.note}</p><span className="soft sm">{m.by ?? "Staff"}, {showDay(m.createdAt)}</span></div>{staff && (me.role === "admin" || m.createdBy === me.id) && <Form action={removeMerit} hidden={{ meritId: m.id }}><button className="link" aria-label={`Remove ${VALUES[m.value]}: ${m.note}`}>Remove</button></Form>}</li>)}</ul> : <p className="soft">A new strip is woven in each time a teacher sees something worth praising.</p>}<ValueKey />
      {staff && <details><summary>Weave a strip</summary><Form action={giveMerit} hidden={{ studentId: s.id }} clear><Field label="Value"><select name="value">{Object.entries(VALUES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field><Field label="What the child did"><textarea name="note" required /></Field><p className="soft sm">The child and their family will see this.</p><button className="b">Weave it in</button></Form></details>}</Panel>
    {grades.length > 0 && <Panel title="Grades so far"><div className="row" style={{ gap: 28 }}>{grades.map((c) => <div key={c.id} className="stack" style={{ justifyItems: "center" }}><Ring value={c.g} label={c.subject} /><b>{c.subject}</b></div>)}</div></Panel>}
    <Panel title="Maths skills">{any ? <><ul className="skills">{SKILLS.map((k) => <li key={k.id} className={k.id === next ? "root" : ""}><Swatch level={levels[k.id]} /><b>{k.name}</b><span className="soft sm">{k.id === next ? "Start here. " : ""}{levelName(levels[k.id])}</span></li>)}</ul><Key /></> : <p>Nothing has been checked yet.</p>}
      {next && <><h3>{staff ? "What to try" : "Try this at home"}</h3><p><Maths>{staff ? skill(next).teach : skill(next).home}</Maths></p></>}</Panel>
    {staff && <Panel title="What we saw">{seen.length ? <ul className="list">{seen.map((e) => <li key={e.id}><b>{skill(e.skill).name}: {levelName(e.level as 0 | 1 | 2).toLowerCase()}</b>{e.note && <p><Maths>{e.note}</Maths></p>}<span className="soft sm">{e.source}, {showDay(e.createdAt)}</span></li>)}</ul> : <p className="soft">No evidence yet.</p>}
      <details><summary>Record what you saw</summary><Form action={recordEvidence} hidden={{ studentId: s.id }} clear><Field label="Skill"><select name="skill">{SKILLS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></Field><Field label="Level"><select name="level" defaultValue="1"><option value="2">Secure</option><option value="1">Shaky</option><option value="0">Gap</option></select></Field><Field label="What you saw"><textarea name="note" required /></Field><button className="b">Save</button></Form></details></Panel>}
    <Panel title="Marks">{marks.length ? <ul className="list">{marks.map((m) => <li key={m.id}><div className="row between"><b>{m.title}</b><span>{m.score} out of {m.max}</span></div>{m.feedback && <p className="pre">{m.feedback}</p>}<span className="soft sm">{showDay(m.at!)}</span></li>)}</ul> : <p className="soft">No marked work yet.</p>}</Panel>
  </div><div className="col">
    <Panel title="Attendance">{total ? <><h3>{here} of {total} lessons attended</h3><p className="soft">{att.map((x) => `${x.status[0]!.toUpperCase()}${x.status.slice(1)}: ${x.n}`).join(", ")}</p></> : <p className="soft">Not taken yet.</p>}</Panel>
    {shared.map((c) => {
      const d = drafts.find((x) => x.classId === c.id), sent = reports.some((r) => r.classId === c.id);
      const form = <Form key={d?.id ?? `new-${reports.length}`} action={saveReport} hidden={{ classId: c.id, studentId: s.id }}><Field label={d ? "Saved draft. Only staff can see it." : "Suggested draft. Edit it before approving."}><textarea name="body" defaultValue={d?.body ?? (hasMap(c) ? draftReport(s.name, levels) : "")} style={{ minHeight: 190 }} required /></Field><div className="row"><button className="b" name="approve" value="yes">Approve for family</button><button className="b o">Save draft</button></div></Form>;
      return <Panel key={c.id} title={`Report comment, ${c.name}`}>{sent && !d ? <><p>The latest comment is approved. The family can see it.</p><details><summary>Write another</summary>{form}</details></> : form}</Panel>;
    })}
    <Panel title="Approved reports">{reports.length ? <ul className="list">{reports.map((r) => <li key={r.id}><p className="pre">{r.body}</p><span className="soft sm">{r.c}, {showDay(r.at!)}</span></li>)}</ul> : <p className="soft">None yet.</p>}</Panel>
  </div></div></Page>;
}
