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
  const demoPath = resolve(process.cwd(), "db/002-demo-data.sql");
  if (!existsSync(seedPath) || !existsSync(migrationPath) || !existsSync(demoPath)) {
    throw new Error("Arquivos de inicialização do banco não encontrados em db/.");
  }
  await db.file(seedPath);
  await db.file(migrationPath);
  await db.file(demoPath);
  // Fill missing starter photos on existing databases without replacing admin uploads.
  await db`UPDATE produto_config SET imagem = CASE
      WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Margherita' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=900&q=80'
      WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Calabresa' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=900&q=80'
      WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Portuguesa' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=900&q=80'
      WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Quatro Queijos' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=900&q=80'
      WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Burrata & Tomate' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?auto=format&fit=crop&w=900&q=80'
      WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Defumada' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=80'
      WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Fungos & Trufa' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=900&q=80'
      ELSE imagem END
    WHERE imagem IS NULL`;
  await db`CREATE TABLE IF NOT EXISTS app_initial_seed (id SMALLINT PRIMARY KEY CHECK (id = 1))`;
  const firstRun = await db`INSERT INTO app_initial_seed (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING id`;
  if (!firstRun.length) return;

  await db`INSERT INTO adicionais (nome, preco, disponivel)
    SELECT dados.nome, dados.preco, TRUE FROM (VALUES
      ('Borda de Catupiry', 9.00::numeric), ('Borda de Cheddar', 8.00::numeric), ('Azeitonas extras', 3.00::numeric)
    ) AS dados(nome, preco)
    WHERE NOT EXISTS (SELECT 1 FROM adicionais existente WHERE existente.nome = dados.nome)`;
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
