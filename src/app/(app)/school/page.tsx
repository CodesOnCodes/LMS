import { removeCrest, saveSchool } from "@/app/care-actions";
import { Crest } from "@/components/brand";
import { Cloth } from "@/components/cloth";
import { Form } from "@/components/form";
import { Field, Page, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { schoolOf } from "@/lib/school";
import { dyeOf, THEMES } from "@/lib/themes";
export default async function School() {
  const me = await requireUser("admin"), s = await schoolOf(me.schoolId);
  return <Page title="Your school's look" intro="The name, crest and colours everyone at your school sees, and that go on certificates and reports."><Panel><Form action={saveSchool}>
    <div className="pair wide"><Field label="School name"><input name="name" defaultValue={s.name} maxLength={80} required /></Field><Field label="Motto (optional)"><input name="motto" defaultValue={s.motto} maxLength={120} /></Field></div>
    <fieldset className="dyes"><legend><b>Colours</b></legend>{Object.entries(THEMES).map(([k, v]) => <label key={k}><input type="radio" name="dye" value={k} defaultChecked={s.dye === k} /><span className="art"><Cloth seed={me.schoolId} dye={dyeOf(k)} /></span><span>{v.name}</span></label>)}</fieldset>
    <Field label="Crest (optional). A square PNG, JPEG or WebP picture, up to 1 MB"><input type="file" name="crest" accept="image/png,image/jpeg,image/webp" /></Field><button className="b">Save the look</button></Form>
    {s.crest && <div className="row"><Crest src={s.crest} /><Form action={removeCrest}><button className="link">Remove the crest</button></Form></div>}</Panel></Page>;
}
