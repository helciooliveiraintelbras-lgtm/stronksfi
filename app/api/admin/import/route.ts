import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema, normEmail, isEmail } from "@/lib/db";
import { isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_PAID = /cancelad|recusad|reembols|estornad|chargeback|pendente|expirad|aguardando|refused|canceled|refunded|pending|expired/i;

/**
 * Importa o CSV de vendas exportado do Kirvano (ou uma lista de e-mails, um por linha).
 * Linhas com situação de venda não paga são ignoradas. Não reativa e-mails bloqueados.
 */
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return NextResponse.json({ error: "admin" }, { status: 401 });
  await ensureSchema();
  const { text } = await req.json().catch(() => ({}));
  const lines = String(text ?? "").split(/\r?\n/).slice(0, 20000);
  const found = new Set<string>();
  let skipped = 0;
  for (const line of lines) {
    const m = line.match(/[^\s,;"'<>]+@[^\s,;"'<>]+\.[^\s,;"'<>]+/g);
    if (!m) continue;
    if (NOT_PAID.test(line)) { skipped++; continue; }
    for (const e of m) { const n = normEmail(e); if (isEmail(n)) found.add(n); }
  }
  let added = 0;
  for (const email of found) {
    const r = await sql`INSERT INTO buyers (email, status, source) VALUES (${email}, 'active', 'import')
      ON CONFLICT (email) DO NOTHING RETURNING email`;
    if (r.length) added++;
  }
  return NextResponse.json({ ok: true, found: found.size, added, already: found.size - added, skipped });
}
