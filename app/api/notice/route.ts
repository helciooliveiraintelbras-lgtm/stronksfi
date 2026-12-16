import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { currentBuyer, isAdmin } from "@/lib/auth";
import { matchNoticeTracks } from "@/lib/notice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aviso de músicas novas que está no ar (some sozinho quando vence). */
export async function GET(req: NextRequest) {
  if (!(await currentBuyer(req)) && !(await isAdmin(req))) return NextResponse.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const n = (await sql`SELECT id, text, track_ids, created_at FROM notices WHERE expires_at > now() ORDER BY created_at DESC LIMIT 1`)[0];
  if (!n) return NextResponse.json({ notice: null }, { headers: { "Cache-Control": "no-store" } });
  let ids: string[] = n.track_ids || [];
  if (!ids.length) ids = await matchNoticeTracks(n.text, new Date(n.created_at).getTime());
  return NextResponse.json({ notice: { id: String(n.id), text: n.text, ids } }, { headers: { "Cache-Control": "no-store" } });
}
