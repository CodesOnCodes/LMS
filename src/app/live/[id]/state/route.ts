import { requireUser } from "@/lib/auth";
import { findGame, viewOf } from "@/lib/live";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("admin", "teacher", "student"), g = await findGame(me, (await params).id);
  return g ? Response.json(await viewOf(me, g), { headers: { "Cache-Control": "private, no-store" } }) : new Response("Not found", { status: 404 });
}
