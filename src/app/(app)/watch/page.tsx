import { Patch } from "@/components/cloth";
import Link from "next/link";
import { Page, Panel } from "@/components/ui";
import { myClasses } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { lower } from "@/lib/gaps";
import { watchList } from "@/lib/watch";
export default async function Watch({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const me = await requireUser("admin", "teacher"), all = await myClasses(me), names = [...new Set(all.map((c) => c.name))], asked = (await searchParams).class, pick = names.includes(asked ?? "") ? asked! : names[0];
  const list = await watchList(all.filter((c) => c.name === pick));
  return <Page title="Who needs a hand" intro="Children worth checking in with, and exactly why. Based on the last 30 days of attendance and work, and grades so far.">
    {names.length > 1 && <nav className="row" aria-label="Class">{names.map((n) => <Link key={n} className={`b s${n === pick ? "" : " o"}`} aria-current={n === pick ? "page" : undefined} href={`/watch?class=${encodeURIComponent(n)}`}>{n}</Link>)}</nav>}
    <div className="two"><Panel title={pick ?? "No classes yet"}>{list.length ? <ul className="list">{list.map((k) => <li key={k.id}><div className="row between"><Link className="who" href={`/students/${k.id}`}><Patch id={k.id} name={k.name} /><h3>{k.name}</h3></Link></div><div className="row">{k.why.map((w) => <span key={w} className="tag">{w}</span>)}</div>{k.next && <span className="soft sm">In maths, start with {lower(k.next)}.</span>}</li>)}</ul> : <p className="soft">No one stands out right now.</p>}</Panel>
      <Panel title="How a child gets here"><ul className="list"><li>Absent from more than 1 in 10 lessons, and at least 3</li><li>2 or more pieces of work not handed in</li><li>A grade below 50% in any subject{me.role === "teacher" ? " you teach" : ""}</li></ul><p className="soft">It&apos;s a reason to talk, not a judgement. Families and students don&apos;t see this page.</p></Panel></div></Page>;
}
