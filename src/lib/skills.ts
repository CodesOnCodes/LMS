/** Maths skills for Grades 4 to 6. `needs` lists the skills each one is built on.
 *  Draft content: a curriculum specialist should review it before schools rely on it. */
export type Skill = { id: string; name: string; needs: string[]; teach: string; home: string };
export const SKILLS: Skill[] = [
  { id: "place-value", name: "Place value", needs: [], teach: "Build five-digit numbers with place value counters, then swap one digit and say what changed.", home: "Read the big numbers on receipts and signs aloud together." },
  { id: "times-tables", name: "Times tables", needs: [], teach: "Use known facts to reach new ones: from 7 × 4, double to get 7 × 8.", home: "Ask three times-table questions on the way to school." },
  { id: "long-multiplication", name: "Long multiplication", needs: ["place-value", "times-tables"], teach: "Split 34 × 12 into 34 × 10 and 34 × 2 on a grid before using columns.", home: "Work out the cost of 12 of the same item at the shop." },
  { id: "division", name: "Division", needs: ["times-tables"], teach: "Share 47 counters into fives. Record the groups and what is left over.", home: "Share a bowl of nuts equally and talk about what is left over." },
  { id: "parts-of-a-whole", name: "Parts of a whole", needs: [], teach: "Fold equal strips into thirds and fifths, then compare one part of each.", home: "Cut one fruit into 3 equal parts and another into 5. Which piece is bigger?" },
  { id: "equivalent-fractions", name: "Equivalent fractions", needs: ["parts-of-a-whole"], teach: "Fold paper strips to show 1/2, 2/4 and 3/6. Line them up and explain why they match.", home: "Fold a sheet of paper in half, then in half again. Show that 1/2 and 2/4 are the same." },
  { id: "adding-fractions", name: "Adding fractions", needs: ["equivalent-fractions"], teach: "Use fraction strips to make both parts the same size before adding.", home: "Pour half a cup and then a quarter cup of water. How full is the cup?" },
  { id: "decimals-percentages", name: "Decimals and percentages", needs: ["equivalent-fractions"], teach: "Shade the same amount on a hundred square as a fraction, decimal and percentage.", home: "Find a percentage on a food packet and say it as a fraction." },
  { id: "angles", name: "Angles", needs: [], teach: "Sort classroom angles into smaller than, equal to or larger than a square corner.", home: "Find three angles at home that are bigger than the corner of a book." },
  { id: "area-perimeter", name: "Area and perimeter", needs: ["times-tables"], teach: "Build rectangles from 12 tiles. Compare the edge with the space inside.", home: "Measure a table together. Find the distance around it, then the space on top." },
  { id: "reading-graphs", name: "Reading graphs", needs: [], teach: "Label the missing marks on three different scales before reading any values.", home: "Look at a weather chart together and ask two questions about it." },
  { id: "averages", name: "Averages", needs: ["division"], teach: "Level towers of cubes so each is the same height, then link this to total ÷ number.", home: "Find the average age of the people at home." },
];
const byId = new Map(SKILLS.map((s) => [s.id, s]));
export const isSkill = (id: string) => byId.has(id);
export function skill(id: string): Skill {
  const s = byId.get(id);
  if (!s) throw new Error(`Unknown skill: ${id}`);
  return s;
}
/** The gap map covers this subject and these grades so far. */
export const hasMap = (c: { subject: string; grade: number }) => c.subject.trim().toLowerCase() === "maths" && c.grade >= 4 && c.grade <= 6;
