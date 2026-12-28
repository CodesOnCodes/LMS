import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";

export type Item = { id: string; type: "assignment" | "quiz"; title: string; max: number; categoryId: string | null; dueOn: string };
export type Category = { id: string; name: string; weight: number };

/** Percentage so far, or null with nothing marked. Work not yet marked is left out, not counted as zero.
 *  Once anything in a weighted part is marked, only weighted parts count. */
export function overall(items: Item[], scores: Map<string, number>, categories: Category[]): number | null {
  const marked = items.filter((i) => scores.has(i.id) && i.max > 0);
  const share = (list: Item[]) => list.reduce((a, i) => a + scores.get(i.id)!, 0) / list.reduce((a, i) => a + i.max, 0);
  const parts = categories.map((c) => ({ w: c.weight, list: marked.filter((i) => i.categoryId === c.id) })).filter((p) => p.list.length);
  if (parts.length) return (100 * parts.reduce((a, p) => a + p.w * share(p.list), 0)) / parts.reduce((a, p) => a + p.w, 0);
  return marked.length ? 100 * share(marked) : null;
}

/** Everything the gradebook shows, for some or all of a class's students. The best quiz attempt counts. */
export async function gradebook(classId: string, students: string[], term?: { startsOn: string; endsOn: string }) {
  const categories = await db.select().from(t.categories).where(eq(t.categories.classId, classId)).orderBy(t.categories.name);
  const as = await db.select().from(t.assignments).where(eq(t.assignments.classId, classId));
  const qs = await db.select().from(t.quizzes).where(and(eq(t.quizzes.classId, classId), eq(t.quizzes.published, true)));
  const pts = qs.length ? await db.select().from(t.questions).where(inArray(t.questions.quizId, qs.map((q) => q.id))) : [];
  const items: Item[] = [
    ...as.map((a) => ({ id: a.id, type: "assignment" as const, title: a.title, max: a.maxScore, categoryId: a.categoryId, dueOn: a.dueOn })),
    ...qs.map((q) => ({ id: q.id, type: "quiz" as const, title: q.title, max: pts.filter((p) => p.quizId === q.id).reduce((a, p) => a + p.points, 0), categoryId: q.categoryId, dueOn: q.dueOn })),
  ].filter((i) => !term || (i.dueOn >= term.startsOn && i.dueOn <= term.endsOn)).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const scores = new Map(students.map((s) => [s, new Map<string, number>()]));
  if (students.length) {
    if (as.length) for (const s of await db.select().from(t.submissions).where(and(inArray(t.submissions.assignmentId, as.map((a) => a.id)), inArray(t.submissions.studentId, students), isNotNull(t.submissions.score))))
      scores.get(s.studentId)!.set(s.assignmentId, s.score!);
    if (qs.length) for (const x of await db.select().from(t.attempts).where(and(inArray(t.attempts.quizId, qs.map((q) => q.id)), inArray(t.attempts.studentId, students), isNotNull(t.attempts.score)))) {
      const m = scores.get(x.studentId)!;
      m.set(x.quizId, Math.max(m.get(x.quizId) ?? 0, x.score!));
    }
  }
  return { items, categories, scores, overall: (s: string) => overall(items, scores.get(s) ?? new Map(), categories) };
}
export const percent = (n: number | null) => (n === null ? "–" : `${Math.round(n)}%`);
