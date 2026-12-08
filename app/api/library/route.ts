import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { currentBuyer } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await currentBuyer(req))) return NextResponse.json({ error: "login" }, { status: 401 });
  const rows = await sql`SELECT id, title, artist, color, added, cover_key FROM tracks ORDER BY pos, added`;
  const tracks = rows.map((t) => ({
    id: t.id,
    title: t.title,
    artist: t.artist,
    color: t.color,
    added: Number(t.added),
    file: `/api/media/${encodeURIComponent(t.id)}`,
    coverFile: t.cover_key ? `/api/media/${encodeURIComponent(t.id)}?k=cover` : "",
  }));
  return NextResponse.json({ version: 1, tracks }, { headers: { "Cache-Control": "no-store" } });
}
