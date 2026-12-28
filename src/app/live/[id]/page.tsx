import { notFound } from "next/navigation";
import { SchoolTheme } from "@/components/brand";
import { Cloth } from "@/components/cloth";
import { LiveGame } from "@/components/live";
import { isStaff } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { findGame, viewOf } from "@/lib/live";
import { schoolOf } from "@/lib/school";
import { dyeOf } from "@/lib/themes";
export default async function Live({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("admin", "teacher", "student"), g = await findGame(me, (await params).id);
  if (!g) notFound();
  const school = await schoolOf(me.schoolId);
  return <main className="live"><SchoolTheme dye={school.dye} /><div className="art"><Cloth seed={g.id} dye={dyeOf(school.dye)} fine /></div><LiveGame id={g.id} staff={isStaff(me)} first={await viewOf(me, g)} back={`/classes/${g.classId}`} /></main>;
}
