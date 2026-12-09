import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { sql, ensureSchema } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CHECKOUT = "https://pay.kirvano.com/d1f06672-d730-42a4-a4b9-29debb3d6fb9";
const BOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|headless/i;

/** Link curto stronksfi.com.br/comprar: conta o clique e leva ao checkout do Kirvano. */
export async function GET(req: NextRequest) {
  const ua = req.headers.get("user-agent") || "";
  if (!BOT.test(ua)) {
    const src = (req.nextUrl.searchParams.get("src") || "link-comprar").replace(/[^\w.\-]/g, "").slice(0, 60).toLowerCase();
    try {
      await ensureSchema();
      await sql`INSERT INTO page_events (kind, page, visitor, source, device)
        VALUES ('click', 'comprar', ${"l-" + randomBytes(6).toString("hex")}, ${src}, ${/Mobi|Android|iPhone/i.test(ua) ? "celular" : "computador"})`;
    } catch { /* não segura o comprador por causa da contagem */ }
  }
  return NextResponse.redirect(CHECKOUT, 302);
}
