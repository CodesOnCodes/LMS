import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fileData } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { findFile, shownAs } from "@/lib/files";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), id = z.uuid().safeParse((await params).id), f = id.success ? await findFile(me, id.data) : null;
  const [d] = f ? await db.select().from(fileData).where(eq(fileData.fileId, f.id)) : [];
  if (!f || !d) return new Response("Not found", { status: 404 });
  const type = shownAs(f.name);
  return new Response(new Uint8Array(d.data), { headers: {
    "Content-Type": type ?? "application/octet-stream", "Content-Disposition": `${type ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
    "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
  } });
}
