import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Conta o clique e leva para o link de afiliado. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = (await sql`SELECT url FROM promos WHERE id = ${id}`)[0];
  if (!row) return NextResponse.redirect(new URL("/player", req.url), 302);
  if (!(await isAdmin(req))) await sql`INSERT INTO promo_events (promo_id, kind) VALUES (${id}, 'click')`;
  return NextResponse.redirect(String(row.url), 302);
}
