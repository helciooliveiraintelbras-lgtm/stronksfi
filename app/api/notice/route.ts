import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { currentBuyer, isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aviso de músicas novas que está no ar (some sozinho quando vence). */
export async function GET(req: NextRequest) {
  if (!(await currentBuyer(req)) && !(await isAdmin(req))) return NextResponse.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const n = (await sql`SELECT id, text, track_ids, created_at FROM notices WHERE expires_at > now() ORDER BY created_at DESC LIMIT 1`)[0];
  if (!n) return NextResponse.json({ notice: null }, { headers: { "Cache-Control": "no-store" } });
  let ids: string[] = n.track_ids || [];
  if (!ids.length) {
    // aviso publicado sem a lista: usa as músicas subidas entre o aviso anterior (ou 7 dias antes) e este
    const prev = (await sql`SELECT created_at FROM notices WHERE created_at < ${n.created_at} ORDER BY created_at DESC LIMIT 1`)[0];
    const from = prev ? new Date(prev.created_at).getTime() : new Date(n.created_at).getTime() - 7 * 86400e3;
    ids = (await sql`SELECT id FROM tracks WHERE added > ${from} ORDER BY added DESC LIMIT 50`).map((r) => String(r.id));
  }
  return NextResponse.json({ notice: { id: String(n.id), text: n.text, ids } }, { headers: { "Cache-Control": "no-store" } });
}
