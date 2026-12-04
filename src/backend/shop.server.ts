import { sql } from "./db.server";
import { priceItem, productGroup, type CartItem, type ShopCategory, type ShopData, type ShopExtra, type ShopHours, type ShopProduct, type ShopSettings, type ShopSize } from "@/features/menu/shop-types";
import { randomBytes } from "node:crypto";
import { checkPickupTime, describePickup, firstPickupTime, storeStatus } from "@/features/menu/store-hours";
import { matchOwnedOrders } from "./my-orders";

type ProductRow = { id: string; name: string; description: string; image_data_url: string | null; category_id: number; category_name: string; is_pizza: boolean; available: boolean; active: boolean };
type PriceRow = { product_id: string; id: string; name: string; price: number; max_flavors: number };
type CategoryRow = { id: number; name: string };
type ExtraRow = { id: number; name: string; price: number; available: boolean };
type SettingsRow = { preparation_minutes: number; pickup_starts_at: string | null; paused: boolean; timezone: string };
type HoursRow = { weekday: number; enabled: boolean; opens_at: string | null; closes_at: string | null };

export async function loadShop(includeInactive = false): Promise<ShopData> {
  const schema = await sql()`SELECT to_regclass('public.produto_config') IS NOT NULL
    AND to_regclass('public.configuracao_loja') IS NOT NULL
    AND to_regclass('public.horarios_loja') IS NOT NULL
    AND to_regclass('public.pedidos_retirada') IS NOT NULL AS ready` as unknown as { ready: boolean }[];
  const migrated = Boolean(schema[0]?.ready);
  const imageColumn = migrated && Boolean((await sql()`SELECT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
      AND table_name = 'produto_config' AND column_name = 'imagem'
  ) AS ready` as unknown as { ready: boolean }[])[0]?.ready);
  const productsQuery = migrated
    ? imageColumn ? sql()`SELECT p.id::text AS id, p.nome AS name, COALESCE(p.descricao, '') AS description,
                 pc.imagem AS image_data_url,
                 c.id AS category_id, c.nome AS category_name, p.eh_pizza AS is_pizza,
                 p.disponivel AS available, COALESCE(pc.visivel, TRUE) AS active
          FROM produtos p JOIN categorias c ON c.id = p.categoria_id
          LEFT JOIN produto_config pc ON pc.produto_id = p.id
          WHERE c.ativa ORDER BY c.ordem, p.id`
      : sql()`SELECT p.id::text AS id, p.nome AS name, COALESCE(p.descricao, '') AS description,
                 NULL::text AS image_data_url,
                 c.id AS category_id, c.nome AS category_name, p.eh_pizza AS is_pizza,
                 p.disponivel AS available, COALESCE(pc.visivel, TRUE) AS active
          FROM produtos p JOIN categorias c ON c.id = p.categoria_id
          LEFT JOIN produto_config pc ON pc.produto_id = p.id
          WHERE c.ativa ORDER BY c.ordem, p.id`
    : sql()`SELECT p.id::text AS id, p.nome AS name, COALESCE(p.descricao, '') AS description,
                 NULL::text AS image_data_url,
                 c.id AS category_id, c.nome AS category_name, p.eh_pizza AS is_pizza,
                 p.disponivel AS available, p.disponivel AS active
          FROM produtos p JOIN categorias c ON c.id = p.categoria_id
          WHERE c.ativa ORDER BY c.ordem, p.id`;
  const [productRows, priceRows, categoryRows, extraRows, settingsRows, hoursRows] = await Promise.all([
    productsQuery,
    sql()`SELECT pp.produto_id::text AS product_id, t.id::text AS id, t.nome AS name,
                 pp.preco::float8 AS price, t.max_sabores AS max_flavors
          FROM produto_precos pp JOIN tamanhos t ON t.id = pp.tamanho_id
          ORDER BY t.id`,
    sql()`SELECT id, nome AS name FROM categorias WHERE ativa ORDER BY ordem, id`,
    sql()`SELECT id, nome AS name, preco::float8 AS price, disponivel AS available FROM adicionais ORDER BY id`,
    migrated ? sql()`SELECT preparo_minutos AS preparation_minutes, retirada_inicio::text AS pickup_starts_at,
                 pausa_manual AS paused, fuso_horario AS timezone FROM configuracao_loja WHERE id = 1`
      : Promise.resolve([]),
    migrated ? sql()`SELECT dia_semana AS weekday, ativo AS enabled, abre::text AS opens_at,
                 fecha::text AS closes_at FROM horarios_loja ORDER BY dia_semana`
      : Promise.resolve([]),
  ]);

  const prices = new Map<string, ShopSize[]>();
  for (const row of priceRows as PriceRow[]) {
    const list = prices.get(row.product_id) ?? [];
    list.push({ id: row.id, name: row.name, price: row.price, maxFlavors: row.max_flavors });
    prices.set(row.product_id, list);
  }
  const products: ShopProduct[] = (productRows as ProductRow[])
    .filter((row) => includeInactive || row.active)
    .map((row) => ({
      id: row.id, name: row.name, description: row.description, imageDataUrl: row.image_data_url,
      categoryId: row.category_id, categoryName: row.category_name,
      group: productGroup(row.category_name, row.is_pizza), isPizza: row.is_pizza,
      available: row.available, active: row.active, sizes: prices.get(row.id) ?? [],
    }));
  const categories: ShopCategory[] = (categoryRows as CategoryRow[]).map((row) => ({
    id: row.id, name: row.name, group: productGroup(row.name, row.name !== "Bebidas"),
  }));
  const extras: ShopExtra[] = (extraRows as ExtraRow[]).map((row) => ({
    id: row.id, name: row.name, price: row.price, available: row.available,
  }));
  const row = (settingsRows as SettingsRow[])[0];
  const settings: ShopSettings = {
    preparationMinutes: row?.preparation_minutes ?? 40,
    pickupStartsAt: row?.pickup_starts_at ?? null,
    paused: row?.paused ?? false,
    timezone: row?.timezone ?? "America/Sao_Paulo",
    hours: (hoursRows as HoursRow[]).map((hour): ShopHours => ({
      weekday: hour.weekday, enabled: hour.enabled, opensAt: hour.opens_at, closesAt: hour.closes_at,
    })),
  };
  return { products, categories, extras, settings };
}

