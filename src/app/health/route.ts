import { sql } from "drizzle-orm";
import { db } from "@/db";
export const dynamic = "force-dynamic";
/** The host calls this to see that the app and its database are working. */
export async function GET() {
  try { await db.execute(sql`select 1`); return new Response("ok"); }
  catch { return new Response("The database is not answering.", { status: 503 }); }
}
