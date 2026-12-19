import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { currentBuyer, isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Arquivos que o admin disponibilizou para os compradores baixarem. */
export async function GET(req: NextRequest) {
  if (!(await currentBuyer(req)) && !(await isAdmin(req))) return NextResponse.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const rows = await sql`SELECT id, title, file_name, size, created_at FROM downloads ORDER BY created_at DESC LIMIT 500`;
  return NextResponse.json({ files: rows.map((r) => ({ id: String(r.id), title: r.title, name: r.file_name, size: Number(r.size), at: r.created_at, url: `/api/downloads/${r.id}` })) });
}
