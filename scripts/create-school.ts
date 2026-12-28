import { db, pool } from "../src/db";
import { schools, users } from "../src/db/schema";
import { hashPassword, temporaryPassword } from "../src/lib/password";

const [school, name, email] = process.argv.slice(2);
if (!school || !name || !email?.includes("@")) {
  console.error('Usage: npm run school:create -- "School name" "Admin name" admin@school.example');
  process.exit(1);
}
const password = temporaryPassword(), passwordHash = await hashPassword(password);
await db.transaction(async (tx) => {
  const [s] = await tx.insert(schools).values({ name: school }).returning();
  await tx.insert(users).values({ schoolId: s!.id, role: "admin", name, email: email.toLowerCase(), passwordHash });
});
await pool.end();
console.log(`Created ${school}.\nSign in as ${email.toLowerCase()} with the temporary password ${password}`);
