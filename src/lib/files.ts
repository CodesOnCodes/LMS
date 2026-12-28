import { eq } from "drizzle-orm";
import { db } from "@/db";
import { fileData, files, pieces, submissions } from "@/db/schema";
import { findClass, findStudent, isStaff, type Me } from "./access";

// Contents live in the database, so one backup covers everything. Move them to object storage when they outgrow it.
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export const tooBig = (f: File) => f.size > 10 * 2 ** 20;
export async function keepFile(tx: Tx, f: File, to: { classId: string; createdBy: string; lessonId?: string; submissionId?: string; pieceId?: string }) {
  const name = f.name.replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim().slice(-150) || "File";
  const [row] = await tx.insert(files).values({ ...to, name, size: f.size }).returning({ id: files.id });
  await tx.insert(fileData).values({ fileId: row!.id, data: Buffer.from(await f.arrayBuffer()) });
}
/** Class members may open course files. Handed-in files are for the student who sent them and the class's staff.
 *  Showcase files are for anyone who may see that student. */
export async function findFile(me: Me, id: string) {
  const [f] = await db.select().from(files).where(eq(files.id, id));
  if (f?.pieceId) {
    const [p] = await db.select().from(pieces).where(eq(pieces.id, f.pieceId));
    return p && (await findStudent(me, p.studentId)) ? f : null;
  }
  if (!f || !(await findClass(me, f.classId))) return null;
  if (!f.submissionId || isStaff(me)) return f;
  const [s] = await db.select().from(submissions).where(eq(submissions.id, f.submissionId));
  return s?.studentId === me.id ? f : null;
}
// Only these open in the browser. Everything else downloads, so an uploaded page can never run as part of the site.
const SHOW: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", pdf: "application/pdf" };
export const extension = (name: string) => name.match(/\.([a-z0-9]{1,5})$/i)?.[1]?.toLowerCase() ?? "";
export const shownAs = (name: string) => SHOW[extension(name)];
export const showSize = (n: number) => (n < 1024 ? `${n} B` : n < 2 ** 20 ? `${Math.round(n / 1024)} KB` : `${(n / 2 ** 20).toFixed(1)} MB`);
