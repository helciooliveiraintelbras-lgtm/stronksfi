import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, cookieOpts, safeEqual, signToken, isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return NextResponse.json({ admin: await isAdmin(req) });
}

export async function POST(req: NextRequest) {
  const { password } = await req.json().catch(() => ({}));
  const expected = process.env.ADMIN_PASSWORD || "";
  await new Promise((r) => setTimeout(r, 400)); // freia tentativas em série
  if (!expected || !safeEqual(String(password ?? ""), expected)) {
    return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  const seconds = 12 * 3600;
  res.cookies.set(ADMIN_COOKIE, await signToken("admin", "admin", seconds), cookieOpts(seconds));
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", cookieOpts(0));
  return res;
}
