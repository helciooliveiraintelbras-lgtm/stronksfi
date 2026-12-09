import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { signedGet } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const key = (await sql`SELECT image_key FROM promos WHERE id = ${id}`)[0]?.image_key;
  if (!key) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  const res = NextResponse.redirect(await signedGet(String(key)), 302);
  res.headers.set("Cache-Control", "public, max-age=3000");
  return res;
}
