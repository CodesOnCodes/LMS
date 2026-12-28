import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { slots } from "@/db/schema";
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekday = (d = new Date()) => d.getUTCDay() || 7;
export const slotsFor = async (classIds: string[]) => (classIds.length ? db.select().from(slots).where(inArray(slots.classId, classIds)).orderBy(slots.weekday, slots.starts) : []);
