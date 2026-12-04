import postgres from "postgres";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Server-only connection. Keep DATABASE_URL out of client bundles.
let client: ReturnType<typeof postgres> | undefined;
let initialization: Promise<void> | undefined;

function connection() {
  if (client) return client;
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL não configurada. Crie o arquivo .env a partir de .env.example.");
  client = postgres(url, { max: 10, idle_timeout: 20, connect_timeout: 10 });
  return client;
}

async function initializeDatabase() {
  const db = connection();
  const ready = await db`SELECT to_regclass('public.produtos') IS NOT NULL AS ready` as { ready: boolean }[];
  if (!ready[0]?.ready) {
    const schemaPath = resolve(process.cwd(), "db/schema.sql");
    if (!existsSync(schemaPath)) throw new Error("Banco sem esquema e arquivo db/schema.sql não encontrado.");
    await db.file(schemaPath);
  }

  const seedPath = resolve(process.cwd(), "db/seed.sql");
  const migrationPath = resolve(process.cwd(), "db/001-cardapio-e-retirada.sql");
  if (!existsSync(seedPath) || !existsSync(migrationPath)) {
    throw new Error("Arquivos de inicialização do banco não encontrados em db/.");
  }
  await db.file(seedPath);
  await db.file(migrationPath);
  await db`CREATE TABLE IF NOT EXISTS app_initial_seed (id SMALLINT PRIMARY KEY CHECK (id = 1))`;
  const firstRun = await db`INSERT INTO app_initial_seed (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING id`;
  if (!firstRun.length) return;

  // Adicionais e preços vêm do cardápio real em db/seed.sql (não há bordas no cardápio).
  await db`UPDATE horarios_loja SET ativo = TRUE, abre = '18:00', fecha = '23:00'
    WHERE dia_semana BETWEEN 0 AND 6 AND ativo = FALSE`;
}

export function sql() {
  const db = connection();
  return async (strings: TemplateStringsArray, ...values: any[]) => {
    initialization ??= initializeDatabase();
    await initialization;
    return db(strings, ...values);
  };
}