export type ProductInput = {
  id?: string | undefined; name: string; description: string; categoryId: number;
  isPizza: boolean; available: boolean; imageDataUrl: string | null; prices: { sizeId: string; price: number }[];
};

export async function saveProduct(input: ProductInput): Promise<void> {
  const category = await sql()`SELECT id FROM categorias WHERE id = ${input.categoryId} AND ativa` as unknown as { id: number }[];
  if (!category.length) throw new Error("Categoria inválida.");
  let id = input.id;
  if (id) {
    const updated = await sql()`UPDATE produtos SET nome = ${input.name}, descricao = ${input.description},
      categoria_id = ${input.categoryId}, eh_pizza = ${input.isPizza}, disponivel = ${input.available}
      WHERE id = ${id}::bigint RETURNING id` as unknown as { id: number }[];
    if (!updated.length) throw new Error("Produto não encontrado.");
  } else {
    const inserted = await sql()`INSERT INTO produtos (nome, descricao, categoria_id, eh_pizza, disponivel)
      VALUES (${input.name}, ${input.description}, ${input.categoryId}, ${input.isPizza}, ${input.available}) RETURNING id::text AS id` as unknown as { id: string }[];
    id = String(inserted[0]?.id);
  }
  await sql()`INSERT INTO produto_config (produto_id, visivel, imagem) VALUES (${id}::bigint, TRUE, ${input.imageDataUrl})
    ON CONFLICT (produto_id) DO UPDATE SET visivel = TRUE, imagem = EXCLUDED.imagem`;
  for (const price of input.prices) {
    await sql()`INSERT INTO produto_precos (produto_id, tamanho_id, preco)
      VALUES (${id}::bigint, ${price.sizeId}::int, ${price.price}::numeric)
      ON CONFLICT (produto_id, tamanho_id) DO UPDATE SET preco = EXCLUDED.preco`;
  }
  const kept = input.prices.map((price) => Number(price.sizeId));
  const current = await sql()`SELECT tamanho_id AS id FROM produto_precos WHERE produto_id = ${id}::bigint`;
  for (const row of current as { id: number }[]) {
    if (!kept.includes(row.id)) await sql()`DELETE FROM produto_precos WHERE produto_id = ${id}::bigint AND tamanho_id = ${row.id}`;
  }
}

