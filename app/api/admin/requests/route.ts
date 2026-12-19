import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { removeObject } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const deny = () => NextResponse.json({ error: "admin" }, { status: 401 });

export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const rows = await sql`SELECT id, email, track_title, note, status, file_name, reply, created_at, answered_at
    FROM file_requests ORDER BY (status = 'pending') DESC, created_at DESC LIMIT 200`;
  return NextResponse.json({ requests: rows.map((r) => ({ ...r, id: String(r.id) })) });
}

/** { id, action: "send", fileKey, fileName, reply? } envia um arquivo seu; { id, action: "decline", reply? } recusa. */
export async function PATCH(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const b = await req.json().catch(() => ({}));
  const id = String(b.id || "");
  const reply = String(b.reply || "").trim().slice(0, 300);
  if (b.action === "send") {
    const key = String(b.fileKey || "");
    if (!/^deliveries\/[0-9]+-[0-9a-f]{8}\.(mp3|m4a|aac|wav|ogg|flac)$/.test(key)) return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
    const name = String(b.fileName || "musica.mp3").slice(0, 120);
    const old = (await sql`SELECT file_key FROM file_requests WHERE id = ${id}`)[0];
    await sql`UPDATE file_requests SET status = 'sent', file_key = ${key}, file_name = ${name}, reply = ${reply}, answered_at = now() WHERE id = ${id}`;
    if (old?.file_key && old.file_key !== key) await removeObject(old.file_key).catch(() => {});
    return NextResponse.json({ ok: true });
  }
  if (b.action === "decline") {
    await sql`UPDATE file_requests SET status = 'declined', reply = ${reply}, answered_at = now() WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "ação inválida" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  const id = req.nextUrl.searchParams.get("id") || "";
  const row = (await sql`DELETE FROM file_requests WHERE id = ${id} RETURNING file_key`)[0];
  if (row?.file_key) await removeObject(row.file_key).catch(() => {});
  return NextResponse.json({ ok: true });
}
