import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { signedGet } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Arquivo de uma música da prévia (só as marcadas pelo admin). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = (await sql`SELECT song_key, cover_key FROM tracks WHERE id = ${id} AND preview`)[0];
  const key = req.nextUrl.searchParams.get("k") === "cover" ? row?.cover_key : row?.song_key;
  if (!key) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  const res = NextResponse.redirect(await signedGet(key), 302);
  res.headers.set("Cache-Control", "private, max-age=3000");
  return res;
}
