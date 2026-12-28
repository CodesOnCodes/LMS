import { checkIn } from "@/app/care-actions";
import { MOODS, moodName } from "@/lib/mood";
import { Form } from "./form";
import { Field, Panel } from "./ui";
export const Face = ({ n }: { n: number }) => <svg className="face" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M8.700 9.500v.1M15.300 9.500v.1" /><path d={MOODS.find((m) => m.n === n)!.mouth} /></svg>;
/** A student's daily check-in. It says plainly who will read it. */
export function CheckIn({ today }: { today: { mood: number; talk: boolean; seenAt: Date | null } | undefined }) {
  const form = <Form action={checkIn}><fieldset className="moods"><legend className="sr">How do you feel today?</legend>{MOODS.map((m) => <label key={m.n}><input type="radio" name="mood" value={m.n} defaultChecked={today?.mood === m.n} required /><Face n={m.n} /><span>{m.name}</span></label>)}</fieldset><div className="stack later">
    <Field label="Anything you want to say? (optional)"><input name="note" maxLength={300} autoComplete="off" /></Field><label className="row"><input type="checkbox" name="talk" value="yes" />I&apos;d like to talk to an adult</label>
    <p className="soft sm">Your teachers and the school office can read this. Classmates and parents can&apos;t see it here. If you are in danger, go to an adult you trust right now.</p><button className="b">Send</button></div></Form>;
  return <Panel title="How are you today?">{today ? <><div className="row"><Face n={today.mood} /><b>{moodName(today.mood)}</b></div>{today.talk && <p>{today.seenAt ? "An adult at school has seen your message." : "Your teachers and the office know you'd like to talk."}</p>}<details><summary>Change it</summary>{form}</details></> : form}</Panel>;
}
