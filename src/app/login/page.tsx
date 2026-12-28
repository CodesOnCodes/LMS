import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { Cloth, SCHOOL } from "@/components/cloth";
import { Form } from "@/components/form";
import { Field } from "@/components/ui";
import { currentUser } from "@/lib/auth";
export default async function Login() {
  if (await currentUser()) redirect("/home");
  const practice = !!process.env.DEMO_PASSWORD;
  return <div className="gate"><div className="art"><Cloth seed="nsaa" dye={SCHOOL} fine /></div><main><div className="stack"><h1>Nsaa</h1><p className="soft" style={{ fontSize: 19 }}>Your school, woven together.</p></div><Form action={login}>
    <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field><Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
    <button className="b">Sign in</button><p className="soft sm">Forgotten your password? Ask your school&apos;s administrator to reset it.</p></Form>{practice && <div className="stack good"><p>This is a practice school. Please don&apos;t enter real children&apos;s details.</p><p className="sm">Sign in as admin, teacher, parent, ama or leila, followed by @demo.example.</p></div>}</main></div>;
}
