import { and, count, eq, gte, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { deleteDeck } from "@/app/life-actions";
import { Flash } from "@/components/flash";
import { Form } from "@/components/form";
import { Maths, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { boxes, cards, decks } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { today } from "@/lib/dates";
export default async function Deck({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), id = z.uuid().safeParse((await params).id), [d] = id.success ? await db.select().from(decks).where(eq(decks.id, id.data)) : [];
  if (!d) notFound();
  const c = await classOr404(me, d.classId), staff = isStaff(me), all = await db.select().from(cards).where(eq(cards.deckId, d.id)).orderBy(cards.place), ids = all.map((x) => x.id), back = <Link href={`/classes/${c.id}/cards`}>{c.subject}, {c.name}</Link>;
  if (staff) {
    // Box 3 and up means a card was known on at least two different days.
    const known = await db.select({ id: boxes.cardId, n: count() }).from(boxes).where(and(inArray(boxes.cardId, ids), gte(boxes.box, 3))).groupBy(boxes.cardId);
    return <Page course={c} title={d.title} intro={`${all.length} cards`} extra={back}><Panel><ul className="list">{all.map((x) => <li key={x.id}><div className="row between"><b><Maths>{x.front}</Maths></b><span className="soft sm">{known.find((k) => k.id === x.id)?.n ?? 0} know it well</span></div><span><Maths>{x.back}</Maths></span></li>)}</ul></Panel><Panel><details><summary>Delete this set</summary><Form action={deleteDeck} hidden={{ deckId: d.id }}><p>This also deletes everyone&apos;s progress on it.</p><button className="b o">Delete for good</button></Form></details></Panel></Page>;
  }
  const mine = await db.select().from(boxes).where(and(inArray(boxes.cardId, ids), eq(boxes.studentId, me.id))), due = all.filter((x) => (mine.find((b) => b.cardId === x.id)?.dueOn ?? "") <= today());
  return <Page course={c} title={d.title} extra={back}><Panel><Flash cards={due.map(({ id, front, back }) => ({ id, front, back }))} /></Panel></Page>;
}
