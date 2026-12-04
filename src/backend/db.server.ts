import postgres from "postgres";
import schemaSql from "../../db/schema.sql?raw";
import seedSql from "../../db/seed.sql?raw";
import menuAndPickupSql from "../../db/001-cardapio-e-retirada.sql?raw";
import demoSql from "../../db/002-demo-data.sql?raw";

// Server-only connection. Keep DATABASE_URL out of client bundles.
let client: ReturnType<typeof postgres> | undefined;
let initialization: Promise<void> | undefined;

function databaseTarget(url: string) {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname,
      port: parsed.port || "5432",
      database: decodeURIComponent(parsed.pathname.replace(/^\//, "")) || "(padrão)",
    };
  } catch {
    return { host: "(URL inválida)", port: "(indisponível)", database: "(indisponível)" };
  }
}

function connection() {
  if (client) return client;
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL não configurada. Crie o arquivo .env a partir de .env.example.");
  // Vercel runs serverless instances; keep each warm instance to one database
  // connection so parallel instances do not exhaust Aiven's connection limit.
  client = postgres(url, { max: process.env["VERCEL"] ? 1 : 10, idle_timeout: 20, connect_timeout: 10 });
  return client;
}

async function initializeDatabase() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL não configurada. Crie o arquivo .env a partir de .env.example.");
  const target = databaseTarget(url);
  let phase = "conexão";
  console.info("[db:init] iniciando", target);
  try {
    const db = connection();
    await db.begin(async (tx) => {
    // A Vercel can start several function instances at once. Serialize the
    // one-time schema/seed setup across all of them, not just within a process.
    phase = "bloqueio de inicialização";
    await tx`SELECT pg_advisory_xact_lock(728194, 1)`;
    phase = "verificação do schema";
    const ready = await tx`SELECT to_regclass('public.produtos') IS NOT NULL AS ready` as { ready: boolean }[];
    if (!ready[0]?.ready) {
      phase = "criação do schema";
      await tx.unsafe(schemaSql).simple();
    }

    // The schema runs only once. The seed and migrations are safe to re-run.
    phase = "carga inicial do cardápio";
    await tx.unsafe(seedSql).simple();
    phase = "migração de cardápio e retirada";
    await tx.unsafe(menuAndPickupSql).simple();

    // Primeira inicialização: abre a loja das 18h às 23h todos os dias
    // (sem horário configurado o checkout não aceita pedidos). Depois, a Administração manda.
    phase = "horário inicial da loja";
    await tx`CREATE TABLE IF NOT EXISTS app_initial_seed (id SMALLINT PRIMARY KEY CHECK (id = 1))`;
    const firstRun = await tx`INSERT INTO app_initial_seed (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING id`;
    if (firstRun.length) {
      await tx`UPDATE horarios_loja SET ativo = TRUE, abre = '18:00', fecha = '23:00'
        WHERE dia_semana BETWEEN 0 AND 6 AND ativo = FALSE`;
    }

    // Dados de demonstração (pedidos falsos e fotos de exemplo) só quando pedidos
    // explicitamente: no banco da loja de verdade eles apareceriam para clientes e no admin.
    if (process.env["DEMO_DATA"] === "true") {
      phase = "carga de demonstração";
      await tx.unsafe(demoSql).simple();
      phase = "atualização das imagens";
      await tx`UPDATE produto_config SET imagem = CASE
        WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Margherita' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=900&q=80'
        WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Calabresa' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=900&q=80'
        WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Portuguesa' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=900&q=80'
        WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Quatro Queijos' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=900&q=80'
        WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Burrata & Tomate' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?auto=format&fit=crop&w=900&q=80'
        WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Defumada' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=80'
        WHEN produto_id = (SELECT id FROM produtos WHERE nome = 'Fungos & Trufa' ORDER BY id LIMIT 1) THEN 'https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=900&q=80'
        ELSE imagem END
      WHERE imagem IS NULL`;
    }
    });
    console.info("[db:init] concluída", target);
  } catch (error) {
    const detail = error as { name?: string; code?: string; severity?: string };
    console.error("[db:init] falhou", {
      ...target,
      phase,
      errorName: detail?.name ?? "Error",
      errorCode: detail?.code ?? "(sem código)",
      severity: detail?.severity ?? "(indisponível)",
    });
    throw error;
  }
}

export function sql() {
  return async (strings: TemplateStringsArray, ...values: any[]) => {
    initialization ??= initializeDatabase();
    await initialization;
    return connection()(strings, ...values);
  };
}
