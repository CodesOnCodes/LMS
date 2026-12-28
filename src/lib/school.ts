import { eq } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { crests, schools } from "@/db/schema";
/** A school's name and look. `crest` is the address of its picture, or null. */
export const schoolOf = cache(async (id: string) => {
  const [x] = await db.select({ s: schools, at: crests.updatedAt }).from(schools).leftJoin(crests, eq(crests.schoolId, schools.id)).where(eq(schools.id, id));
  return { ...x!.s, crest: x!.at ? `/crest?v=${x!.at.getTime()}` : null };
});
