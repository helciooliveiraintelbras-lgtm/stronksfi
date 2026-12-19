import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { removeObject } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const deny = () => NextResponse.json({ error: "admin" }, { status: 401 });

/** { fileKey, fileName, title, size } registra um arquivo já enviado ao R2. */
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const b = await req.json().catch(() => ({}));
  const key = String(b.fileKey || "");
  if (!/^deliveries\/[0-9]+-[0-9a-f]{8}\.[a-z0-9]{2,4}$/.test(key)) return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  const name = String(b.fileName || "arquivo").slice(0, 160);
  const title = String(b.title || "").trim().slice(0, 160) || name.replace(/\.[^.]+$/, "");
  await sql`INSERT INTO downloads (title, file_key, file_name, size) VALUES (${title}, ${key}, ${name}, ${Math.max(0, Number(b.size) || 0)})`;
  return NextResponse.json({ ok: true });
}

/** { id, title } renomeia. */
export async function PATCH(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  const b = await req.json().catch(() => ({}));
  const title = String(b.title || "").trim().slice(0, 160);
  if (!title) return NextResponse.json({ error: "Nome vazio." }, { status: 400 });
  await sql`UPDATE downloads SET title = ${title} WHERE id = ${String(b.id || "")}`;
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  const id = req.nextUrl.searchParams.get("id") || "";
  const row = (await sql`DELETE FROM downloads WHERE id = ${id} RETURNING file_key`)[0];
  if (row?.file_key) await removeObject(row.file_key).catch(() => {});
  return NextResponse.json({ ok: true });
}
