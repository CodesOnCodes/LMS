import { msLeft, next, phaseNow, playable, podium } from "@/lib/live-rules";
import { dyeOf, isDye, themeCss, THEMES } from "@/lib/themes";
import { nextBox, readCards } from "@/lib/cards";
import { begun, splitTimes } from "@/lib/times";
import { reasons } from "@/lib/watch";
import { readCsv, writeCsv } from "@/lib/csv";
import { pesewas } from "@/lib/money";
import { readPeople } from "@/lib/people-import";
import { readRubric } from "@/lib/rubric";
import { describe, expect, it } from "vitest";
import { answer, newCheck, NOT_SURE, question } from "@/lib/check";
import { draftReport, firstStep, groups, trace } from "@/lib/gaps";
import { isRealDay } from "@/lib/dates";
import { checkPassword, hashPassword } from "@/lib/password";
import { markQuiz, total } from "@/lib/quiz";
import { overall, type Item } from "@/lib/grades";
import { SKILLS, skill } from "@/lib/skills";

describe("gaps", () => {
  it("only builds skills on ones listed earlier, so tracing always ends", () => {
    SKILLS.forEach((s, i) => s.needs.forEach((n) => expect(SKILLS.indexOf(skill(n))).toBeLessThan(i)));
  });
  it("traces a gap to the deepest weak skill", () => {
    expect(trace({ "adding-fractions": 0, "equivalent-fractions": 1, "parts-of-a-whole": 0 }, "adding-fractions")).toBe("parts-of-a-whole");
    expect(trace({ "adding-fractions": 0, "equivalent-fractions": 2 }, "adding-fractions")).toBe("adding-fractions");
  });
  it("starts with the cause that blocks the most", () => {
    expect(firstStep({ angles: 0, "equivalent-fractions": 1, "adding-fractions": 0, "decimals-percentages": 1 })).toBe("equivalent-fractions");
    expect(firstStep({ angles: 1, "reading-graphs": 0 })).toBe("reading-graphs");
    expect(firstStep({ angles: 2 })).toBeNull();
  });
  it("groups children by cause", () => {
    const kid = (id: number, e: 0 | 2) => ({ id, levels: { "adding-fractions": 0 as const, "equivalent-fractions": e } });
    expect(groups([kid(1, 2), kid(2, 0), kid(3, 0)], "adding-fractions").map((g) => [g.cause, g.children.map((c) => c.id)])).toEqual([["equivalent-fractions", [2, 3]], ["adding-fractions", [1]]]);
  });
  it("drafts nothing without evidence", () => expect(draftReport("Ama", {})).toBe(""));
});

describe("gap check", () => {
  const play = (...a: number[]) => a.reduce(answer, newCheck());
  const levels = (s: ReturnType<typeof play>) => s.results.map((r) => [r.skill, r.level]);
  it("steps down until it finds solid ground", () => {
    const s = play(0, 0, 0, 1, 1, 1);
    expect(s.done).toBe(true);
    expect(levels(s)).toEqual([["adding-fractions", 0], ["equivalent-fractions", 0], ["parts-of-a-whole", 2]]);
    expect(s.results[0]!.note).toContain("added the tops and the bottoms");
  });
  it("steps up after right answers", () => expect(levels(play(1, 2, 1, 2))).toEqual([["adding-fractions", 2], ["decimals-percentages", 2]]));
  it("ends at the bottom when nothing is known", () => expect(play(...Array(6).fill(NOT_SURE))).toMatchObject({ done: true, asked: 6 }));
  it("never sends the right answer to the page", () => expect(Object.keys(question(newCheck()))).toEqual(["ask", "bars", "options"]));
  it("rejects a made-up option", () => expect(() => answer(newCheck(), 5)).toThrow());
});

it("checks passwords", async () => {
  const h = await hashPassword("correct horse");
  expect(await checkPassword("correct horse", h)).toBe(true);
  expect(await checkPassword("wrong horse", h)).toBe(false);
});
it("rejects impossible dates", () => expect([isRealDay("2026-02-30"), isRealDay("2026-02-28"), isRealDay("x")]).toEqual([false, true, false]));

