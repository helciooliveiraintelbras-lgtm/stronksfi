import { sql } from "./db";

/**
 * Vendas aprovadas de antes do site (dados mascarados do Kirvano).
 * O comprador antigo entra sozinho: e-mail que bate com a máscara
 * (1ª letra, tamanho e domínio) + 4 últimos dígitos do celular da compra.
 */
type Sale = { code: string; mask: string; phone4: string };

/** Lista em JSON na variável de ambiente LEGACY_SALES (fica fora do código). */
function legacy(): Sale[] {
  try { const v = JSON.parse(process.env.LEGACY_SALES || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}

function fits(email: string, mask: string) {
  const [ml, md] = mask.toLowerCase().split("@");
  const [el, ed] = email.split("@");
  return !!el && ed === md && el.length === ml.length && el[0] === ml[0];
}

export async function legacyCandidates(email: string): Promise<Sale[]> {
  const sales = legacy().filter((s) => fits(email, s.mask));
  if (!sales.length) return [];
  await sql`CREATE TABLE IF NOT EXISTS legacy_claims (code text PRIMARY KEY, email text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`;
  const taken = new Set((await sql`SELECT code FROM legacy_claims`).map((r) => r.code));
  return sales.filter((s) => !taken.has(s.code));
}

/** Tenta liberar o e-mail por uma venda antiga. true se liberou. */
export async function claimLegacy(email: string, phone4: string): Promise<"ok" | "wrong" | "limit"> {
  await sql`CREATE TABLE IF NOT EXISTS legacy_attempts (email text PRIMARY KEY, n int NOT NULL DEFAULT 0, day date NOT NULL DEFAULT current_date)`;
  const row = (await sql`INSERT INTO legacy_attempts (email, n, day) VALUES (${email}, 1, current_date)
    ON CONFLICT (email) DO UPDATE SET n = CASE WHEN legacy_attempts.day = current_date THEN legacy_attempts.n + 1 ELSE 1 END, day = current_date
    RETURNING n`)[0];
  if (Number(row.n) > 5) return "limit";
  const sale = (await legacyCandidates(email)).find((s) => s.phone4 === phone4);
  if (!sale) return "wrong";
  const claimed = await sql`INSERT INTO legacy_claims (code, email) VALUES (${sale.code}, ${email}) ON CONFLICT (code) DO NOTHING RETURNING code`;
  if (!claimed.length) return "wrong";
  await sql`INSERT INTO buyers (email, status, source, note) VALUES (${email}, 'active', 'legacy', ${sale.code})
    ON CONFLICT (email) DO NOTHING`;
  return "ok";
}
