import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS = new Set(["view", "click"]);
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse|monitor/i;
const clip = (v: unknown, n: number) => String(v ?? "").replace(/[^\w.\-:/ ]/g, "").slice(0, n);

/** Registra uma visita ou um clique em "comprar" na página de vendas. Sem IP e sem dado pessoal. */
export async function POST(req: NextRequest) {
  const ua = req.headers.get("user-agent") || "";
  if (BOT.test(ua)) return new NextResponse(null, { status: 204 });
  let b: Record<string, unknown> = {};
  try { b = JSON.parse(await req.text()); } catch { return new NextResponse(null, { status: 204 }); }
  const kind = String(b.kind || "");
  if (!KINDS.has(kind)) return new NextResponse(null, { status: 204 });
  const visitor = clip(b.v, 40);
  if (!visitor) return new NextResponse(null, { status: 204 });
  await ensureSchema();
  await sql`INSERT INTO page_events (kind, page, visitor, source, device)
    VALUES (${kind}, ${clip(b.page, 40)}, ${visitor}, ${clip(b.src, 60).toLowerCase()}, ${/Mobi|Android|iPhone/i.test(ua) ? "celular" : "computador"})`;
  return new NextResponse(null, { status: 204 });
}
