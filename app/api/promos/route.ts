import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { currentBuyer, isAdmin } from "@/lib/auth";
import { cleanTitle, cleanPrice, guessCategory } from "@/lib/scrape";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Indicações ativas para mostrar no player. */
export async function GET(req: NextRequest) {
  if (!(await currentBuyer(req)) && !(await isAdmin(req))) return NextResponse.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const rows = await sql`SELECT id, title, price, image_key, category FROM promos WHERE active ORDER BY pos, created_at LIMIT 200`;
  return NextResponse.json({
    promos: rows.map((r) => ({ id: r.id, title: cleanTitle(r.title), price: cleanPrice(r.price), cat: r.category || guessCategory(cleanTitle(r.title)), img: r.image_key ? `/api/promos/img/${encodeURIComponent(r.id)}` : "", go: `/api/promos/go/${encodeURIComponent(r.id)}` })),
  });
}
