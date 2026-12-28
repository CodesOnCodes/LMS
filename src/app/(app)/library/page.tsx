import { and, count, eq, ilike, inArray, isNull, or } from "drizzle-orm";
import { addBook, deleteBook, lendBook, returnBook } from "@/app/life-actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { db } from "@/db";
import { books, loans, members, users } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { addDays, showDay, today } from "@/lib/dates";
import { childrenOf } from "@/lib/slips";
export default async function Library({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const me = await requireUser(), raw = (await searchParams).q, q = (typeof raw === "string" ? raw : "").trim().slice(0, 100), like = `%${q.replace(/[\\%_]/g, "\\$&")}%`, admin = me.role === "admin", staff = isStaff(me), now = today();
  const list = await db.select().from(books).where(and(eq(books.schoolId, me.schoolId), q ? or(ilike(books.title, like), ilike(books.author, like)) : undefined)).orderBy(books.title).limit(100);
  const out = list.length ? await db.select({ id: loans.bookId, n: count() }).from(loans).where(and(isNull(loans.returnedOn), inArray(loans.bookId, list.map((b) => b.id)))).groupBy(loans.bookId) : [];
  // Whose loans this person sees: their own, their children's, their students', or everyone's.
  const mine = db.select({ id: members.classId }).from(members).where(eq(members.userId, me.id));
  const kids = me.role === "student" ? [{ id: me.id, name: me.name }] : me.role === "parent" ? await childrenOf(me) : await db.select({ id: users.id, name: users.name }).from(users).where(and(eq(users.schoolId, me.schoolId), eq(users.role, "student"), eq(users.active, true), admin ? undefined : inArray(users.id, db.select({ id: members.userId }).from(members).where(inArray(members.classId, mine))))).orderBy(users.name);
  const lent = kids.length ? await db.select({ l: loans, title: books.title, name: users.name }).from(loans).innerJoin(books, eq(books.id, loans.bookId)).innerJoin(users, eq(users.id, loans.studentId)).where(and(isNull(loans.returnedOn), inArray(loans.studentId, kids.map((k) => k.id)))).orderBy(loans.dueOn) : [];
  return <Page title="Library" intro="Find a book, and see what is due back."><div className="two"><div className="col"><Panel title="Books"><form className="row" role="search"><input type="search" name="q" defaultValue={q} key={q} aria-label="Title or author" placeholder="Title or author" style={{ flex: "1 1 180px", width: "auto" }} /><button className="b">Find</button></form>
    {list.length ? <ul className="list">{list.map((b) => { const free = b.copies - (out.find((o) => o.id === b.id)?.n ?? 0); return <li key={b.id}><div className="row between"><h3>{b.title}</h3><span className={`tag${free ? "" : " hot"}`}>{free ? `${free} of ${b.copies} in` : "All out"}</span></div><span className="soft sm">{[b.author, b.shelf && `shelf ${b.shelf}`].filter(Boolean).join(", ")}</span>
      {staff && free > 0 && kids.length > 0 && <details><summary>Lend this book</summary><Form action={lendBook} hidden={{ bookId: b.id }}><Field label="Student"><select name="studentId">{kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></Field><Field label="Due back"><input type="date" name="dueOn" min={now} defaultValue={addDays(now, 14)} required /></Field><button className="b">Lend</button></Form></details>}
      {admin && free === b.copies && <Form action={deleteBook} hidden={{ bookId: b.id }}><button className="link" aria-label={`Remove ${b.title}`}>Remove from library</button></Form>}</li>; })}</ul> : <p className="soft">{q ? `Nothing found for "${q}".` : "No books yet."}</p>}{list.length === 100 && <p className="soft sm">Showing the first 100. Search to find others.</p>}</Panel></div>
    <div className="col"><Panel title={me.role === "student" ? "Your books" : "Out now"}>{lent.length ? <ul className="list">{lent.map(({ l, title, name }) => <li key={l.id}><b>{title}</b><span className={l.dueOn < now ? "bad sm" : "soft sm"}>{me.role === "student" ? "" : `${name}, `}{l.dueOn < now ? "was due" : "due"} {showDay(l.dueOn)}</span>{staff && <Form action={returnBook} hidden={{ loanId: l.id }}><button className="b o s" aria-label={`${title} returned by ${name}`}>Returned</button></Form>}</li>)}</ul> : <p className="soft">Nothing is out.</p>}</Panel>
      {admin && <Panel title="Add a book"><Form action={addBook} clear><Field label="Title"><input name="title" required /></Field><Field label="Author (optional)"><input name="author" /></Field><Field label="Shelf (optional)"><input name="shelf" /></Field><Field label="Copies"><input type="number" name="copies" min={1} max={1000} defaultValue={1} required /></Field><button className="b">Add book</button></Form></Panel>}</div></div></Page>;
}
