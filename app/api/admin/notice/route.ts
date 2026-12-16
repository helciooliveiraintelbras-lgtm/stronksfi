import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { matchNoticeTracks } from "@/lib/notice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const deny = () => NextResponse.json({ error: "admin" }, { status: 401 });

/** Aviso atual + músicas subidas depois do último aviso (para sugerir o texto). */
export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const cur = (await sql`SELECT id, text, created_at, expires_at FROM notices WHERE expires_at > now() ORDER BY created_at DESC LIMIT 1`)[0] || null;
  const last = (await sql`SELECT created_at FROM notices ORDER BY created_at DESC LIMIT 1`)[0];
  const since = last ? new Date(last.created_at).getTime() : Date.now() - 7 * 86400e3;
  const recent = await sql`SELECT id, title FROM tracks WHERE added > ${since} ORDER BY added DESC LIMIT 50`;
  return NextResponse.json({ current: cur, recent: recent.map((r) => r.title), recentIds: recent.map((r) => String(r.id)) });
}

/** Publica um aviso novo (substitui o anterior). Vale 7 dias, ou o número de dias informado (1 a 30). */
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const b = await req.json().catch(() => ({}));
  const text = String(b.text || "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!text) return NextResponse.json({ error: "Escreva o texto do aviso." }, { status: 400 });
  const days = Math.min(30, Math.max(1, Math.round(Number(b.days) || 7)));
  await sql`UPDATE notices SET expires_at = now() WHERE expires_at > now()`;
  let ids: string[] = Array.isArray(b.ids) ? b.ids.map((x: unknown) => String(x).slice(0, 80)).slice(0, 50) : [];
  // texto que cita músicas pelo nome manda mais do que a lista automática
  const byName = await matchNoticeTracks(text, Date.now());
  if (byName.length && byName.length < 10) ids = byName; else if (!ids.length) ids = byName;
  const row = (await sql`INSERT INTO notices (text, expires_at, track_ids) VALUES (${text}, now() + ${days} * interval '1 day', ${ids}::text[]) RETURNING id, expires_at`)[0];
  return NextResponse.json({ ok: true, id: String(row.id), expires_at: row.expires_at });
}

/** Tira o aviso do ar antes do prazo. */
export async function DELETE(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await sql`UPDATE notices SET expires_at = now() WHERE expires_at > now()`;
  return NextResponse.json({ ok: true });
}
