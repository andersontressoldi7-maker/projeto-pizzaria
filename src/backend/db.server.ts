import { neon } from "@neondatabase/serverless";
import postgres from "postgres";

// Este arquivo só roda no servidor (".server.ts"): a connection string nunca vai para o navegador.
let client: ReturnType<typeof neon> | ReturnType<typeof postgres> | undefined;

export function sql() {
  if (!client) {
    const url = process.env["DATABASE_URL"];
    if (!url) throw new Error("DATABASE_URL não configurada. Crie o arquivo .env (veja .env.example).");
    const host = new URL(url).hostname;
    client = host.endsWith(".neon.tech") ? neon(url) : postgres(url);
  }
  return client;
}
