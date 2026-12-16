import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { currentBuyer, isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aviso de músicas novas que está no ar (some sozinho quando vence). */
export async function GET(req: NextRequest) {
  if (!(await currentBuyer(req)) && !(await isAdmin(req))) return NextResponse.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const n = (await sql`SELECT id, text, track_ids, created_at FROM notices WHERE expires_at > now() ORDER BY created_at DESC LIMIT 1`)[0];
  if (!n) return NextResponse.json({ notice: null }, { headers: { "Cache-Control": "no-store" } });
  let ids: string[] = n.track_ids || [];
  if (!ids.length) {
    // aviso sem a lista guardada: procura no texto do aviso o nome das músicas
    const norm = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const txt = " " + norm(n.text) + " ";
    const all = await sql`SELECT id, title, added FROM tracks ORDER BY added DESC`;
    // nomes inteiros que aparecem no aviso; fica com os mais completos (evita "Solidão" ganhar de "Frio da solidão") e, no empate, os mais recentes
    const exact = all.map((t) => ({ id: String(t.id), k: norm(t.title), added: Number(t.added) }))
      .filter((t) => t.k.length >= 4 && txt.includes(" " + t.k + " "));
    const covered = (t: { k: string }) => exact.some((o) => o.k !== t.k && o.k.includes(t.k));
    ids = exact.filter((t) => !covered(t)).sort((a, b) => b.k.length - a.k.length || b.added - a.added).slice(0, 10).map((t) => t.id);
    if (!ids.length) {
      // nome parecido: a maior parte das palavras do título aparece no aviso
      const words = new Set(norm(n.text).split(" ").filter((w) => w.length >= 3));
      const scored = all.map((t) => {
        const ws = norm(t.title).split(" ").filter((w) => w.length >= 3);
        const hit = ws.filter((w) => words.has(w)).length;
        return { id: String(t.id), hit, score: ws.length ? hit / ws.length : 0 };
      }).filter((x) => x.hit >= 2 && x.score >= 0.5).sort((a, b) => b.score - a.score || b.hit - a.hit);
      if (scored.length) { const best = scored[0].score; ids = scored.filter((x) => x.score >= best - 0.1).slice(0, 10).map((x) => x.id); }
    }
    if (!ids.length) {
      // nenhum nome no texto: músicas subidas nos 7 dias antes do aviso
      const from = new Date(n.created_at).getTime() - 7 * 86400e3;
      ids = (await sql`SELECT id FROM tracks WHERE added > ${from} ORDER BY added DESC LIMIT 50`).map((r) => String(r.id));
    }
  }
  return NextResponse.json({ notice: { id: String(n.id), text: n.text, ids } }, { headers: { "Cache-Control": "no-store" } });
}
