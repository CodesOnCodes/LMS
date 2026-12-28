import { db, pool } from "../src/db";
import * as t from "../src/db/schema";
import { today } from "../src/lib/dates";
import { hashPassword } from "../src/lib/password";
import { SKILLS } from "../src/lib/skills";

// Made-up people for trying the app. The password is public, so never run this on a live system.
if (process.env.NODE_ENV === "production") throw new Error("Demo data must not be added in production.");
if ((await db.select().from(t.schools).limit(1)).length) throw new Error("The database already has a school. Demo data needs an empty one.");
const password = "demo-password", passwordHash = await hashPassword(password);
const ROWS = "Ama Owusu 222220012222|Daniel Mensah 222222222222|Priya Nair 222222212222|Kofi Asante 210121112121|Chidera Obi 222220002222|Lucas Meyer 222122222221|Zainab Bello 222221012222|Nana Yaw Boateng 122222221212|Mei Lin 222222222222|Yasmine Diallo 221210012221|Ethan Clarke 222222112122|Efua Quaye 222220112122|Omar Farouk 202112212022|Abena Sarpong 222222222212|Tobias Adjei 222221112222|Grace Tetteh 212222022222|Leila Haddad -".split("|").map((r) => { const i = r.lastIndexOf(" "); return { name: r.slice(0, i), levels: r.slice(i + 1) }; });
const plus = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

await db.transaction(async (tx) => {
  const [school] = await tx.insert(t.schools).values({ name: "Sample International School" }).returning();
  const person = async (role: "admin" | "teacher" | "student" | "parent", name: string, user: string) =>
    (await tx.insert(t.users).values({ schoolId: school!.id, role, name, email: `${user}@demo.example`, passwordHash, mustChangePassword: false }).returning())[0]!.id;
  await person("admin", "Akosua Admin", "admin");
  const teacher = await person("teacher", "Esi Teacher", "teacher"), parent = await person("parent", "Yaw Owusu", "parent");
  const [c] = await tx.insert(t.classes).values({ schoolId: school!.id, name: "Grade 5 Blue", subject: "Maths", grade: 5 }).returning();
  await tx.insert(t.members).values({ classId: c!.id, userId: teacher });
  const ids: string[] = [];
  for (const r of ROWS) {
    const id = await person("student", r.name, r.name.split(" ")[0]!.toLowerCase());
    ids.push(id);
    await tx.insert(t.members).values({ classId: c!.id, userId: id });
    if (r.levels !== "-") await tx.insert(t.evidence).values(SKILLS.map((s, i) => ({ studentId: id, skill: s.id, level: Number(r.levels[i]), source: "Teacher", note: "Sample start-of-term check.", createdBy: teacher })));
  }
  await tx.insert(t.guardians).values({ parentId: parent, studentId: ids[0]! });
  await tx.insert(t.lessons).values({ classId: c!.id, title: "Fractions that match", body: "Fold a strip of paper in half, then in half again.\nWhich folds show the same amount?", createdBy: teacher });
  const [a] = await tx.insert(t.assignments).values({ classId: c!.id, title: "Matching fractions", instructions: "Write three fractions equal to 1/2. Explain how you know.", skill: "equivalent-fractions", dueOn: plus(5), maxScore: 10, createdBy: teacher }).returning();
  await tx.insert(t.submissions).values({ assignmentId: a!.id, studentId: ids[1]!, body: "2/4, 3/6 and 5/10. The bottom is always double the top." });
  await tx.insert(t.attendance).values(ids.map((studentId, i) => ({ classId: c!.id, studentId, day: today(), status: i === 3 ? "late" as const : "present" as const })));
  await tx.insert(t.announcements).values({ schoolId: school!.id, title: "Welcome to the new term", body: "Maths clinics run every Wednesday after school." });
});
await pool.end();
console.log(`Demo school ready. Sign in as admin, teacher, parent, ama or leila @demo.example with the password "${password}".`);
