import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { currentBuyer, isAdmin } from "@/lib/auth";
import { signedDownload } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentBuyer(req)) && !(await isAdmin(req))) return NextResponse.json({ error: "login" }, { status: 401 });
  const { id } = await params;
  const row = (await sql`SELECT file_key, file_name FROM downloads WHERE id = ${id}`)[0];
  if (!row) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  return NextResponse.redirect(await signedDownload(String(row.file_key), String(row.file_name)), 302);
}
