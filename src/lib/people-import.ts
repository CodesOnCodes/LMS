import { z } from "zod";
import { readCsv } from "./csv";

export type Row = { line: number; name: string; email: string; role: "teacher" | "student" | "parent"; classes: string[]; child: string[] };
const list = (s: string | undefined) => (s ?? "").split(/[;|]/).map((x) => x.trim()).filter(Boolean);
/** Checks a pasted or uploaded list. Any problem stops the whole import, so nothing is half done. */
export function readPeople(text: string): { rows: Row[]; errors: string[] } {
  const [head = [], ...body] = readCsv(text), errors: string[] = [], rows: Row[] = [], seen = new Set<string>();
  const col = (n: string) => head.findIndex((h) => h.toLowerCase() === n);
  const at = { name: col("name"), email: col("email"), role: col("role"), classes: col("class"), child: col("child email") };
  const missing = (["name", "email", "role"] as const).filter((k) => at[k] < 0);
  if (missing.length) return { rows, errors: [`The first line must name the columns. Missing: ${missing.join(", ")}.`] };
  if (!body.length) return { rows, errors: ["There are no people under the heading line."] };
  if (body.length > 200) return { rows, errors: ["Import up to 200 people at a time."] };
  body.forEach((r, i) => {
    const line = i + 2, name = r[at.name] ?? "", email = (r[at.email] ?? "").toLowerCase(), role = (r[at.role] ?? "").toLowerCase();
    if (!name || name.length > 100) errors.push(`Line ${line}: the name is missing or too long.`);
    if (!z.email().safeParse(email).success) errors.push(`Line ${line}: "${email}" is not a valid email address.`);
    else if (seen.has(email)) errors.push(`Line ${line}: ${email} appears twice.`);
    seen.add(email);
    if (role !== "teacher" && role !== "student" && role !== "parent") { errors.push(`Line ${line}: the role must be teacher, student or parent.`); return; }
    const child = list(r[at.child]).map((x) => x.toLowerCase());
    if (child.length && role !== "parent") errors.push(`Line ${line}: only parents can have a child email.`);
    rows.push({ line, name, email, role, classes: role === "parent" ? [] : list(r[at.classes]), child });
  });
  return { rows, errors };
}
