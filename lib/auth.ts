import { SignJWT, jwtVerify } from "jose";
import { createHash, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import { sql, ensureSchema } from "./db";

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET ausente ou curto (mínimo 32 caracteres)");
  return new TextEncoder().encode(s);
};

export const SESSION_COOKIE = "sf_session";
export const ADMIN_COOKIE = "sf_admin";
export const SESSION_DAYS = 30;

export async function signToken(sub: string, typ: "buyer" | "admin", seconds: number) {
  return new SignJWT({ typ })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + seconds)
    .sign(secret());
}

async function readToken(token: string | undefined, typ: "buyer" | "admin") {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (payload.typ !== typ || !payload.sub) return null;
    return payload.sub;
  } catch {
    return null;
  }
}

/** E-mail do comprador logado e ainda ativo, ou null. */
export async function currentBuyer(req: NextRequest): Promise<string | null> {
  const email = await readToken(req.cookies.get(SESSION_COOKIE)?.value, "buyer");
  if (!email) return null;
  await ensureSchema();
  const rows = await sql`SELECT status FROM buyers WHERE email = ${email}`;
  return rows[0]?.status === "active" ? email : null;
}

export async function isAdmin(req: NextRequest): Promise<boolean> {
  return (await readToken(req.cookies.get(ADMIN_COOKIE)?.value, "admin")) === "admin";
}

export function hashCode(email: string, code: string) {
  return createHash("sha256").update(`${email}:${code}:${process.env.AUTH_SECRET}`).digest("hex");
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});
