import { findClass, isStaff, people } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { writeCsv } from "@/lib/csv";
import { gradebook } from "@/lib/grades";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), c = isStaff(me) ? await findClass(me, (await params).id) : null;
  if (!c) return new Response("Not found", { status: 404 });
  const kids = await people(c.id, "student"), g = await gradebook(c.id, kids.map((k) => k.id));
  const rows = [["Student", ...g.items.map((i) => `${i.title} (${i.max})`), "Overall %"], ...kids.map((k) => { const o = g.overall(k.id); return [k.name, ...g.items.map((i) => g.scores.get(k.id)!.get(i.id) ?? ""), o === null ? "" : Math.round(o * 10) / 10]; })];
  return new Response(writeCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="gradebook.csv"', "Cache-Control": "private, no-store" } });
}
