import { neon } from "@neondatabase/serverless";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

let client: ReturnType<typeof neon> | null = null;
/** Consulta ao Neon (conecta só na primeira chamada, nunca no build). */
export function sql(strings: TemplateStringsArray, ...values: unknown[]): Promise<Record<string, any>[]> {
  if (!client) client = neon(env("DATABASE_URL"));
  return client(strings, ...values) as Promise<Record<string, any>[]>;
}

let ready: Promise<void> | null = null;

/** Cria as tabelas na primeira chamada (idempotente). */
export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS buyers (
        email text PRIMARY KEY,
        status text NOT NULL DEFAULT 'active',
        source text NOT NULL DEFAULT 'manual',
        note text NOT NULL DEFAULT '',
        last_login timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`ALTER TABLE buyers ADD COLUMN IF NOT EXISTS notified_at timestamptz`;
      await sql`CREATE TABLE IF NOT EXISTS login_codes (
        email text PRIMARY KEY,
        code_hash text NOT NULL,
        expires_at timestamptz NOT NULL,
        attempts int NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS tracks (
        id text PRIMARY KEY,
        title text NOT NULL,
        artist text NOT NULL DEFAULT '',
        color text NOT NULL DEFAULT '#e0892b',
        pos int NOT NULL DEFAULT 0,
        added bigint NOT NULL,
        song_key text NOT NULL,
        cover_key text NOT NULL DEFAULT ''
      )`;
      await sql`ALTER TABLE tracks ADD COLUMN IF NOT EXISTS preview boolean NOT NULL DEFAULT false`;
      await sql`CREATE TABLE IF NOT EXISTS notices (
        id bigserial PRIMARY KEY,
        text text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL
      )`;
      await sql`ALTER TABLE notices ADD COLUMN IF NOT EXISTS track_ids text[] NOT NULL DEFAULT '{}'`;
      await sql`CREATE TABLE IF NOT EXISTS file_requests (
        id bigserial PRIMARY KEY,
        email text NOT NULL,
        track_id text NOT NULL DEFAULT '',
        track_title text NOT NULL DEFAULT '',
        note text NOT NULL DEFAULT '',
        status text NOT NULL DEFAULT 'pending',
        file_key text NOT NULL DEFAULT '',
        file_name text NOT NULL DEFAULT '',
        reply text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        answered_at timestamptz
      )`;
      await sql`CREATE TABLE IF NOT EXISTS downloads (
        id bigserial PRIMARY KEY,
        title text NOT NULL,
        file_key text NOT NULL,
        file_name text NOT NULL,
        size bigint NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS promos (
        id text PRIMARY KEY,
        title text NOT NULL,
        price text NOT NULL DEFAULT '',
        url text NOT NULL,
        image_key text NOT NULL DEFAULT '',
        active boolean NOT NULL DEFAULT true,
        pos int NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`ALTER TABLE promos ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT ''`;
      await sql`CREATE TABLE IF NOT EXISTS promo_events (
        id bigserial PRIMARY KEY,
        promo_id text NOT NULL,
        kind text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS page_events (
        id bigserial PRIMARY KEY,
        kind text NOT NULL,
        page text NOT NULL DEFAULT '',
        visitor text NOT NULL DEFAULT '',
        source text NOT NULL DEFAULT '',
        device text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`CREATE INDEX IF NOT EXISTS page_events_time ON page_events (created_at)`;
      await sql`CREATE TABLE IF NOT EXISTS kirvano_events (
        id serial PRIMARY KEY,
        event text,
        email text,
        result text,
        payload jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      )`;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

export const normEmail = (e: unknown) => String(e ?? "").trim().toLowerCase();
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
