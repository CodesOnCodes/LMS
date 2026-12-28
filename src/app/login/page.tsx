import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { currentUser } from "@/lib/auth";
export default async function Login() {
  if (await currentUser()) redirect("/home");
  return <Page title="Nsaa" intro="See every child's learning gaps, and close them early."><div className="narrow"><Panel title="Sign in"><Form action={login}>
    <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field>
    <Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
    <button className="b">Sign in</button></Form><p className="soft sm">Forgotten your password? Ask your school's administrator to reset it.</p></Panel></div></Page>;
}