describe("quiz marking", () => {
  const q = (id: string, kind: "choice" | "multi" | "short" | "written", right: string[], points = 2) => ({ id, kind, right, points });
  it("needs every right answer and no wrong ones", () => {
    const m = [q("m", "multi", ["0", "2"])];
    expect([["0", "2"], ["2", "0"], ["0"], ["0", "1", "2"], []].map((a) => markQuiz(m, { m: a }).m)).toEqual([2, 2, 0, 0, 0]);
  });
  it("forgives capitals and spaces in short answers", () => expect(markQuiz([q("s", "short", ["Three quarters"])], { s: ["  three   QUARTERS "] }).s).toBe(2));
  it("waits for the teacher only when something was written", () => {
    expect(total(markQuiz([q("w", "written", [])], { w: ["because"] }))).toBeNull();
    expect(total(markQuiz([q("w", "written", [])], {}))).toBe(0);
  });
});
describe("overall grade", () => {
  const i = (id: string, max: number, categoryId: string | null = null): Item => ({ id, max, categoryId, type: "assignment", title: "", dueOn: "" });
  const cats = [{ id: "h", name: "", weight: 40 }, { id: "t", name: "", weight: 60 }];
  it("leaves out unmarked work", () => expect(overall([i("a", 10), i("b", 10)], new Map([["a", 8]]), [])).toBe(80));
  it("weighs parts, and only those with marks", () => {
    expect(overall([i("a", 10, "h"), i("b", 10, "t")], new Map([["a", 10], ["b", 5]]), cats)).toBeCloseTo(70);
    expect(overall([i("a", 10, "h"), i("b", 10, "t")], new Map([["a", 10]]), cats)).toBe(100);
  });
  it("is empty before anything is marked", () => expect(overall([i("a", 10)], new Map(), cats)).toBeNull());
});
describe("spreadsheets", () => {
  it("reads quotes, commas and line breaks inside cells", () => expect(readCsv('\ufeffname,note\r\n"Owusu, Ama","said ""hi""\nagain"\r\n\r\n')).toEqual([["name", "note"], ["Owusu, Ama", 'said "hi"\nagain']]));
  it("reads what a spreadsheet pastes", () => expect(readCsv("a\tb\n1\t2, 3")).toEqual([["a", "b"], ["1", "2, 3"]]));
  it("never writes a formula", () => expect(writeCsv([["=1+1", 5]])).toContain(`"'=1+1",5`));
  it("lists every problem with its line", () => {
    const { errors } = readPeople("Name,Email,Role,Child email\nA,a@x.com,student,\nB,bad,teacher,\nC,a@x.com,parent,\nD,d@x.com,boss,");
    expect(errors.map((e) => e.slice(0, 7))).toEqual(["Line 3:", "Line 4:", "Line 5:"]);
    expect(readPeople("a,b\n1,2").errors[0]).toContain("Missing");
  });
});
it("reads money without rounding", () => expect(["1,250.5", "0.29", "4500", "1.234", "-5", "x", ""].map(pesewas)).toEqual([125050, 29, 450000, null, null, null, null]));
it("reads rubrics, or refuses unclear ones", () => {
  expect(readRubric("Method = 4\n\n a = b = 6 ")).toEqual([{ name: "Method", points: 4 }, { name: "a = b", points: 6 }]);
  expect(["Method", "Method = 0", "= 4"].map(readRubric)).toEqual([null, null, null]);
});
it("splits an evening into whole meetings", () => {
  expect(splitTimes("17:00", "17:35", 10).map((x) => x.starts)).toEqual(["17:00", "17:10", "17:20"]);
  expect(splitTimes("18:00", "17:00", 10)).toEqual([]);
  expect(splitTimes("23:50", "23:59", 5)).toEqual([{ starts: "23:50", ends: "23:55" }]);
  const now = new Date("2026-05-01T17:10:30Z");
  expect([begun("2026-05-01", "17:10", now), begun("2026-05-01", "17:11", now), begun("2026-04-30", "23:00", now)]).toEqual([true, false, true]);
});
it("gives reasons only past clear limits", () => {
  expect(reasons({ lessons: 20, away: 2, missing: 1, low: [] })).toEqual([]);
  expect(reasons({ lessons: 40, away: 3, missing: 0, low: [] })).toEqual([]);
  expect(reasons({ lessons: 20, away: 3, missing: 2, low: [{ subject: "Maths", grade: 41.6 }] })).toHaveLength(3);
});
describe("flashcards", () => {
  it("waits longer each time a card is known, and starts again when it isn't", () => {
    const seen = [1, 2, 3, 4, 5].map((b) => nextBox(b, true, "2026-01-01"));
    expect(seen.map((x) => [x.box, x.dueOn.slice(8)])).toEqual([[2, "02"], [3, "04"], [4, "08"], [5, "15"], [5, "15"]]);
    expect(nextBox(5, false, "2026-01-01")).toEqual({ box: 1, dueOn: "2026-01-01" });
  });
  it("reads one card a line, and refuses unclear ones", () => {
    expect(readCards("7 × 8 = 56\n\n x = y = z ")).toEqual([{ front: "7 × 8", back: "56" }, { front: "x", back: "y = z" }]);
    expect(["", "no answer", "a =", " = b"].map(readCards)).toEqual([null, null, null, null]);
  });
});
describe("live quiz rules", () => {
  const g = { phase: "ask" as const, place: 0, askedAt: new Date(1000), seconds: 30, questions: [{ prompt: "a", options: ["x", "y"], right: 0 }, { prompt: "b", options: ["x", "y"], right: 1 }] };
  it("closes a question when its time is up, and never skips one", () => {
    expect([phaseNow(g, 30_999), phaseNow(g, 31_000)]).toEqual(["ask", "show"]);
    expect(msLeft(g, 11_000)).toBe(20_000);
    expect(next(g, 2000)).toEqual({ phase: "show", place: 0 });
    expect(next(g, 40_000)).toEqual({ phase: "ask", place: 1 });
    expect(next({ ...g, place: 1, phase: "show" })).toEqual({ phase: "over", place: 1 });
    expect(next({ ...g, place: -1, phase: "lobby" })).toEqual({ phase: "ask", place: 0 });
  });
  it("keeps only single-tap questions, and shares a place between equal scores", () => {
    expect(playable([{ kind: "choice", prompt: "p", options: ["1", "2"], right: ["1"] }, { kind: "choice", prompt: "p", options: ["1", "2"], right: ["0", "1"] }, { kind: "short", prompt: "p", options: [], right: ["1"] }])).toEqual([{ prompt: "p", options: ["1", "2"], right: 1 }]);
    expect(podium([["a", 1], ["b", 3], ["c", 3], ["d", 0], ["e", 2]].map(([name, score]) => ({ name: String(name), score: Number(score) })))).toEqual([{ rank: 1, score: 3, names: ["b", "c"] }, { rank: 2, score: 2, names: ["e"] }, { rank: 3, score: 1, names: ["a"] }]);
  });
});
describe("school colours", () => {
  const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); };
  it("stay easy to read in every set", () => {
    for (const [k, d] of Object.entries(THEMES)) for (const [a, b] of [["#ffffff", d.ground], [d.ground, d.bright], [d.ground, d.pale], [d.link[0], "#ffffff"], [d.link[1], "#210c19"]] as const) expect(contrast(a, b), `${k} ${a} on ${b}`).toBeGreaterThan(4.5);
  });
  it("never put anything unknown in the stylesheet", () => {
    expect([isDye("</style>"), isDye("toString")]).toEqual([false, false]);
    expect(themeCss("</style><script>")).toBe(themeCss("plum")); expect(dyeOf("x")).toEqual(dyeOf("plum"));
  });
});
