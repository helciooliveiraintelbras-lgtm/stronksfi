import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { currentBuyer } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Conta uma exibição da indicação no player (o player manda uma vez por sessão). */
export async function POST(req: NextRequest) {
  if (!(await currentBuyer(req))) return new NextResponse(null, { status: 204 });
  const b = await req.json().catch(() => ({}));
  const id = String(b.id || "").slice(0, 60);
  if (id) await sql`INSERT INTO promo_events (promo_id, kind) SELECT id, 'view' FROM promos WHERE id = ${id}`;
  return new NextResponse(null, { status: 204 });
}
