import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema, normEmail, isEmail } from "@/lib/db";
import { safeEqual } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Webhook do Kirvano (Integrações › Webhook). O Kirvano manda o segredo no
 * cabeçalho Security-Token. SALE_APPROVED libera o e-mail; SALE_REFUNDED e
 * SALE_CHARGEBACK bloqueiam. PIX cancelado/expirado não muda nada.
 */
export async function POST(req: NextRequest) {
  const expected = process.env.KIRVANO_WEBHOOK_TOKEN || "";
  const got = req.headers.get("security-token") || "";
  if (!expected || !safeEqual(got, expected)) return NextResponse.json({ error: "token" }, { status: 401 });

  const body: any = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "json" }, { status: 400 });
  await ensureSchema();

  const event = String(body.event || body.type || "").toUpperCase();
  const status = String(body.status || body.sale?.status || "").toUpperCase();
  const email = normEmail(body.customer?.email ?? body.buyer?.email ?? body.client?.email ?? body.email);

  // Filtro opcional por produto (parte do nome), para webhooks com vários produtos.
  const filter = (process.env.KIRVANO_PRODUCT_FILTER || "").toLowerCase();
  const names = JSON.stringify(body.products ?? body.product ?? body.items ?? "").toLowerCase();
  const productOk = !filter || names.includes(filter);

  let result = "ignorado";
  if (!isEmail(email)) result = "sem e-mail";
  else if (!productOk) result = "outro produto";
  else if (event === "SALE_APPROVED" || (!event && status === "APPROVED")) {
    // Não reativa quem o admin bloqueou à mão.
    await sql`INSERT INTO buyers (email, status, source) VALUES (${email}, 'active', 'kirvano')
      ON CONFLICT (email) DO UPDATE SET status = CASE WHEN buyers.status = 'blocked' THEN 'blocked' ELSE 'active' END, updated_at = now()`;
    result = "liberado";
  } else if (event === "SALE_REFUNDED" || event === "SALE_CHARGEBACK") {
    await sql`UPDATE buyers SET status = 'revoked', note = ${event}, updated_at = now() WHERE email = ${email}`;
    result = "cortado";
  }

  await sql`INSERT INTO kirvano_events (event, email, result, payload) VALUES (${event || status}, ${email}, ${result}, ${JSON.stringify(body)})`;
  return NextResponse.json({ ok: true, result });
}
