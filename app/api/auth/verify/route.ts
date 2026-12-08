import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema, normEmail } from "@/lib/db";
import { hashCode, safeEqual, signToken, SESSION_COOKIE, SESSION_DAYS, cookieOpts } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = normEmail(body.email);
  const code = String(body.code ?? "").replace(/\D/g, "");
  if (!email || code.length !== 6) return NextResponse.json({ error: "Digite o código de 6 números." }, { status: 400 });
  await ensureSchema();

  const row = (await sql`SELECT code_hash, expires_at, attempts FROM login_codes WHERE email = ${email}`)[0];
  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "Código expirado. Peça um novo." }, { status: 400 });
  }
  if (row.attempts >= 5) {
    await sql`DELETE FROM login_codes WHERE email = ${email}`;
    return NextResponse.json({ error: "Muitas tentativas. Peça um novo código." }, { status: 429 });
  }
  if (!safeEqual(row.code_hash, hashCode(email, code))) {
    await sql`UPDATE login_codes SET attempts = attempts + 1 WHERE email = ${email}`;
    return NextResponse.json({ error: "Código incorreto." }, { status: 400 });
  }

  const buyer = (await sql`SELECT status FROM buyers WHERE email = ${email}`)[0];
  if (buyer?.status !== "active") return NextResponse.json({ error: "Acesso bloqueado." }, { status: 403 });

  await sql`DELETE FROM login_codes WHERE email = ${email}`;
  await sql`UPDATE buyers SET last_login = now() WHERE email = ${email}`;
  const res = NextResponse.json({ ok: true });
  const seconds = SESSION_DAYS * 86400;
  res.cookies.set(SESSION_COOKIE, await signToken(email, "buyer", seconds), cookieOpts(seconds));
  return res;
}
