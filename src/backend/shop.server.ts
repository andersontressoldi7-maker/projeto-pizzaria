import { sql } from "./db.server";
import { priceItem, productGroup, type CartItem, type ShopCategory, type ShopData, type ShopException, type ShopExtra, type ShopHours, type ShopProduct, type ShopSettings, type ShopSize } from "@/features/menu/shop-types";
import { randomBytes } from "node:crypto";
import { checkPickupTime, describePickup, firstPickupTime, storeStatus } from "@/features/menu/store-hours";
import { matchOwnedOrders } from "./my-orders";

type ProductRow = { id: string; name: string; description: string; image_data_url: string | null; category_id: number; category_name: string; is_pizza: boolean; available: boolean; active: boolean; unavailable_from: string | null; unavailable_until: string | null };
type PriceRow = { product_id: string; id: string; name: string; price: number; max_flavors: number };
type CategoryRow = { id: number; name: string; order: number; active: boolean };
type ExtraRow = { id: number; name: string; price: number; available: boolean };
type SettingsRow = { preparation_minutes: number; pickup_starts_at: string | null; paused: boolean; timezone: string };
type HoursRow = { weekday: number; enabled: boolean; opens_at: string | null; closes_at: string | null; pause_starts_at: string | null; pause_ends_at: string | null };
type ExceptionRow = { date: string; enabled: boolean; opens_at: string | null; closes_at: string | null; pause_starts_at: string | null; pause_ends_at: string | null; note: string | null };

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
                 (p.disponivel AND NOT (COALESCE(pc.indisponivel_de <= now(), FALSE) AND COALESCE(pc.indisponivel_ate > now(), FALSE))) AS available,
                 COALESCE(pc.visivel, TRUE) AS active, pc.indisponivel_de::text AS unavailable_from,
                 pc.indisponivel_ate::text AS unavailable_until
          FROM produtos p JOIN categorias c ON c.id = p.categoria_id
          LEFT JOIN produto_config pc ON pc.produto_id = p.id
          WHERE c.ativa ORDER BY c.ordem, p.id`
      : sql()`SELECT p.id::text AS id, p.nome AS name, COALESCE(p.descricao, '') AS description,
                 NULL::text AS image_data_url,
                 c.id AS category_id, c.nome AS category_name, p.eh_pizza AS is_pizza,
                 (p.disponivel AND NOT (COALESCE(pc.indisponivel_de <= now(), FALSE) AND COALESCE(pc.indisponivel_ate > now(), FALSE))) AS available,
                 COALESCE(pc.visivel, TRUE) AS active, pc.indisponivel_de::text AS unavailable_from,
                 pc.indisponivel_ate::text AS unavailable_until
          FROM produtos p JOIN categorias c ON c.id = p.categoria_id
          LEFT JOIN produto_config pc ON pc.produto_id = p.id
          WHERE c.ativa ORDER BY c.ordem, p.id`
    : sql()`SELECT p.id::text AS id, p.nome AS name, COALESCE(p.descricao, '') AS description,
                 NULL::text AS image_data_url,
                 c.id AS category_id, c.nome AS category_name, p.eh_pizza AS is_pizza,
                 p.disponivel AS available, p.disponivel AS active, NULL::text AS unavailable_from, NULL::text AS unavailable_until
          FROM produtos p JOIN categorias c ON c.id = p.categoria_id
          WHERE c.ativa ORDER BY c.ordem, p.id`;
  const [productRows, priceRows, categoryRows, extraRows, settingsRows, hoursRows, exceptionRows] = await Promise.all([
    productsQuery,
    sql()`SELECT pp.produto_id::text AS product_id, t.id::text AS id, t.nome AS name,
                 pp.preco::float8 AS price, t.max_sabores AS max_flavors
          FROM produto_precos pp JOIN tamanhos t ON t.id = pp.tamanho_id
          ORDER BY t.id`,
    includeInactive
      ? sql()`SELECT id, nome AS name, ordem AS "order", ativa AS active FROM categorias ORDER BY ordem, id`
      : sql()`SELECT id, nome AS name, ordem AS "order", ativa AS active FROM categorias WHERE ativa ORDER BY ordem, id`,
    sql()`SELECT id, nome AS name, preco::float8 AS price, disponivel AS available FROM adicionais ORDER BY id`,
    migrated ? sql()`SELECT preparo_minutos AS preparation_minutes, retirada_inicio::text AS pickup_starts_at,
                 pausa_manual AS paused, fuso_horario AS timezone FROM configuracao_loja WHERE id = 1`
      : Promise.resolve([]),
    migrated ? sql()`SELECT dia_semana AS weekday, ativo AS enabled, abre::text AS opens_at,
                 fecha::text AS closes_at, pausa_inicio::text AS pause_starts_at, pausa_fim::text AS pause_ends_at FROM horarios_loja ORDER BY dia_semana`
      : Promise.resolve([]),
    migrated ? sql()`SELECT data::text AS date, aberto AS enabled, abre::text AS opens_at,
                 fecha::text AS closes_at, pausa_inicio::text AS pause_starts_at,
                 pausa_fim::text AS pause_ends_at, COALESCE(observacao, '') AS note
          FROM horarios_excepcionais ORDER BY data`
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
      available: row.available, unavailableFrom: row.unavailable_from, unavailableUntil: row.unavailable_until,
      active: row.active, sizes: prices.get(row.id) ?? [],
    }));
  const categories: ShopCategory[] = (categoryRows as CategoryRow[]).map((row) => ({
    id: row.id, name: row.name, group: productGroup(row.name, row.name !== "Bebidas"), order: row.order, active: row.active,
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
      pauseStartsAt: hour.pause_starts_at, pauseEndsAt: hour.pause_ends_at,
    })),
    exceptions: (exceptionRows as ExceptionRow[]).map((entry): ShopException => ({
      date: entry.date, enabled: entry.enabled, opensAt: entry.opens_at, closesAt: entry.closes_at,
      pauseStartsAt: entry.pause_starts_at, pauseEndsAt: entry.pause_ends_at, note: entry.note ?? "",
    })),
  };
  return { products, categories, extras, settings };
}

export async function saveCategory(input: { id?: number | undefined; name: string; order: number }) {
  if (input.id) {
    const updated = await sql()`UPDATE categorias SET nome = ${input.name}, ordem = ${input.order}, ativa = TRUE
      WHERE id = ${input.id} RETURNING id`;
    if (!updated.length) throw new Error("Categoria não encontrada.");
  } else {
    await sql()`INSERT INTO categorias (nome, ordem, ativa) VALUES (${input.name}, ${input.order}, TRUE)`;
  }
}

export async function archiveCategory(id: number) {
  const products = await sql()`SELECT EXISTS (SELECT 1 FROM produtos p LEFT JOIN produto_config pc ON pc.produto_id = p.id
    WHERE p.categoria_id = ${id} AND COALESCE(pc.visivel, TRUE)) AS has_products` as unknown as { has_products: boolean }[];
  if (products[0]?.has_products) throw new Error("Mova ou retire os produtos desta categoria antes de desativá-la.");
  const updated = await sql()`UPDATE categorias SET ativa = FALSE WHERE id = ${id} RETURNING id`;
  if (!updated.length) throw new Error("Categoria não encontrada.");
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

export async function setTemporaryProductAvailability(id: string, from: string | null, until: string | null) {
  if ((from && !until) || (!from && until)) throw new Error("Informe o início e o fim do período de indisponibilidade.");
  if (from && until && new Date(from).getTime() >= new Date(until).getTime()) throw new Error("O fim do período deve ser posterior ao início.");
  await sql()`INSERT INTO produto_config (produto_id, indisponivel_de, indisponivel_ate)
    VALUES (${id}::bigint, ${from}::timestamptz, ${until}::timestamptz)
    ON CONFLICT (produto_id) DO UPDATE SET indisponivel_de = EXCLUDED.indisponivel_de,
      indisponivel_ate = EXCLUDED.indisponivel_ate`;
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
      fecha = ${hour.closesAt}::time, pausa_inicio = ${hour.pauseStartsAt ?? null}::time,
      pausa_fim = ${hour.pauseEndsAt ?? null}::time WHERE dia_semana = ${hour.weekday}`;
  }
  for (const exception of settings.exceptions ?? []) {
    await sql()`INSERT INTO horarios_excepcionais (data, aberto, abre, fecha, pausa_inicio, pausa_fim, observacao)
      VALUES (${exception.date}::date, ${exception.enabled}, ${exception.opensAt}::time, ${exception.closesAt}::time,
        ${exception.pauseStartsAt}::time, ${exception.pauseEndsAt}::time, ${exception.note})
      ON CONFLICT (data) DO UPDATE SET aberto = EXCLUDED.aberto, abre = EXCLUDED.abre, fecha = EXCLUDED.fecha,
        pausa_inicio = EXCLUDED.pausa_inicio, pausa_fim = EXCLUDED.pausa_fim, observacao = EXCLUDED.observacao`;
  }
  const keep = (settings.exceptions ?? []).map((exception) => exception.date);
  if (keep.length) await sql()`DELETE FROM horarios_excepcionais WHERE NOT (data = ANY(${keep}::date[]))`;
  else await sql()`DELETE FROM horarios_excepcionais`;
}

