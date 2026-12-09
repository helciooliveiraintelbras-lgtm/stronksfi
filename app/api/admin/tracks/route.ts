import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { sql, ensureSchema } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { removeObject } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deny = () => NextResponse.json({ error: "admin" }, { status: 401 });
const COLORS = ["#e0892b", "#d8264a", "#6fa8ff", "#7ad13a", "#e56bb0", "#f2c84b", "#5fd6cf", "#9b6bff"];
const okKey = (k: unknown, dir: string) => typeof k === "string" && new RegExp(`^${dir}/[0-9]+-[0-9a-f]{8}\\.[a-z0-9]{2,4}$`).test(k);

export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const tracks = await sql`SELECT id, title, artist, color, pos, cover_key, preview FROM tracks ORDER BY pos, added`;
  return NextResponse.json({ tracks });
}

/** Cria uma faixa depois que o navegador enviou os arquivos ao R2. */
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const b = await req.json().catch(() => ({}));
  if (!okKey(b.songKey, "songs") || (b.coverKey && !okKey(b.coverKey, "covers"))) {
    return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  }
  const title = String(b.title || "Sem título").slice(0, 200);
  const artist = String(b.artist || "").slice(0, 200);
  const id = `${Date.now()}-${randomBytes(3).toString("hex")}`;
  const n = Number((await sql`SELECT count(*)::int AS n FROM tracks`)[0].n);
  await sql`INSERT INTO tracks (id, title, artist, color, pos, added, song_key, cover_key)
    VALUES (${id}, ${title}, ${artist}, ${COLORS[n % COLORS.length]}, ${n}, ${Date.now()}, ${b.songKey}, ${b.coverKey || ""})`;
  return NextResponse.json({ ok: true, id });
}

/** { order: [ids] } para reordenar, ou { id, title, artist } para renomear. */
export async function PATCH(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  const b = await req.json().catch(() => ({}));
  if (Array.isArray(b.order)) {
    const ids = b.order.map((x: unknown) => String(x)).slice(0, 5000);
    await sql`UPDATE tracks SET pos = o.ord - 1
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS o(id, ord) WHERE tracks.id = o.id`;
  } else if (b.id && typeof b.preview === "boolean") {
    await ensureSchema();
    await sql`UPDATE tracks SET preview = ${b.preview} WHERE id = ${String(b.id)}`;
  } else if (b.id) {
    await sql`UPDATE tracks SET title = ${String(b.title ?? "").slice(0, 200)}, artist = ${String(b.artist ?? "").slice(0, 200)} WHERE id = ${String(b.id)}`;
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  const id = req.nextUrl.searchParams.get("id") || "";
  const row = (await sql`DELETE FROM tracks WHERE id = ${id} RETURNING song_key, cover_key`)[0];
  if (row) {
    await removeObject(row.song_key).catch(() => {});
    if (row.cover_key) await removeObject(row.cover_key).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
