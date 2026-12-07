import { db, pool } from "@/db";
import { highScores } from "@/db/schema";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS high_scores (
      id SERIAL PRIMARY KEY,
      player_name TEXT NOT NULL DEFAULT 'Farmer',
      score INTEGER NOT NULL DEFAULT 0,
      net_worth INTEGER NOT NULL DEFAULT 0,
      day INTEGER NOT NULL DEFAULT 1,
      mode TEXT NOT NULL DEFAULT 'career',
      difficulty TEXT NOT NULL DEFAULT 'normal',
      harvests INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await db.select().from(highScores).orderBy(desc(highScores.score)).limit(10);
    return Response.json({ ok: true, scores: rows });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureTable();
    const body = await req.json();
    const playerName = String(body.playerName ?? "Farmer").slice(0, 24) || "Farmer";
    const score = Math.max(0, Math.min(10_000_000, Math.round(Number(body.score) || 0)));
    const netWorth = Math.max(0, Math.min(10_000_000, Math.round(Number(body.netWorth) || 0)));
    const day = Math.max(1, Math.min(9999, Math.round(Number(body.day) || 1)));
    const mode = String(body.mode ?? "career").slice(0, 16);
    const difficulty = String(body.difficulty ?? "normal").slice(0, 16);
    const harvests = Math.max(0, Math.min(100000, Math.round(Number(body.harvests) || 0)));
    const [row] = await db.insert(highScores).values({ playerName, score, netWorth, day, mode, difficulty, harvests }).returning();
    return Response.json({ ok: true, score: row });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
