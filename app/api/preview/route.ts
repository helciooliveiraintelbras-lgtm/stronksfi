import { NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { cleanTitle, cleanPrice, guessCategory } from "@/lib/scrape";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dados públicos da prévia: só as músicas marcadas para a prévia (até 6) e as indicações ativas. */
export async function GET() {
  await ensureSchema();
  const tracks = await sql`SELECT id, title, artist, cover_key FROM tracks WHERE preview ORDER BY pos, added LIMIT 6`;
  const promos = await sql`SELECT id, title, price, image_key, category FROM promos WHERE active ORDER BY pos, created_at LIMIT 30`;
  return NextResponse.json({
    tracks: tracks.map((t) => ({
      id: t.id, title: t.title, artist: t.artist,
      file: `/api/preview/media/${encodeURIComponent(t.id)}`,
      cover: t.cover_key ? `/api/preview/media/${encodeURIComponent(t.id)}?k=cover` : "",
    })),
    promos: promos.map((r) => ({
      id: r.id, title: cleanTitle(r.title), price: cleanPrice(r.price), cat: r.category || guessCategory(cleanTitle(r.title)),
      img: r.image_key ? `/api/promos/img/${encodeURIComponent(r.id)}` : "", go: `/api/promos/go/${encodeURIComponent(r.id)}`,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}
