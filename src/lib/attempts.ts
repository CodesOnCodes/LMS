import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { attempts, questions, quizzes } from "@/db/schema";
import { today } from "./dates";
import { isOver, markQuiz, total } from "./quiz";

export const closeAttempt = (attemptId: string) => db.transaction(async (tx) => {
  const [a] = await tx.select().from(attempts).where(and(eq(attempts.id, attemptId), isNull(attempts.submittedAt))).for("update");
  if (!a) return;
  const marks = markQuiz(await tx.select().from(questions).where(eq(questions.quizId, a.quizId)), a.answers);
  await tx.update(attempts).set({ marks, score: total(marks), submittedAt: new Date() }).where(eq(attempts.id, a.id));
});
/** Hands in attempts whose time ran out, or whose closing date has passed, with the answers saved so far. */
export async function closeExpired(quizId: string) {
  const open = await db.select({ id: attempts.id, startedAt: attempts.startedAt, minutes: quizzes.minutes, dueOn: quizzes.dueOn }).from(attempts)
    .innerJoin(quizzes, eq(quizzes.id, attempts.quizId)).where(and(eq(attempts.quizId, quizId), isNull(attempts.submittedAt)));
  for (const a of open) if (isOver(a.startedAt, a.minutes) || a.dueOn < today()) await closeAttempt(a.id);
}
