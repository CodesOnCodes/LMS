const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), show = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
/** Splits an evening into equal times. A last piece that is too short is left out. */
export function splitTimes(from: string, to: string, each: number) {
  const out: { starts: string; ends: string }[] = [];
  for (let m = mins(from); m + each <= mins(to); m += each) out.push({ starts: show(m), ends: show(m + each) });
  return out;
}
/** Whether a day and time has already begun. Ghana is on UTC all year. */
export const begun = (day: string, starts: string, now = new Date()) => `${day}T${starts}` <= now.toISOString().slice(0, 16);
