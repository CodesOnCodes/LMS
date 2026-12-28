import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "@/app/actions";
import { requireUser } from "@/lib/auth";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireUser();
  return <><header className="top"><div className="w"><Link className="brand" href="/home">Nsaa</Link><nav aria-label="Main"><Link href="/home">Home</Link>
    {me.role === "admin" && <Link href="/people">People</Link>}{me.role === "student" && <><Link href="/check">Gap check</Link><Link href={`/students/${me.id}`}>My progress</Link></>}
    <Link href="/account">Account</Link></nav><form action={logout}><button>Sign out</button></form></div></header>{children}</>;
}
