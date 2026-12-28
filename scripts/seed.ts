import { eq, inArray } from "drizzle-orm";
import { db, pool } from "../src/db";
import * as t from "../src/db/schema";
import { today } from "../src/lib/dates";
import { hashPassword } from "../src/lib/password";
import { SKILLS } from "../src/lib/skills";

// Rebuilds the practice school of made-up people. It never touches a real school.
const online = process.env.NODE_ENV === "production", password = process.env.DEMO_PASSWORD?.trim() || (online ? "" : "demo-password");
if (!password) {
  console.log("DEMO_PASSWORD is not set, so there is no practice school.");
  process.exit(0);
}
if (online && password.length < 12) throw new Error("DEMO_PASSWORD needs at least 12 characters, because anyone on the internet can reach the sign-in page.");
const passwordHash = await hashPassword(password);
const ROWS = "Ama Owusu 222220012222|Daniel Mensah 222222222222|Priya Nair 222222212222|Kofi Asante 210121112121|Chidera Obi 222220002222|Lucas Meyer 222122222221|Zainab Bello 222221012222|Nana Yaw Boateng 122222221212|Mei Lin 222222222222|Yasmine Diallo 221210012221|Ethan Clarke 222222112122|Efua Quaye 222220112122|Omar Farouk 202112212022|Abena Sarpong 222222222212|Tobias Adjei 222221112222|Grace Tetteh 212222022222|Leila Haddad -".split("|").map((r) => { const i = r.lastIndexOf(" "); return { name: r.slice(0, i), levels: r.slice(i + 1) }; });
const plus = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

