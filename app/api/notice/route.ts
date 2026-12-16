import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { currentBuyer, isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aviso de músicas novas que está no ar (some sozinho quando vence). */
export async function GET(req: NextRequest) {
  if (!(await currentBuyer(req)) && !(await isAdmin(req))) return NextResponse.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const n = (await sql`SELECT id, text FROM notices WHERE expires_at > now() ORDER BY created_at DESC LIMIT 1`)[0];
  return NextResponse.json({ notice: n ? { id: String(n.id), text: n.text } : null }, { headers: { "Cache-Control": "no-store" } });
}