export async function deleteShopException(date: string) {
  await sql()`DELETE FROM horarios_excepcionais WHERE data = ${date}::date`;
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

export async function loadOrderReport(from: string, to: string) {
  const range = await sql()`SELECT
    COUNT(*)::int AS orders,
    COUNT(*) FILTER (WHERE status NOT IN ('concluido', 'cancelado'))::int AS in_progress,
    COUNT(*) FILTER (WHERE status = 'concluido')::int AS completed,
    COUNT(*) FILTER (WHERE status = 'cancelado')::int AS cancelled,
    COALESCE(SUM(total) FILTER (WHERE status = 'concluido'), 0)::float8 AS revenue,
    COALESCE(AVG(total) FILTER (WHERE status = 'concluido'), 0)::float8 AS average_ticket
    FROM pedidos_retirada
    WHERE (criado_em AT TIME ZONE 'America/Sao_Paulo')::date >= ${from}::date
      AND (criado_em AT TIME ZONE 'America/Sao_Paulo')::date <= ${to}::date` as unknown as { orders: number; in_progress: number; completed: number; cancelled: number; revenue: number; average_ticket: number }[];
  const daily = await sql()`SELECT (criado_em AT TIME ZONE 'America/Sao_Paulo')::date::text AS date,
      COUNT(*)::int AS orders, COALESCE(SUM(total) FILTER (WHERE status = 'concluido'), 0)::float8 AS revenue
    FROM pedidos_retirada
    WHERE (criado_em AT TIME ZONE 'America/Sao_Paulo')::date >= ${from}::date
      AND (criado_em AT TIME ZONE 'America/Sao_Paulo')::date <= ${to}::date
    GROUP BY 1 ORDER BY 1` as unknown as { date: string; orders: number; revenue: number }[];
  const payments = await sql()`SELECT pagamento AS payment, COUNT(*)::int AS orders,
      COALESCE(SUM(total) FILTER (WHERE status = 'concluido'), 0)::float8 AS revenue
    FROM pedidos_retirada
    WHERE (criado_em AT TIME ZONE 'America/Sao_Paulo')::date >= ${from}::date
      AND (criado_em AT TIME ZONE 'America/Sao_Paulo')::date <= ${to}::date
    GROUP BY pagamento ORDER BY orders DESC` as unknown as { payment: string; orders: number; revenue: number }[];
  const products = await sql()`SELECT flavor_value.flavor AS name, SUM(COALESCE((item_line.item->>'quantity')::int, 1))::int AS quantity
    FROM pedidos_retirada p
    CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(p.itens) WHEN 'array' THEN p.itens WHEN 'string' THEN (p.itens #>> '{}')::jsonb ELSE '[]'::jsonb END) AS item_line(item)
    CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(item_line.item->'flavors', '[]'::jsonb)) AS flavor_value(flavor)
    WHERE p.status <> 'cancelado'
      AND (p.criado_em AT TIME ZONE 'America/Sao_Paulo')::date >= ${from}::date
      AND (p.criado_em AT TIME ZONE 'America/Sao_Paulo')::date <= ${to}::date
    GROUP BY flavor_value.flavor ORDER BY quantity DESC LIMIT 10` as unknown as { name: string; quantity: number }[];
  const busyHours = await sql()`SELECT to_char(date_trunc('hour', criado_em AT TIME ZONE 'America/Sao_Paulo'), 'HH24:00') AS hour,
      COUNT(*)::int AS orders
    FROM pedidos_retirada
    WHERE status <> 'cancelado'
      AND (criado_em AT TIME ZONE 'America/Sao_Paulo')::date >= ${from}::date
      AND (criado_em AT TIME ZONE 'America/Sao_Paulo')::date <= ${to}::date
    GROUP BY 1 ORDER BY orders DESC, hour LIMIT 8` as unknown as { hour: string; orders: number }[];
  return { summary: range[0], daily, payments, products, busyHours };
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
  await sql()`INSERT INTO pedido_retirada_historico (pedido_id, status) VALUES (${id}::bigint, ${next})`;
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
  await sql()`INSERT INTO pedido_retirada_historico (pedido_id, status) VALUES (${String(rows[0]?.id)}::bigint, 'recebido')`;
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
