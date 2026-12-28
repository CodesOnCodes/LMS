import type { ReactNode } from "react";
import { Cover } from "@/components/cloth";
import { Tabs } from "@/components/nav";
import { isStaff } from "@/lib/access";
import { classOr404, requireUser } from "@/lib/auth";
import { hasMap } from "@/lib/skills";
export default async function CourseLayout({ params, children }: { params: Promise<{ id: string }>; children: ReactNode }) {
  const me = await requireUser(), c = await classOr404(me, (await params).id), staff = isStaff(me);
  const tabs: [string, string][] = [["", "Overview"], ["/lessons", "Lessons"], ["/work", "Work"], ["/cards", "Flashcards"], ["/grades", "Grades"], ["/discussions", "Discussions"], ["/files", "Files"],
    ...(staff ? [...(hasMap(c) ? [["/map", "Gap map"] as [string, string]] : []), ["/attendance", "Attendance"] as [string, string], ["/people", "People"] as [string, string]] : [])];
  return <><div className="hero small"><Cover id={c.id} subject={c.subject} /><div className="w"><h1>{c.subject}</h1><p>{/grade/i.test(c.name) ? c.name : `${c.name}, Grade ${c.grade}`}</p></div></div><Tabs base={`/classes/${c.id}`} tabs={tabs} />{children}</>;
}
