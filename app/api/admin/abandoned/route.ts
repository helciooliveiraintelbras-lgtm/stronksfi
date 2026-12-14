import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema, normEmail, isEmail } from "@/lib/db";
import { isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deny = () => NextResponse.json({ error: "admin" }, { status: 401 });

/** Eventos do Kirvano que indicam alguém que começou a compra e não pagou. */
const QUIT = ["ABANDONED_CART", "PIX_GENERATED", "PIX_EXPIRED", "SALE_REFUSED", "BANK_SLIP_GENERATED", "BANK_SLIP_EXPIRED", "PICPAY_GENERATED", "PICPAY_EXPIRED", "NUPAY_GENERATED", "NUPAY_EXPIRED"];

async function ensureContacts() {
  await sql`CREATE TABLE IF NOT EXISTS abandoned_contacts (
    email text PRIMARY KEY,
    contacted_at timestamptz NOT NULL DEFAULT now()
  )`;
}

/**
 * Desistentes dos últimos N dias: quem gerou carrinho abandonado, Pix/boleto
 * não pago ou compra recusada e ainda não tem compra aprovada nem acesso ativo.
 * Uma linha por e-mail, com o último evento.
 */
export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  await ensureContacts();
  const days = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 30));
  const since = new Date(Date.now() - days * 86400e3).toISOString();
  const rows = await sql`
    WITH q AS (
      SELECT DISTINCT ON (e.email) e.email, e.event, e.created_at, e.payload
      FROM kirvano_events e
      WHERE e.event = ANY(${QUIT}) AND e.email <> '' AND e.created_at >= ${since}::timestamptz
      ORDER BY e.email, e.created_at DESC
    )
    SELECT q.email, q.event, q.created_at,
      COALESCE(q.payload->'customer'->>'name', q.payload->'buyer'->>'name', q.payload->'client'->>'name', '') AS name,
      COALESCE(q.payload->'customer'->>'phone_number', q.payload->'customer'->>'phone', q.payload->'customer'->>'cellphone',
               q.payload->'buyer'->>'phone', q.payload->'client'->>'phone', '') AS phone,
      COALESCE(q.payload->>'checkout_url', q.payload->'checkout'->>'url', '') AS checkout_url,
      COALESCE(q.payload->>'payment_method', q.payload->'payment'->>'method', '') AS method,
      c.contacted_at,
      (SELECT count(*)::int FROM kirvano_events x WHERE x.email = q.email AND x.event = ANY(${QUIT}) AND x.created_at >= ${since}::timestamptz) AS attempts
    FROM q
    LEFT JOIN abandoned_contacts c ON c.email = q.email
    WHERE NOT EXISTS (SELECT 1 FROM kirvano_events a WHERE a.email = q.email AND a.event = 'SALE_APPROVED')
      AND NOT EXISTS (SELECT 1 FROM buyers b WHERE b.email = q.email AND b.status = 'active')
    ORDER BY q.created_at DESC
    LIMIT 300`;
  const [rec] = await sql`
    SELECT count(DISTINCT e.email)::int AS n FROM kirvano_events e
    WHERE e.event = ANY(${QUIT}) AND e.created_at >= ${since}::timestamptz
      AND EXISTS (SELECT 1 FROM kirvano_events a WHERE a.email = e.email AND a.event = 'SALE_APPROVED' AND a.created_at > e.created_at)`;
  return NextResponse.json({ days, list: rows, recovered: rec.n });
}

/** { email, contacted: boolean } marca ou desmarca "já chamei". */
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  await ensureContacts();
  const { email: raw, contacted } = await req.json().catch(() => ({}));
  const email = normEmail(raw);
  if (!isEmail(email)) return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  if (contacted) {
    await sql`INSERT INTO abandoned_contacts (email) VALUES (${email}) ON CONFLICT (email) DO UPDATE SET contacted_at = now()`;
  } else {
    await sql`DELETE FROM abandoned_contacts WHERE email = ${email}`;
  }
  return NextResponse.json({ ok: true });
}
