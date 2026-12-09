import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { sendWelcomeBatch } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Quantos compradores ativos ainda não receberam o aviso do novo endereço. */
export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return NextResponse.json({ error: "admin" }, { status: 401 });
  await ensureSchema();
  const r = await sql`SELECT
    count(*) FILTER (WHERE notified_at IS NULL)::int AS pending,
    count(*) FILTER (WHERE notified_at IS NOT NULL)::int AS sent
    FROM buyers WHERE status = 'active' AND source <> 'kirvano'`;
  return NextResponse.json(r[0]);
}

/** Envia o aviso para quem ainda não recebeu (até 100 por clique). Nunca reenvia para quem já recebeu. */
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return NextResponse.json({ error: "admin" }, { status: 401 });
  await ensureSchema();
  const rows = await sql`SELECT email FROM buyers WHERE status = 'active' AND source <> 'kirvano' AND notified_at IS NULL ORDER BY created_at LIMIT 100`;
  const emails = rows.map((x) => String(x.email));
  if (!emails.length) return NextResponse.json({ ok: true, sent: 0 });
  try {
    await sendWelcomeBatch(emails);
  } catch (e) {
    return NextResponse.json({ error: String((e as Error).message).slice(0, 300) }, { status: 502 });
  }
  await sql`UPDATE buyers SET notified_at = now() WHERE email = ANY(${emails}::text[])`;
  return NextResponse.json({ ok: true, sent: emails.length });
}
