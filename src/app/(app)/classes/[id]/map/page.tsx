import Link from "next/link";
import { notFound } from "next/navigation";
import { ClassTabs, Key, Maths, Page, Panel, Swatch } from "@/components/ui";
import { levelsFor, people } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { groups, isWeak, joinWords, levelName, lower } from "@/lib/gaps";
import { hasMap, isSkill, skill, SKILLS } from "@/lib/skills";
export default async function GapMap({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ skill?: string }> }) {
  const me = await requireUser("admin", "teacher"), c = await classOr404(me, (await params).id);
  if (!hasMap(c)) notFound();
  const list = await people(c.id, "student"), levels = await levelsFor(list.map((s) => s.id));
  const kids = list.map((s) => ({ ...s, levels: levels.get(s.id)! }));
  const weakest = [...SKILLS].sort((a, b) => kids.filter((k) => isWeak(k.levels, b.id)).length - kids.filter((k) => isWeak(k.levels, a.id)).length)[0]!.id;
  const q = (await searchParams).skill, on = typeof q === "string" && isSkill(q) ? q : weakest;
  const gs = groups(kids, on), n = gs.reduce((a, g) => a + g.children.length, 0), deep = gs.find((g) => g.cause !== on), checked = kids.some((k) => k.levels[on] !== undefined);
  const title = !checked ? `No one has been checked in ${lower(on)} yet` : !n ? `No gaps showing in ${lower(on)}` : deep ? `${n} ${n > 1 ? "children struggle" : "child struggles"} with ${lower(on)}. For ${deep.children.length}, the cause is ${lower(deep.cause)}.` : `${n} ${n > 1 ? "children need" : "child needs"} help with ${lower(on)}`;
  return <Page title={title} intro={`${c.name}. Each row is a child and each column a skill. Where the cloth is open, there is a gap.`} extra={<ClassTabs me={me} c={c} on="/map" />}><div className="two"><Panel>
    {kids.length ? <div><div className="r hd"><span />{SKILLS.map((s) => <Link key={s.id} scroll={false} href={`?skill=${s.id}`} aria-current={s.id === on ? "true" : undefined}>{s.name}</Link>)}</div>{kids.map((k) => <div className="r" key={k.id}><Link className="n" href={`/students/${k.id}`} aria-label={`${k.name}. ${SKILLS.map((s) => `${s.name}: ${levelName(k.levels[s.id])}`).join(", ")}`}>{k.name}</Link>{SKILLS.map((s) => <Swatch key={s.id} level={k.levels[s.id]} />)}</div>)}</div> : <p>No students in this class yet.</p>}<Key /></Panel>
    <Panel title={skill(on).name}>{gs.length ? <ul className="list">{gs.map((g) => <li key={g.cause}><h3>{g.cause === on ? "Teach this skill directly" : `Go back to ${lower(g.cause)}`}</h3><p><b>{joinWords(g.children.map((k) => k.name))}</b></p><p><Maths>{skill(g.cause).teach}</Maths></p></li>)}</ul> : <p>{checked ? "Every child checked so far is secure here." : "Mark work linked to this skill, or record what you see on a child's page."}</p>}<p className="soft sm">Suggestions only. The teacher decides what is taught.</p></Panel></div></Page>;
}