export async function setProductAvailability(id: string, available: boolean) {
  await sql()`UPDATE produtos SET disponivel = ${available} WHERE id = ${id}::bigint`;
}

export async function archiveProduct(id: string) {
  await sql()`INSERT INTO produto_config (produto_id, visivel) VALUES (${id}::bigint, FALSE)
    ON CONFLICT (produto_id) DO UPDATE SET visivel = FALSE`;
}

export async function saveSettings(settings: ShopSettings) {
  await sql()`UPDATE configuracao_loja SET preparo_minutos = ${settings.preparationMinutes},
    retirada_inicio = ${settings.pickupStartsAt}::time, pausa_manual = ${settings.paused},
    atualizado_em = now() WHERE id = 1`;
  for (const hour of settings.hours) {
    await sql()`UPDATE horarios_loja SET ativo = ${hour.enabled}, abre = ${hour.opensAt}::time,
      fecha = ${hour.closesAt}::time WHERE dia_semana = ${hour.weekday}`;
  }
}

export async function saveExtra(input: { id?: number | undefined; name: string; price: number; available: boolean }) {
  if (input.id) {
    await sql()`UPDATE adicionais SET nome = ${input.name}, preco = ${input.price}::numeric,
      disponivel = ${input.available} WHERE id = ${input.id}`;
  } else {
    await sql()`INSERT INTO adicionais (nome, preco, disponivel)
      VALUES (${input.name}, ${input.price}::numeric, ${input.available})`;
  }
}

export type PickupOrder = {
  id: string; name: string; phone: string; pickupAt: string | null; pickupType: "quanto_antes" | "agendado";
  payment: "pix" | "cartao_credito" | "cartao_debito" | "dinheiro";
  items: ReturnType<typeof priceItem>[]; total: number;
  status: "recebido" | "confirmado" | "em_preparo" | "pronto" | "concluido" | "cancelado";
  createdAt: string;
};

// Pedidos antigos foram gravados com os itens como texto JSON dentro do jsonb; o CASE lê os dois formatos.
export async function listOrders(): Promise<PickupOrder[]> {
  const schema = await sql()`SELECT to_regclass('public.pedidos_retirada') IS NOT NULL AS ready` as unknown as { ready: boolean }[];
  if (!schema[0]?.ready) return [];
  const rows = await sql()`SELECT id::text, cliente_nome AS name, cliente_telefone AS phone,
    retirada_em::text AS "pickupAt", retirada_tipo AS "pickupType", pagamento AS payment,
    CASE WHEN jsonb_typeof(itens) = 'string' THEN (itens #>> '{}')::jsonb ELSE itens END AS items, total::float8 AS total, status, criado_em::text AS "createdAt"
    FROM pedidos_retirada ORDER BY criado_em DESC LIMIT 100`;
  return rows as PickupOrder[];
}

