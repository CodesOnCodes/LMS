import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Crest } from "@/components/brand";
import { Cloth } from "@/components/cloth";
import { PrintButton } from "@/components/print";
import { db } from "@/db";
import { certificates, users } from "@/db/schema";
import { requireUser, studentOr404 } from "@/lib/auth";
import { showDay } from "@/lib/dates";
import { schoolOf } from "@/lib/school";
export default async function Certificate({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(), id = z.uuid().safeParse((await params).id), [x] = id.success ? await db.select({ c: certificates, by: users.name }).from(certificates).leftJoin(users, eq(users.id, certificates.createdBy)).where(eq(certificates.id, id.data)) : [];
  if (!x) notFound();
  const s = await studentOr404(me, x.c.studentId), school = await schoolOf(me.schoolId);
  return <main className="w" style={{ paddingTop: 30 }}><style>{"@page{size:A4 landscape;margin:0}@media print{.shell{height:209mm;overflow:hidden}}"}</style><div className="row noprint"><Link href={`/students/${s.id}`}>{s.name}</Link><PrintButton>Print or save as PDF</PrintButton></div>
    <article className="cert"><div className="art"><Cloth seed={x.c.id} fine /></div><div className="paper"><Crest src={school.crest} /><span>{school.name}</span><h1>{x.c.title}</h1><p>presented to</p><h2>{s.name}</h2><p className="why">{x.c.reason}</p><footer><span>{x.by ?? school.name}</span><span>{showDay(x.c.createdAt)}</span></footer>{school.motto && <p className="motto">{school.motto}</p>}</div></article></main>;
}
