import { eq } from "drizzle-orm";
import { db } from "@/db";
import { crests } from "@/db/schema";
import { requireUser } from "@/lib/auth";
export async function GET() {
  const me = await requireUser(), [c] = await db.select().from(crests).where(eq(crests.schoolId, me.schoolId));
  return c ? new Response(new Uint8Array(c.data), { headers: { "Content-Type": c.type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=86400" } }) : new Response("Not found", { status: 404 });
}