await db.transaction(async (tx) => {
  // Payments are protected from deletion, so the practice ones go first.
  await tx.delete(t.payments).where(inArray(t.payments.feeId, tx.select({ id: t.fees.id }).from(t.fees).innerJoin(t.schools, eq(t.schools.id, t.fees.schoolId)).where(eq(t.schools.demo, true))));
  await tx.delete(t.schools).where(eq(t.schools.demo, true));
  const [school] = await tx.insert(t.schools).values({ name: "Sample International School", motto: "Every thread matters", demo: true }).returning();
  const person = async (role: "admin" | "teacher" | "student" | "parent", name: string, user: string) =>
    (await tx.insert(t.users).values({ schoolId: school!.id, role, name, email: `${user}@demo.example`, passwordHash, mustChangePassword: false }).returning())[0]!.id;
  await person("admin", "Akosua Admin", "admin");
  const teacher = await person("teacher", "Esi Teacher", "teacher"), parent = await person("parent", "Yaw Owusu", "parent");
  const [c] = await tx.insert(t.classes).values({ schoolId: school!.id, name: "Grade 5 Blue", subject: "Maths", grade: 5 }).returning();
  await tx.insert(t.members).values({ classId: c!.id, userId: teacher });
  const ids: string[] = [];
  for (const r of ROWS) {
    const id = await person("student", r.name, r.name.split(" ")[0]!.toLowerCase());
    ids.push(id);
    await tx.insert(t.members).values({ classId: c!.id, userId: id });
    if (r.levels !== "-") await tx.insert(t.evidence).values(SKILLS.map((s, i) => ({ studentId: id, skill: s.id, level: Number(r.levels[i]), source: "Teacher", note: "Sample start-of-term check.", createdBy: teacher })));
  }
  await tx.insert(t.guardians).values({ parentId: parent, studentId: ids[0]! });
  const at = (n: number) => new Date(Date.now() - 864e5 + n * 1000); // keeps lists in the order written here
  await tx.update(t.classes).set({ about: "This term we build strong foundations in fractions, decimals and shape.\n\nEach week has two lessons, one piece of homework and a short quiz." }).where(eq(t.classes.id, c!.id));
  const [m1, m2] = await tx.insert(t.modules).values([{ classId: c!.id, title: "Unit 1: Fractions", createdAt: at(1) }, { classId: c!.id, title: "Unit 2: Shape and space", createdAt: at(2) }]).returning();
  const ls = await tx.insert(t.lessons).values([
    { classId: c!.id, moduleId: m1!.id, title: "Fractions that match", body: "Fold a strip of paper in half, then in half again.\n\nWhich folds show the same amount? Draw each one and label it.", createdBy: teacher, createdAt: at(1) },
    { classId: c!.id, moduleId: m1!.id, title: "Adding with equal parts", body: "Before you add two fractions, make their parts the same size.\n\nTry 1/2 + 1/4 with your paper strips.", createdBy: teacher, createdAt: at(2) },
    { classId: c!.id, moduleId: m2!.id, title: "Angles around us", body: "Find five angles in the classroom. Sort them into smaller than, equal to and larger than a square corner.", createdBy: teacher, createdAt: at(3) },
  ]).returning();
  await tx.insert(t.lessonsDone).values(ids.slice(0, 12).flatMap((studentId, i) => ls.slice(0, i % 3).concat(ls[0]!).filter((l, n, all) => all.indexOf(l) === n).map((l) => ({ lessonId: l.id, studentId }))));
  const [home, tests] = await tx.insert(t.categories).values([{ classId: c!.id, name: "Homework", weight: 40 }, { classId: c!.id, name: "Quizzes", weight: 60 }]).returning();
  const [a, old] = await tx.insert(t.assignments).values([
    { classId: c!.id, categoryId: home!.id, title: "Matching fractions", instructions: "Write three fractions equal to 1/2. Explain how you know.", rubric: [{ name: "Three equal fractions", points: 6 }, { name: "Clear explanation", points: 4 }], skill: "equivalent-fractions", dueOn: plus(5), maxScore: 10, createdBy: teacher },
    { classId: c!.id, categoryId: home!.id, title: "Times tables sprint", instructions: "Write out the 7 and 8 times tables.", skill: "times-tables", dueOn: plus(-3), maxScore: 20, createdBy: teacher },
  ]).returning();
  await tx.insert(t.submissions).values([{ assignmentId: a!.id, studentId: ids[1]!, body: "2/4, 3/6 and 5/10. The bottom is always double the top." },
    ...ids.slice(0, 16).map((studentId, i) => ({ assignmentId: old!.id, studentId, body: "All done.", submittedAt: at(0), gradedAt: at(9), score: 20 - ((i * 7 + 3) % 9), feedback: "Good effort." }))]);
  const quiz = async (title: string, dueOn: string, extra: object) => (await tx.insert(t.quizzes).values({ classId: c!.id, categoryId: tests!.id, title, dueOn, published: true, ...extra }).returning())[0]!.id;
  const q1 = await quiz("Fractions quick quiz", plus(6), { minutes: 15, tries: 2, instructions: "Show what you know about fractions." });
  await tx.insert(t.questions).values([
    { quizId: q1, kind: "choice", prompt: "Which is the same amount as 1/2?", options: ["1/4", "2/3", "3/6"], right: ["2"], points: 1, createdAt: at(1) },
    { quizId: q1, kind: "multi", prompt: "Which of these are bigger than 1/2?", options: ["3/4", "1/3", "5/8"], right: ["0", "2"], points: 2, createdAt: at(2) },
    { quizId: q1, kind: "short", prompt: "What is 1/2 + 1/4?", options: [], right: ["3/4", "three quarters", "0.75"], points: 2, createdAt: at(3) },
    { quizId: q1, kind: "written", prompt: "Explain to a friend why 2/4 and 1/2 are equal.", options: [], right: [], points: 5, createdAt: at(4) },
  ]);
  const q0 = await quiz("Number warm-up", plus(-2), {});
  const [w] = await tx.insert(t.questions).values({ quizId: q0, kind: "truefalse", prompt: "7 × 8 = 56", options: ["True", "False"], right: ["0"], points: 10 }).returning();
  await tx.insert(t.attempts).values(ids.slice(0, 14).map((studentId, i) => ({ quizId: q0, studentId, answers: { [w!.id]: [(i + 4) % 5 ? "0" : "1"] }, marks: { [w!.id]: (i + 4) % 5 ? 10 : 0 }, score: (i + 4) % 5 ? 10 : 0, submittedAt: at(5) })));
  const q2 = await quiz("Friday number fun", plus(4), { published: false });
  await tx.insert(t.questions).values([
    { quizId: q2, kind: "choice", prompt: "What is 9 × 7?", options: ["56", "63", "72", "49"], right: ["1"], points: 1, createdAt: at(1) },
    { quizId: q2, kind: "truefalse", prompt: "A quarter is bigger than a third.", options: ["True", "False"], right: ["1"], points: 1, createdAt: at(2) },
    { quizId: q2, kind: "choice", prompt: "Which shape has exactly three corners?", options: ["Square", "Circle", "Triangle", "Hexagon"], right: ["2"], points: 1, createdAt: at(3) },
  ]);
  const [topic] = await tx.insert(t.topics).values({ classId: c!.id, title: "Where do you see fractions at home?", body: "Share one example from your kitchen, a game or a shop.", createdBy: teacher, pinned: true }).returning();
  await tx.insert(t.posts).values([{ topicId: topic!.id, body: "We cut the waakye pot into quarters so everyone got the same.", createdBy: ids[0]!, createdAt: at(1) }, { topicId: topic!.id, body: "Football has two halves!", createdBy: ids[3]!, createdAt: at(2) }]);
  const courses = [c!.id];
  for (const [subject, name, about] of [["English", "Kojo Reader", "We read one novel together this term and write our own stories."], ["Science", "Adwoa Curie", "Plants, forces and the night sky, with an experiment every week."], ["French", "Marc Diop", "Speaking, songs and stories in French."]] as const) {
    const who = await person("teacher", name, subject.toLowerCase());
    const [x] = await tx.insert(t.classes).values({ schoolId: school!.id, name: "Grade 5 Blue", subject, grade: 5, about }).returning();
    courses.push(x!.id);
    await tx.insert(t.members).values([who, ...ids].map((userId) => ({ classId: x!.id, userId })));
    await tx.insert(t.lessons).values({ classId: x!.id, title: `Welcome to ${subject}`, body: about, createdBy: who });
  }
  const hours = [["08:00", "09:00"], ["09:10", "10:10"], ["10:40", "11:40"], ["12:40", "13:40"]] as const, rooms = ["Room 4", "Library", "Science lab", "Room 7"];
  await tx.insert(t.slots).values([1, 2, 3, 4, 5].flatMap((weekday) => hours.map(([starts, ends], i) => { const k = (i + weekday) % 4; return { classId: courses[k]!, weekday, starts, ends, room: rooms[k]! }; })));
  await tx.insert(t.terms).values([{ schoolId: school!.id, name: "Term 1", startsOn: plus(-150), endsOn: plus(-71) }, { schoolId: school!.id, name: "Term 2", startsOn: plus(-50), endsOn: plus(30) }]);
  const praise = [["kindness", "Shared her lunch with a new classmate."], ["effort", "Practised the 8 times table every night this week."], ["curiosity", "Asked why the sky turns orange, then found out."], ["teamwork", "Made sure everyone had a turn in the science group."], ["kindness", "Helped a younger child find their classroom."], ["courage", "Read her own poem to the whole class."], ["leadership", "Led the clean-up after art without being asked."]] as const;
  await tx.insert(t.merits).values([...praise.map(([value, note], i) => ({ studentId: ids[0]!, value, note, createdBy: teacher, createdAt: at(i) })), ...ids.slice(1).flatMap((studentId, i) => praise.slice(0, i % 4).map(([value], n) => ({ studentId, value, note: "Seen in class this week.", createdBy: teacher, createdAt: at(n) })))]);
  const owed = await tx.insert(t.fees).values([...ids.map((studentId) => ({ schoolId: school!.id, studentId, title: "Term 2 tuition", amount: 450000, dueOn: plus(-7) })), ...ids.map((studentId) => ({ schoolId: school!.id, studentId, title: "Science trip", amount: 18000, dueOn: plus(12) }))]).returning();
  await tx.insert(t.payments).values(owed.slice(0, 17).flatMap((f, i) => (i % 4 === 3 ? [] : [{ feeId: f.id, amount: i % 4 ? 450000 : 300000, method: i % 2 ? "Bank transfer" : "Mobile money", reference: `SAMPLE-${100 + i}`, paidOn: plus(-9) }])));
  const [poll] = await tx.insert(t.polls).values({ classId: c!.id, question: "Which maths game should we play on Friday?", options: ["Fraction bingo", "Times table relay", "Angle hunt"] }).returning();
  await tx.insert(t.votes).values(ids.slice(1, 12).map((userId, i) => ({ pollId: poll!.id, userId, choice: [0, 1, 0, 2][i % 4]! })));
  await tx.insert(t.reports).values({ classId: c!.id, studentId: ids[0]!, body: "Ama works with care and explains her thinking well. Her next step is matching fractions that show the same amount.", approvedAt: at(3) });
  const past = Array.from({ length: 28 }, (_, i) => plus(-i - 1)).filter((d) => ![0, 6].includes(new Date(d).getUTCDay()));
  await tx.insert(t.attendance).values(past.flatMap((day, n) => ids.map((studentId, i) => ({ classId: c!.id, studentId, day, status: (i === 3 && n % 4 === 0) || (i === 12 && n % 3 === 0) || (i === 9 && n === 5) ? "absent" as const : (i + n) % 13 === 0 ? "late" as const : "present" as const }))));
  await tx.insert(t.absences).values({ studentId: ids[6]!, startsOn: today(), endsOn: plus(1), reason: "A family wedding in Kumasi.", createdBy: null });
  const [trip] = await tx.insert(t.slips).values({ schoolId: school!.id, classId: c!.id, title: "Trip to the Science Museum", details: "The class will travel by school bus on Friday, leaving at 08:30 and back by 14:00. Lunch is included.\n\nPlease say whether your child may go, and tell us about any allergies.", dueOn: plus(6), createdBy: teacher }).returning();
  await tx.insert(t.slipAnswers).values(ids.slice(1, 11).map((studentId, i) => ({ slipId: trip!.id, studentId, agreed: i !== 4, note: i === 2 ? "She is allergic to groundnuts." : "", signedName: `Parent of ${ROWS[i + 1]!.name}` })));
  await tx.insert(t.meetings).values(["17:00", "17:10", "17:20", "17:30", "17:40", "17:50", "18:00", "18:10"].map((starts, i) => ({ teacherId: teacher, day: plus(10), starts, ends: ["17:10", "17:20", "17:30", "17:40", "17:50", "18:00", "18:10", "18:20"][i]!, place: "Room 4" })));
  await tx.insert(t.pieces).values({ studentId: ids[0]!, classId: c!.id, title: "My fraction wall", reflection: "I built it from coloured paper. It took three tries to make the thirds equal, and now I can see why 2/6 is the same as 1/3." });
  const [deck] = await tx.insert(t.decks).values({ classId: c!.id, title: "Tricky times tables", createdBy: teacher }).returning();
  await tx.insert(t.cards).values([[7, 8], [6, 7], [9, 6], [8, 8], [12, 7], [9, 9]].map(([x, y], place) => ({ deckId: deck!.id, front: `${x} × ${y}`, back: String(x! * y!), place })));
  const [chess] = await tx.insert(t.clubs).values([{ schoolId: school!.id, name: "Chess club", details: "Beginners are welcome. Boards are provided.", weekday: 2, starts: "15:00", ends: "16:00", places: 8 }, { schoolId: school!.id, name: "Kente weaving", details: "Learn to weave a strip of your own on a small loom.", weekday: 4, starts: "15:00", ends: "16:30", places: 12 }]).returning();
  await tx.insert(t.clubMembers).values(ids.slice(1, 11).map((studentId, i) => ({ clubId: chess!.id, studentId, joinedAt: at(i) })));
  const shelf = await tx.insert(t.books).values([["Ananse and the Pot of Wisdom", "Traditional", "Stories", 3], ["The Ocean Beneath Us", "Sample Author", "Science", 1], ["Maps of Africa", "Sample Author", "Geography", 2], ["Poems for the Rainy Season", "Sample Author", "Poetry", 2]].map(([title, author, shelf, copies]) => ({ schoolId: school!.id, title: String(title), author: String(author), shelf: String(shelf), copies: Number(copies) }))).returning();
  await tx.insert(t.loans).values([{ bookId: shelf[0]!.id, studentId: ids[0]!, outOn: plus(-6), dueOn: plus(8), lentBy: teacher }, { bookId: shelf[1]!.id, studentId: ids[3]!, outOn: plus(-20), dueOn: plus(-6), lentBy: teacher }]);
  await tx.insert(t.collectors).values({ studentId: ids[0]!, name: "Afia Owusu", relation: "aunt", phone: "000 000 0000", addedBy: parent });
  await tx.insert(t.pickups).values({ studentId: ids[0]!, day: plus(-1), collector: "Afia Owusu, aunt", recordedBy: teacher, createdAt: new Date(`${plus(-1)}T15:05:00Z`) });
  await tx.insert(t.certificates).values({ studentId: ids[0]!, title: "Times Table Champion", reason: "For practising every night and learning the 8 times table by heart.", createdBy: teacher });
  await tx.insert(t.checkins).values(ids.slice(1, 13).map((studentId, i) => ({ studentId, day: today(), mood: [4, 3, 4, 3, 2, 4, 3, 4, 1, 3, 4, 3][i]!, note: i === 8 ? "I had an argument with my friend at break." : i === 4 ? "I didn't sleep well." : "", talk: i === 8 })));
  const [aId, bId] = [parent, teacher].sort() as [string, string], [talk] = await tx.insert(t.conversations).values({ schoolId: school!.id, aId, bId }).returning();
  await tx.insert(t.messages).values([{ conversationId: talk!.id, senderId: parent, body: "Good morning. Ama enjoyed the paper folding. What can we practise at home?", readAt: at(5), createdAt: at(1) }, { conversationId: talk!.id, senderId: teacher, body: "Thank you! Fold a sheet in half and then in half again, and ask Ama which parts match.", createdAt: at(2) }]);
  await tx.insert(t.events).values([{ schoolId: school!.id, title: "Open evening", details: "Meet the teachers in the main hall.", day: plus(4), time: "17:30" }, { schoolId: school!.id, classId: c!.id, title: "Maths games day", day: plus(8), time: "10:00" }]);
  await tx.insert(t.notices).values([{ userId: ids[0]!, text: "New quiz: Fractions quick quiz", href: `/quizzes/${q1}` }, { userId: ids[0]!, text: "Your work was marked: Times tables sprint", href: `/assignments/${old!.id}` }]);
  await tx.insert(t.attendance).values(ids.map((studentId, i) => ({ classId: c!.id, studentId, day: today(), status: i === 3 ? "late" as const : "present" as const })));
  await tx.insert(t.announcements).values({ schoolId: school!.id, title: "Welcome to the new term", body: "Maths clinics run every Wednesday after school." });
});
await pool.end();
console.log(`Practice school ready. Sign in as admin, teacher, parent, ama or leila @demo.example${online ? " with your DEMO_PASSWORD" : ` with the password "${password}"`}.`);
