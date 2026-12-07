import { db, pool } from "@/db";
import { farmSaves } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS farm_saves (
      id SERIAL PRIMARY KEY,
      slot_name TEXT NOT NULL DEFAULT 'Save 1',
      player_name TEXT NOT NULL DEFAULT 'Farmer',
      mode TEXT NOT NULL DEFAULT 'career',
      difficulty TEXT NOT NULL DEFAULT 'normal',
      day INTEGER NOT NULL DEFAULT 1,
      cash REAL NOT NULL DEFAULT 2000,
      data JSONB NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await db.select({ id: farmSaves.id, slotName: farmSaves.slotName, playerName: farmSaves.playerName, mode: farmSaves.mode, difficulty: farmSaves.difficulty, day: farmSaves.day, cash: farmSaves.cash, updatedAt: farmSaves.updatedAt }).from(farmSaves).orderBy(desc(farmSaves.updatedAt)).limit(6);
    return Response.json({ ok: true, saves: rows });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureTable();
    const body = await req.json();
    const slotName = String(body.slotName ?? "Save 1").slice(0, 32);
    const data = body.data;
    if (!data || typeof data !== "object") return Response.json({ ok: false, error: "missing data" }, { status: 400 });
    const playerName = String(data.playerName ?? "Farmer").slice(0, 24);
    const mode = String(data.mode ?? "career").slice(0, 16);
    const difficulty = String(data.difficulty ?? "normal").slice(0, 16);
    const day = Math.round(Number(data.day) || 1);
    const cash = Number(data.cash) || 0;
    const existing = await db.select().from(farmSaves).where(eq(farmSaves.slotName, slotName)).limit(1);
    if (existing.length > 0) {
      await db.update(farmSaves).set({ playerName, mode, difficulty, day, cash, data, updatedAt: new Date() }).where(eq(farmSaves.id, existing[0].id));
      return Response.json({ ok: true, id: existing[0].id, updated: true });
    }
    const [row] = await db.insert(farmSaves).values({ slotName, playerName, mode, difficulty, day, cash, data }).returning({ id: farmSaves.id });
    return Response.json({ ok: true, id: row.id });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
