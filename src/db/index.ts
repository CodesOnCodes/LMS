import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
// Reuse the pool across hot reloads in development.
const g = globalThis as { pool?: Pool };
export const pool = (g.pool ??= new Pool({ connectionString: url }));
export const db = drizzle(pool, { schema });
