import { and, count, desc, eq, gt } from "drizzle-orm";
import Link from "next/link";
import { addDeck } from "@/app/life-actions";
import { Form } from "@/components/form";
import { Field, Meter, Panel, Section } from "@/components/ui";
import { db } from "@/db";
import { boxes, cards, decks } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { today } from "@/lib/dates";
export default async function Cards({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), c = await classOr404(me, (await params).id), staff = isStaff(me);
  const list = await db.select({ d: decks, n: count(cards.id) }).from(decks).leftJoin(cards, eq(cards.deckId, decks.id)).where(eq(decks.classId, c.id)).groupBy(decks.id).orderBy(desc(decks.createdAt));
  const rest = staff ? [] : await db.select({ deckId: cards.deckId, n: count() }).from(boxes).innerJoin(cards, eq(cards.id, boxes.cardId)).innerJoin(decks, eq(decks.id, cards.deckId)).where(and(eq(decks.classId, c.id), eq(boxes.studentId, me.id), gt(boxes.dueOn, today()))).groupBy(cards.deckId);
  return <Section title="Flashcards" intro={staff ? "Cards your students practise a little every day." : "A few minutes a day. Cards you find hard come back sooner."}>{staff && <Panel><details><summary>Make a set of cards</summary><Form action={addDeck} hidden={{ classId: c.id }}><Field label="Title"><input name="title" required /></Field><Field label="Cards, one on each line"><textarea name="cards" placeholder={"7 × 8 = 56\n9 × 6 = 54"} required /></Field><button className="b">Make the set</button></Form></details></Panel>}
    <Panel>{list.length ? <ul className="list">{list.map(({ d, n }) => { const known = rest.find((r) => r.deckId === d.id)?.n ?? 0; return <li key={d.id}><div className="row between"><Link href={`/decks/${d.id}`}><h3>{d.title}</h3></Link><span className="soft">{staff ? `${n} cards` : n - known ? `${n - known} to practise` : "Done for today"}</span></div>{!staff && <Meter value={n ? (100 * known) / n : 0} label={`${d.title}, done`} />}</li>; })}</ul> : <p className="soft">No cards yet.</p>}</Panel></Section>;
}
