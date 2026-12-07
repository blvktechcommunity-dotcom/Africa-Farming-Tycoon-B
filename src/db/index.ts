import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

let cachedPool: Pool | undefined;
let cachedDb: ReturnType<typeof drizzle> | undefined;

/**
 * Lazily create the Postgres pool on first use.
 *
 * IMPORTANT: this must NOT throw at module-import time. Next.js imports
 * every route module during `next build` ("Collecting page data"), so a
 * top-level `throw` when DATABASE_URL is missing breaks the production
 * build on hosts that don't set the variable at build time. Throwing here
 * (at request time) is fine — every API route already catches and returns
 * a 500 JSON response, and the game UI degrades gracefully without the DB.
 */
export function getPool(): Pool {
  if (cachedPool) return cachedPool;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  cachedPool =
    globalForDb.__arenaNextJsPostgresqlPool ??
    new Pool({
      connectionString: databaseUrl,
    });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.__arenaNextJsPostgresqlPool = cachedPool;
  }

  return cachedPool;
}

/** Lazily create the Drizzle instance on first use. */
export function getDb(): ReturnType<typeof drizzle> {
  if (!cachedDb) {
    cachedDb = drizzle(getPool());
  }
  return cachedDb;
}

/**
 * Backwards-compatible lazy proxies so existing
 * `import { db, pool } from "@/db"` keeps working without throwing at
 * import/build time. The real pool/db is only created on first property
 * access (i.e. when a request handler actually runs).
 */
export const pool = new Proxy({} as Pool, {
  get(_target, prop) {
    const real = getPool();
    const value = (real as unknown as Record<string | symbol, unknown>)[prop];
    return typeof value === "function"
      ? (value as (...args: unknown[]) => unknown).bind(real)
      : value;
  },
  set(_target, prop, value) {
    (getPool() as unknown as Record<string | symbol, unknown>)[prop] = value;
    return true;
  },
}) as Pool;

export const db = new Proxy({} as ReturnType<typeof drizzle>, {
  get(_target, prop) {
    // Never look "thenable" — otherwise `await db` would hang/throw.
    if (prop === "then") return undefined;
    const real = getDb();
    const value = (real as unknown as Record<string | symbol, unknown>)[prop];
    return typeof value === "function"
      ? (value as (...args: unknown[]) => unknown).bind(real)
      : value;
  },
  set(_target, prop, value) {
    (getDb() as unknown as Record<string | symbol, unknown>)[prop] = value;
    return true;
  },
}) as ReturnType<typeof drizzle>;
