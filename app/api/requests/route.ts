import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { currentBuyer } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Pedidos de arquivo do comprador logado. */
export async function GET(req: NextRequest) {
  const email = await currentBuyer(req);
  if (!email) return NextResponse.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const rows = await sql`SELECT id, track_title, note, status, file_name, reply, created_at, answered_at
    FROM file_requests WHERE email = ${email} ORDER BY created_at DESC LIMIT 50`;
  return NextResponse.json({ requests: rows.map((r) => ({ ...r, id: String(r.id), file: r.status === "sent" ? `/api/requests/file/${r.id}` : "" })) });
}

/** Novo pedido: { trackId, trackTitle, note }. Até 5 pedidos em aberto por comprador. */
export async function POST(req: NextRequest) {
  const email = await currentBuyer(req);
  if (!email) return NextResponse.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const b = await req.json().catch(() => ({}));
  const title = String(b.trackTitle || "").trim().slice(0, 200);
  const note = String(b.note || "").trim().slice(0, 500);
  if (!title && !note) return NextResponse.json({ error: "Diga qual música você quer." }, { status: 400 });
  const open = Number((await sql`SELECT count(*)::int AS n FROM file_requests WHERE email = ${email} AND status = 'pending'`)[0].n);
  if (open >= 5) return NextResponse.json({ error: "Você já tem 5 pedidos aguardando. Espere a resposta antes de pedir mais." }, { status: 429 });
  await sql`INSERT INTO file_requests (email, track_id, track_title, note) VALUES (${email}, ${String(b.trackId || "").slice(0, 80)}, ${title}, ${note})`;
  return NextResponse.json({ ok: true });
}