export async function updateOrderStatus(id: string, expected: PickupOrder["status"], next: PickupOrder["status"]) {
  const allowed: Record<PickupOrder["status"], PickupOrder["status"][]> = {
    recebido: ["confirmado", "cancelado"], confirmado: ["em_preparo", "cancelado"],
    em_preparo: ["pronto", "cancelado"], pronto: ["concluido", "cancelado"],
    concluido: [], cancelado: [],
  };
  if (!allowed[expected].includes(next)) throw new Error("Mudança de status inválida.");
  const updated = await sql()`UPDATE pedidos_retirada SET status = ${next}, atualizado_em = now()
    WHERE id = ${id}::bigint AND status = ${expected} RETURNING id` as unknown as { id: number }[];
  if (!updated.length) throw new Error("O pedido mudou. Atualize a lista.");
}

export async function createPickupOrder(input: {
  name: string; phone: string; pickupType: "quanto_antes" | "agendado";
  pickupAt?: string | undefined; payment: PickupOrder["payment"]; items: CartItem[];
}) {
  const shop = await loadShop();
  const status = storeStatus(shop.settings);
  if (!status.configured || shop.settings.paused) throw new Error("A loja não está recebendo pedidos no momento.");
  let pickupAt: Date | null = null;
  if (input.pickupType === "quanto_antes") {
    // RF10: o preparo precisa terminar antes de a loja fechar; o horário calculado fica gravado.
    const first = firstPickupTime(shop.settings);
    if (!status.open || !first?.sameShift) {
      throw new Error(first ? `Não dá mais tempo de preparar hoje. Agende a retirada: o primeiro horário é ${describePickup(first.at, shop.settings)}.`
        : "A loja está fechada. Escolha um horário agendado.");
    }
    pickupAt = first.at;
  } else {
    pickupAt = new Date(input.pickupAt ?? "");
    const check = checkPickupTime(shop.settings, pickupAt);
    if (check.status === "indisponivel") throw new Error(check.message);
  }
  const priced = input.items.map((item) => priceItem(item, shop));
  if (!priced.length || priced.length > 20 || priced.some((item) => !item)) throw new Error("Revise os itens do pedido.");
  const items = priced.filter((item) => item !== null);
  const total = Number(items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2));
  const code = randomBytes(16).toString("hex");
  const rows = await sql()`INSERT INTO pedidos_retirada
    (cliente_nome, cliente_telefone, retirada_em, retirada_tipo, pagamento, itens, subtotal, total, codigo_acesso)
    VALUES (${input.name}, ${input.phone}, ${pickupAt?.toISOString() ?? null}::timestamptz,
      ${input.pickupType}, ${input.payment}::tipo_pagamento, ${JSON.stringify(items)}::text::jsonb,
      ${total}::numeric, ${total}::numeric, ${code}) RETURNING id::text AS id` as unknown as { id: string }[];
  return { id: String(rows[0]?.id), total, code };
}

export type MyOrder = Omit<PickupOrder, "name" | "phone">;

/** Pedidos do próprio cliente: só os que têm número E código secreto conferindo. Nunca devolve telefone. */
export async function listMyOrders(requested: { id: string; code: string }[]): Promise<MyOrder[]> {
  const ids = [...new Set(requested.map((entry) => entry.id))].filter((id) => /^\d+$/.test(id));
  if (!ids.length) return [];
  const rows = await sql()`SELECT id::text, codigo_acesso AS code, to_json(retirada_em) #>> '{}' AS "pickupAt",
    retirada_tipo AS "pickupType", pagamento AS payment, CASE WHEN jsonb_typeof(itens) = 'string' THEN (itens #>> '{}')::jsonb ELSE itens END AS items, total::float8 AS total,
    status, to_json(criado_em) #>> '{}' AS "createdAt"
    FROM pedidos_retirada WHERE id = ANY(${ids}::bigint[]) ORDER BY criado_em DESC` as unknown as (MyOrder & { code: string | null })[];
  return matchOwnedOrders(rows, requested).map(({ code: _code, ...order }) => order);
}
