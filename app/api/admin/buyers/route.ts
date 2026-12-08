import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema, normEmail, isEmail } from "@/lib/db";
import { isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deny = () => NextResponse.json({ error: "admin" }, { status: 401 });

export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const buyers = await sql`SELECT email, status, source, note, last_login, created_at FROM buyers ORDER BY created_at DESC`;
  const events = await sql`SELECT event, email, result, created_at FROM kirvano_events ORDER BY id DESC LIMIT 20`;
  return NextResponse.json({ buyers, events });
}

/** { email, action: "add" | "block" | "unblock" | "delete" } */
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const { email: raw, action } = await req.json().catch(() => ({}));
  const email = normEmail(raw);
  if (!isEmail(email)) return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  if (action === "add" || action === "unblock") {
    await sql`INSERT INTO buyers (email, status, source) VALUES (${email}, 'active', 'manual')
      ON CONFLICT (email) DO UPDATE SET status = 'active', note = '', updated_at = now()`;
  } else if (action === "block") {
    await sql`UPDATE buyers SET status = 'blocked', updated_at = now() WHERE email = ${email}`;
    await sql`DELETE FROM login_codes WHERE email = ${email}`;
  } else if (action === "delete") {
    await sql`DELETE FROM buyers WHERE email = ${email}`;
    await sql`DELETE FROM login_codes WHERE email = ${email}`;
  } else {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
