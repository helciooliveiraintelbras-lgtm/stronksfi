import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { sql, ensureSchema } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { removeObject, putObject } from "@/lib/r2";
import { scrapeProduct, fetchImage, cleanTitle, cleanPrice, guessCategory } from "@/lib/scrape";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deny = () => NextResponse.json({ error: "admin" }, { status: 401 });
const okKey = (k: unknown) => typeof k === "string" && /^covers\/[0-9]+-[0-9a-f]{8}\.(jpg|png|webp)$/.test(k);
function okUrl(u: unknown): string | null {
  try { const x = new URL(String(u)); return x.protocol === "https:" ? x.toString().slice(0, 1000) : null; } catch { return null; }
}

/** Indicações com vistas e cliques dos últimos 30 dias. */
export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const promos = await sql`SELECT p.id, p.title, p.price, p.url, p.image_key, p.active, p.pos, p.category,
      count(e.*) FILTER (WHERE e.kind='view')::int AS views,
      count(e.*) FILTER (WHERE e.kind='click')::int AS clicks
    FROM promos p LEFT JOIN promo_events e ON e.promo_id = p.id AND e.created_at > now() - interval '30 days'
    GROUP BY p.id ORDER BY p.pos, p.created_at`;
  return NextResponse.json({ promos });
}

export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const b = await req.json().catch(() => ({}));
  const url = okUrl(b.url);
  if (!url) return NextResponse.json({ error: "Cole um link que comece com https://" }, { status: 400 });
  if (b.imageKey && !okKey(b.imageKey)) return NextResponse.json({ error: "Imagem inválida." }, { status: 400 });
  let title = String(b.title || "").trim().slice(0, 120);
  let price = String(b.price || "").trim().slice(0, 40);
  let imageKey = String(b.imageKey || "");
  let crumb = "";
  // Sem nome ou sem foto: tenta ler do próprio anúncio.
  if (!title || !imageKey || !price) {
    try {
      const s = await scrapeProduct(url);
      title ||= s.title;
      price ||= s.price;
      crumb = s.crumb;
      if (!imageKey && s.image) {
        try {
          const img = await fetchImage(s.image);
          imageKey = `covers/${Date.now()}-${randomBytes(4).toString("hex")}.${img.ext}`;
          await putObject(imageKey, img.buf, img.type);
        } catch { imageKey = ""; }
      }
    } catch { /* site bloqueou a leitura */ }
  }
  if (!title) return NextResponse.json({ error: "Não consegui ler esse anúncio automaticamente (o site bloqueou). Abra \"Preencher à mão\" e digite o nome do produto.", manual: true }, { status: 422 });
  const id = `${Date.now()}-${randomBytes(3).toString("hex")}`;
  const n = Number((await sql`SELECT count(*)::int AS n FROM promos`)[0].n);
  title = cleanTitle(title);
  price = cleanPrice(price);
  const category = String(b.category || "").trim().slice(0, 40) || guessCategory(title, crumb);
  await sql`INSERT INTO promos (id, title, price, url, image_key, pos, category)
    VALUES (${id}, ${title}, ${price}, ${url}, ${imageKey}, ${n}, ${category})`;
  return NextResponse.json({ ok: true, id, title, price, category, image: !!imageKey });
}

/** { order:[ids] } para reordenar, ou { id, active } / { id, title, price, url } para editar. */
export async function PATCH(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  await ensureSchema();
  const b = await req.json().catch(() => ({}));
  if (Array.isArray(b.order)) {
    const ids = b.order.map((x: unknown) => String(x)).slice(0, 500);
    await sql`UPDATE promos SET pos = o.ord - 1 FROM unnest(${ids}::text[]) WITH ORDINALITY AS o(id, ord) WHERE promos.id = o.id`;
    return NextResponse.json({ ok: true });
  }
  const id = String(b.id || "");
  if (typeof b.category === "string") await sql`UPDATE promos SET category = ${b.category.trim().slice(0, 40)} WHERE id = ${id}`;
  if (typeof b.active === "boolean") await sql`UPDATE promos SET active = ${b.active} WHERE id = ${id}`;
  if (b.title !== undefined || b.url !== undefined) {
    const url = okUrl(b.url);
    const title = String(b.title || "").trim().slice(0, 120);
    if (!title || !url) return NextResponse.json({ error: "Preencha o nome e um link que comece com https://" }, { status: 400 });
    await sql`UPDATE promos SET title = ${cleanTitle(title)}, url = ${url}, price = ${cleanPrice(String(b.price || ""))} WHERE id = ${id}`;
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdmin(req))) return deny();
  const id = req.nextUrl.searchParams.get("id") || "";
  const row = (await sql`DELETE FROM promos WHERE id = ${id} RETURNING image_key`)[0];
  await sql`DELETE FROM promo_events WHERE promo_id = ${id}`;
  if (row?.image_key) await removeObject(row.image_key).catch(() => {});
  return NextResponse.json({ ok: true });
}
