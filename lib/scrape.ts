/** Lê nome, preço e foto de um anúncio a partir do link (Open Graph, JSON-LD e metatags). Melhor esforço. */
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function safeHost(u: URL) {
  const h = u.hostname.toLowerCase();
  return u.protocol === "https:" && h.includes(".") && !/^(localhost|.*\.local|.*\.internal)$/.test(h) && !/^[\d.]+$/.test(h) && !h.includes(":");
}

async function get(url: string, accept: string, max: number) {
  let cur = new URL(url);
  for (let hop = 0; hop < 6; hop++) {
    if (!safeHost(cur)) throw new Error("link inválido");
    const r = await fetch(cur, { redirect: "manual", headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "pt-BR,pt;q=0.9" }, signal: AbortSignal.timeout(8000) });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) { cur = new URL(loc, cur); continue; }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length > max) throw new Error("arquivo grande demais");
    return { buf, type: r.headers.get("content-type") || "", final: cur.toString() };
  }
  throw new Error("redirecionamentos demais");
}

const dec = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).trim();

function meta(html: string, names: string[]) {
  for (const n of names) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${n}["'][^>]*content=["']([^"']+)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["']${n}["']`, "i");
    const m = re1.exec(html) || re2.exec(html);
    if (m) return dec(m[1]);
  }
  return "";
}

function fromJsonLd(html: string) {
  const out: { name?: string; image?: string; price?: string; currency?: string; crumb?: string } = {};
  const blocks = html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || [];
  const visit = (o: any): void => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach(visit);
    const t = [].concat(o["@type"] || []).join(" ");
    if (/BreadcrumbList/i.test(t) && Array.isArray(o.itemListElement) && !out.crumb) {
      const names = o.itemListElement.map((x: any) => x?.name || x?.item?.name).filter(Boolean);
      out.crumb = names.slice(0, 3).join(" > ");
    }
    if (/Product/i.test(t)) {
      if (typeof o.category === "string" && !out.crumb) out.crumb = o.category;
      out.name ||= o.name;
      const img = Array.isArray(o.image) ? o.image[0] : o.image;
      out.image ||= typeof img === "string" ? img : img?.url;
      const off = Array.isArray(o.offers) ? o.offers[0] : o.offers;
      const p = off?.price ?? off?.lowPrice;
      if (p != null && !out.price) { out.price = String(p); out.currency = off?.priceCurrency; }
    }
    if (o["@graph"]) visit(o["@graph"]);
  };
  for (const b of blocks) { try { visit(JSON.parse(b.replace(/^<script[^>]*>|<\/script>$/gi, ""))); } catch {} }
  return out;
}

function fmtPrice(p: string, cur?: string) {
  const n = Number(String(p).replace(/[^\d.,]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  if (!isFinite(n) || n <= 0) return "";
  if (cur && cur !== "BRL") return `${cur} ${n.toFixed(2)}`;
  return "R$ " + n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export type Scraped = { title: string; price: string; image: string; final: string; crumb: string };

export async function scrapeProduct(url: string): Promise<Scraped> {
  const { buf, final } = await get(url, "text/html,application/xhtml+xml", 4_000_000);
  const html = new TextDecoder("utf-8").decode(buf).slice(0, 2_000_000);
  const ld = fromJsonLd(html);
  let title = ld.name || meta(html, ["og:title", "twitter:title"]) || dec((/<title[^>]*>([^<]+)<\/title>/i.exec(html) || [])[1] || "");
  title = title.replace(/\s*[|\-–]\s*(Mercado Livre|MercadoLivre|Amazon\.com\.br|Shopee Brasil|Magazine Luiza|Magalu|AliExpress).*$/i, "").replace(/^Amazon\.com\.br\s*:\s*/i, "").trim();
  title = cleanTitle(title);
  const rawPrice = ld.price || meta(html, ["product:price:amount", "og:price:amount", "price"]);
  const price = rawPrice ? fmtPrice(rawPrice, ld.currency || meta(html, ["product:price:currency", "og:price:currency"]) || "BRL") : "";
  let image = ld.image || meta(html, ["og:image:secure_url", "og:image", "twitter:image"]);
  try { image = image ? new URL(image, final).toString() : ""; } catch { image = ""; }
  return { title, price, image, final, crumb: ld.crumb || "" };
}

/** Baixa a foto do anúncio (até 3 MB) para guardar no R2. */
export async function fetchImage(url: string) {
  const { buf, type } = await get(url, "image/avif,image/webp,image/png,image/jpeg,*/*", 3_000_000);
  const t = type.split(";")[0].trim().toLowerCase();
  const ext = ({ "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[t];
  if (!ext) throw new Error("formato de imagem não aceito");
  return { buf, type: t === "image/jpg" ? "image/jpeg" : t, ext };
}

/** Tira chamadas como "Dê uma olhada em" que algumas lojas colocam no título. */
export function cleanTitle(t: string) {
  return String(t || "").replace(/^\s*(d[êe] uma olhada (em|no|na)|confira( (o|a|este|esta))?|veja( (o|a))?|olha (s[óo] )?(isso|esse|essa)\s*:?)\s+/i, "").replace(/\s*(no|na) (Mercado Livre|Shopee|Amazon|Magalu)\s*!?$/i, "").trim().slice(0, 120);
}
/** Garante o "R$" em preços digitados só com número. */
export function cleanPrice(p: string) {
  const v = String(p || "").trim().slice(0, 40);
  return /^\d/.test(v) ? "R$ " + v : v;
}

const CATS: [string, RegExp][] = [
  ["Áudio", /\b(fone|headset|headphone|earbud|airdots|caixa de som|caixinha|soundbar|subwoofer|alto[- ]?falante|amplificador|microfone|jbl|bluetooth speaker)\b/i],
  ["Carro", /\b(carro|veicular|automotiv|autom[óo]vel|moto|volante|painel|retrovisor|pneu|som automotivo|transmissor fm|aromatizante)\b/i],
  ["Celular e acessórios", /\b(celular|smartphone|iphone|galaxy|xiaomi|redmi|carregador|cabo usb|cabo tipo|power ?bank|capinha|capa para|pel[íi]cula|suporte)\b/i],
  ["Informática", /\b(notebook|teclado|mouse|monitor|pendrive|ssd|hd externo|webcam|roteador)\b/i],
  ["Casa e cozinha", /\b(caneca|x[íi]cara|copo|garrafa|t[ée]rmica|panela|cozinha|lumin[áa]ria|abajur|decora|almofada|toalha|len[çc]ol)\b/i],
  ["Moda", /\b(camiseta|camisa|bon[ée]|t[êe]nis|bermuda|cal[çc]a|jaqueta|moletom|vestido|rel[óo]gio|[óo]culos|bolsa|mochila|carteira)\b/i],
  ["Beleza e cuidados", /\b(perfume|shampoo|creme|maquiagem|barbeador|secador|chapinha|skincare)\b/i],
  ["Fitness", /\b(academia|halter|whey|creatina|treino|corrida|bicicleta|yoga)\b/i],
];
/** Categoria curta para a loja: pelo nome do produto; senão pelo caminho da loja (breadcrumb). */
export function guessCategory(title: string, crumb = "") {
  for (const [c, re] of CATS) if (re.test(title)) return c;
  for (const [c, re] of CATS) if (re.test(crumb)) return c;
  const last = crumb.split(">").map((x) => x.trim()).filter(Boolean)[0];
  return last && last.length <= 24 && !/^(home|in[íi]cio|mercado livre|amazon)/i.test(last) ? last : "Outros";
}
