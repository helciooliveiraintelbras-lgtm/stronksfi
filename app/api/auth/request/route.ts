import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "crypto";
import { sql, ensureSchema, normEmail, isEmail } from "@/lib/db";
import { hashCode } from "@/lib/auth";
import { sendCode } from "@/lib/email";
import { legacyCandidates, claimLegacy } from "@/lib/legacy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = normEmail(body.email);
  if (!isEmail(email)) return NextResponse.json({ error: "Digite um e-mail válido." }, { status: 400 });
  await ensureSchema();

  let buyer = (await sql`SELECT status FROM buyers WHERE email = ${email}`)[0];
  if (!buyer && (await legacyCandidates(email)).length) {
    // Comprador de antes do site: confirma com o final do celular da compra.
    const phone4 = String(body.phone4 ?? "").replace(/\D/g, "");
    if (phone4.length !== 4) {
      return NextResponse.json({ needPhone: true, error: "Para confirmar sua compra, digite os 4 últimos números do celular usado na compra." }, { status: 409 });
    }
    const r = await claimLegacy(email, phone4);
    if (r === "limit") return NextResponse.json({ needPhone: true, error: "Muitas tentativas hoje. Tente amanhã ou fale com o suporte." }, { status: 429 });
    if (r === "wrong") return NextResponse.json({ needPhone: true, error: "Os números não conferem com a compra. Confira o celular usado no pagamento." }, { status: 400 });
    buyer = (await sql`SELECT status FROM buyers WHERE email = ${email}`)[0];
  }
  if (!buyer) {
    return NextResponse.json(
      { error: "Não encontramos uma compra aprovada com esse e-mail. Use o mesmo e-mail da compra no Kirvano." },
      { status: 404 },
    );
  }
  if (buyer.status !== "active") {
    return NextResponse.json({ error: "O acesso deste e-mail está bloqueado. Fale com o suporte." }, { status: 403 });
  }

  const last = (await sql`SELECT created_at FROM login_codes WHERE email = ${email}`)[0];
  if (last && Date.now() - new Date(last.created_at).getTime() < 60_000) {
    return NextResponse.json({ error: "Já enviamos um código. Espere 1 minuto para pedir outro." }, { status: 429 });
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await sql`INSERT INTO login_codes (email, code_hash, expires_at, attempts, created_at)
    VALUES (${email}, ${hashCode(email, code)}, now() + interval '10 minutes', 0, now())
    ON CONFLICT (email) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, created_at = now()`;
  try {
    await sendCode(email, code);
  } catch (e) {
    console.error(e);
    await sql`DELETE FROM login_codes WHERE email = ${email}`;
    return NextResponse.json({ error: "Não consegui enviar o e-mail agora. Tente de novo em instantes." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
