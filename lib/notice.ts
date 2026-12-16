import { sql } from "@/lib/db";

/** Descobre quais músicas um aviso anuncia: pelo nome no texto; senão, as subidas nos 7 dias antes do aviso. */
export async function matchNoticeTracks(text: string, createdAtMs: number): Promise<string[]> {
  const n = { text, created_at: createdAtMs };
  let ids: string[] = [];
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

  return ids;
}
