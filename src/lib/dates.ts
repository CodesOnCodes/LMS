// Ghana is on UTC all year, so a UTC day is the school's day. Add a time zone per school before selling elsewhere.
export const today = () => new Date().toISOString().slice(0, 10);
export const isRealDay = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const f = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const showDay = (d: string | Date) => f.format(new Date(d));
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
