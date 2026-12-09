import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { isAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Visitas, cliques em comprar e vendas aprovadas da página de vendas, por período (dias no fuso de São Paulo). */
export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return NextResponse.json({ error: "admin" }, { status: 401 });
  await ensureSchema();
  const days = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 7));
  // começo do dia em São Paulo (UTC-3, sem horário de verão), recuando days-1 dias
  const BR = 3 * 3600e3, DAY = 86400e3;
  const since = new Date(Math.floor((Date.now() - BR) / DAY) * DAY - (days - 1) * DAY + BR).toISOString();
  const [tot] = await sql`SELECT
      count(*) FILTER (WHERE kind='view')::int AS views,
      count(DISTINCT visitor) FILTER (WHERE kind='view')::int AS visitors,
      count(*) FILTER (WHERE kind='click')::int AS clicks,
      count(DISTINCT visitor) FILTER (WHERE kind='click')::int AS clickers
    FROM page_events WHERE created_at >= ${since}::timestamptz`;
  const [sales] = await sql`SELECT count(*)::int AS n FROM kirvano_events
    WHERE event='SALE_APPROVED' AND created_at >= ${since}::timestamptz`;
  const byDay = await sql`SELECT to_char(created_at AT TIME ZONE 'America/Sao_Paulo','DD/MM') AS d,
      date_trunc('day', created_at AT TIME ZONE 'America/Sao_Paulo') AS k,
      count(DISTINCT visitor) FILTER (WHERE kind='view')::int AS visitors,
      count(DISTINCT visitor) FILTER (WHERE kind='click')::int AS clickers
    FROM page_events WHERE created_at >= ${since}::timestamptz GROUP BY 1,2 ORDER BY 2 DESC`;
  const bySource = await sql`SELECT COALESCE(NULLIF(source,''),'direto') AS s,
      count(DISTINCT visitor) FILTER (WHERE kind='view')::int AS visitors,
      count(DISTINCT visitor) FILTER (WHERE kind='click')::int AS clickers
    FROM page_events WHERE created_at >= ${since}::timestamptz GROUP BY 1 ORDER BY 2 DESC LIMIT 12`;
  const byDevice = await sql`SELECT device AS s, count(DISTINCT visitor)::int AS visitors
    FROM page_events WHERE kind='view' AND created_at >= ${since}::timestamptz GROUP BY 1 ORDER BY 2 DESC`;
  return NextResponse.json({ days, ...tot, sales: sales.n, byDay: byDay.map(({ d, visitors, clickers }) => ({ d, visitors, clickers })), bySource, byDevice });
}
