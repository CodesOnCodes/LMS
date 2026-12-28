import { and, count, eq, isNull, ne, or } from "drizzle-orm";
import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "@/app/actions";
import { Crest, SchoolTheme } from "@/components/brand";
import { Cheer } from "@/components/cheer";
import { Glyph, NavLink } from "@/components/nav";
import { OfflineGuard, SignOut } from "@/components/offline";
import { db } from "@/db";
import { conversations, messages, notices } from "@/db/schema";
import { isStaff } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { schoolOf } from "@/lib/school";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireUser();
  const [[m], [n], school] = await Promise.all([
    db.select({ n: count() }).from(messages).innerJoin(conversations, eq(conversations.id, messages.conversationId)).where(and(or(eq(conversations.aId, me.id), eq(conversations.bId, me.id)), ne(messages.senderId, me.id), isNull(messages.readAt))),
    db.select({ n: count() }).from(notices).where(and(eq(notices.userId, me.id), isNull(notices.readAt))),
    schoolOf(me.schoolId),
  ]);
  return <div className="shell"><SchoolTheme dye={school.dye} /><OfflineGuard owner={me.id} /><Cheer /><div className="side"><i className="edge" /><Link className="brand" href="/home"><Crest src={school.crest} /><span>{school.name}</span></Link>
    <nav className="nav main" aria-label="Main"><NavLink href="/home" icon="home">Home</NavLink><NavLink href="/calendar" icon="calendar">Calendar</NavLink><NavLink href="/timetable" icon="timetable" wide>Timetable</NavLink><NavLink href="/messages" icon="messages" n={m!.n}>Messages</NavLink>
      {me.role === "admin" && <NavLink href="/overview" icon="overview" wide>Overview</NavLink>}{me.role === "admin" && <NavLink href="/people" icon="people">People</NavLink>}{(me.role === "admin" || me.role === "parent") && <NavLink href="/fees" icon="fees">Fees</NavLink>}{me.role === "student" && <><NavLink href="/check" icon="check">Gap check</NavLink><NavLink href={`/students/${me.id}`} icon="progress">Progress</NavLink></>}
      <span className="grp">School life</span>{me.role !== "student" && <><NavLink href="/meetings" icon="meetings" wide>Meetings</NavLink><NavLink href="/slips" icon="slips" wide>Slips</NavLink><NavLink href="/pickup" icon="pickup" wide>Pick-up</NavLink></>}<NavLink href="/clubs" icon="clubs" wide>Clubs</NavLink><NavLink href="/library" icon="library" wide>Library</NavLink>{isStaff(me) && <span className="grp">Looking after children</span>}{isStaff(me) && <NavLink href="/checkins" icon="mood" wide>Check-ins</NavLink>}{isStaff(me) && <NavLink href="/watch" icon="watch" wide>Needs a hand</NavLink>}</nav>
    <div className="nav foot">{me.role !== "parent" && <NavLink href="/search" icon="search">Search</NavLink>}<NavLink href="/notices" icon="bell" n={n!.n}>Updates</NavLink><NavLink href="/account" icon="account">Account</NavLink><SignOut action={logout}><Glyph name="out" /><span>Sign out</span></SignOut></div>
  </div><div>{children}</div></div>;
}
