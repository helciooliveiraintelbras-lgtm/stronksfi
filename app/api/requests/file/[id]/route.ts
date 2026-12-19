import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { currentBuyer, isAdmin } from "@/lib/auth";
import { signedDownload } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Baixa o arquivo que o admin enviou para um pedido (só o dono do pedido ou o admin). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await isAdmin(req);
  const email = admin ? null : await currentBuyer(req);
  if (!admin && !email) return NextResponse.json({ error: "login" }, { status: 401 });
  const row = (await sql`SELECT email, file_key, file_name FROM file_requests WHERE id = ${id} AND status = 'sent'`)[0];
  if (!row || !row.file_key || (!admin && row.email !== email)) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  return NextResponse.redirect(await signedDownload(String(row.file_key), String(row.file_name || "musica.mp3")), 302);
}
