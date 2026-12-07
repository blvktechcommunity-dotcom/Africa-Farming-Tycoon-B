import { db, pool } from "@/db";
import { farmSaves } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await pool.query(`SELECT 1`);
    const { id } = await ctx.params;
    const rows = await db.select().from(farmSaves).where(eq(farmSaves.id, Number(id))).limit(1);
    if (rows.length === 0) return Response.json({ ok: false, error: "not found" }, { status: 404 });
    return Response.json({ ok: true, save: rows[0] });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await db.delete(farmSaves).where(eq(farmSaves.id, Number(id)));
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
