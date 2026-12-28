import Link from "next/link";
import { redirect } from "next/navigation";
import { changePassword, logout } from "@/app/actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { currentUser } from "@/lib/auth";
export default async function Account() {
  const me = await currentUser();
  if (!me) redirect("/login");
  return <Page title={me.mustChangePassword ? "Choose your own password" : "Your account"} intro={`${me.name}, ${me.email}`}><div className="narrow"><Panel><Form action={changePassword} clear>
    <Field label={me.mustChangePassword ? "Temporary password" : "Current password"}><input name="current" type="password" autoComplete="current-password" required /></Field>
    <Field label="New password, at least 10 characters"><input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
    <button className="b">Change password</button></Form><div className="row">{!me.mustChangePassword && <Link href="/home">Back to home</Link>}<form action={logout}><button className="b o">Sign out</button></form></div></Panel></div></Page>;
}
