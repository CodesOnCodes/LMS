import { Field } from "./ui";
import { today } from "@/lib/dates";
import { writeRubric, type Criterion } from "@/lib/rubric";
import { SKILLS } from "@/lib/skills";
type Named = { id: string; name: string };
export const CategoryField = ({ cats, value }: { cats: Named[]; value?: string | null }) => cats.length ? <Field label="Part of the grade"><select name="categoryId" defaultValue={value ?? ""}><option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field> : null;
export const AssignmentFields = ({ cats, map, a }: { cats: Named[]; map: boolean; a?: { title: string; instructions: string; skill: string | null; categoryId: string | null; dueOn: string; maxScore: number; rubric: Criterion[] } }) => <>
  <Field label="Title"><input name="title" defaultValue={a?.title} required /></Field><Field label="Instructions"><textarea name="instructions" defaultValue={a?.instructions} required /></Field>
  {map && <Field label="Skill it checks (optional)"><select name="skill" defaultValue={a?.skill ?? ""}><option value="">None</option>{SKILLS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
  <CategoryField cats={cats} value={a?.categoryId} /><Field label="Due date"><input name="dueOn" type="date" min={a ? undefined : today()} defaultValue={a?.dueOn} required /></Field><Field label="Marks available"><input name="maxScore" type="number" min={1} max={1000} defaultValue={a?.maxScore ?? 10} required /></Field>
  <Field label="Rubric (optional), one line for each part"><textarea name="rubric" placeholder={"Clear method = 4\nRight answers = 6"} defaultValue={a ? writeRubric(a.rubric) : ""} /></Field><p className="soft sm">With a rubric, its marks added together replace the marks above.</p></>;
export const LessonFields = ({ modules, l }: { modules: { id: string; title: string }[]; l?: { title: string; body: string; link: string | null; moduleId: string | null } }) => <>
  <Field label="Title"><input name="title" defaultValue={l?.title} required /></Field>{modules.length > 0 && <Field label="Unit"><select name="moduleId" defaultValue={l?.moduleId ?? ""}><option value="">None</option>{modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></Field>}
  <Field label="Lesson text"><textarea name="body" defaultValue={l?.body} required /></Field><Field label="Link to a video or page (optional)"><input name="link" type="url" placeholder="https://" defaultValue={l?.link ?? ""} /></Field><Field label={l ? "Add another file, up to 10 MB" : "File, up to 10 MB (optional)"}><input type="file" name="file" /></Field></>;
