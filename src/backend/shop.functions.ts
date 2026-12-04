import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  archiveProduct, createPickupOrder, listMyOrders, listOrders, loadShop, saveExtra, saveProduct,
  saveSettings, setProductAvailability, updateOrderStatus,
} from "./shop.server";
import { sql } from "./db.server";

const password = z.string().min(1).max(200);
const id = z.string().regex(/^\d+$/);
const payment = z.enum(["pix", "cartao_credito", "cartao_debito", "dinheiro"]);
const orderStatus = z.enum(["recebido", "confirmado", "em_preparo", "pronto", "concluido", "cancelado"]);

function assertAdmin(value: string) {
  const expected = process.env["ADMIN_PASSWORD"];
  if (!expected) throw new Error("ADMIN_PASSWORD não configurada.");
  let difference = value.length ^ expected.length;
  for (let index = 0; index < expected.length; index++) {
    difference |= (value.charCodeAt(index) || 0) ^ expected.charCodeAt(index);
  }
  if (difference !== 0) throw new Error("UNAUTHORIZED");
}

export const getShop = createServerFn({ method: "GET" }).handler(async () => loadShop());

export const getAdminDashboard = createServerFn({ method: "POST" })
  .validator(z.object({ password }))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    const [shop, orders, sizes, schema] = await Promise.all([
      loadShop(true), listOrders(),
      sql()`SELECT id::text, nome AS name, max_sabores AS "maxFlavors" FROM tamanhos ORDER BY id`,
      sql()`SELECT to_regclass('public.pedidos_retirada') IS NOT NULL
        AND to_regclass('public.configuracao_loja') IS NOT NULL
        AND to_regclass('public.produto_config') IS NOT NULL AS ready`,
    ]);
    return { shop, orders, sizes: sizes as { id: string; name: string; maxFlavors: number }[],
      setupComplete: Boolean((schema as unknown as { ready: boolean }[])[0]?.ready) };
  });

export const saveProductFn = createServerFn({ method: "POST" })
  .validator(z.object({
    password, id: id.optional(), name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500), categoryId: z.number().int().positive(),
    imageDataUrl: z.string().regex(/^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/).max(450_000).nullable(),
    isPizza: z.boolean(), available: z.boolean(),
    prices: z.array(z.object({ sizeId: id, price: z.number().positive().max(9999) })).min(1).max(8),
  }))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    await saveProduct(data);
    return { ok: true as const };
  });

export const setAvailabilityFn = createServerFn({ method: "POST" })
  .validator(z.object({ password, id, available: z.boolean() }))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    await setProductAvailability(data.id, data.available);
    return { ok: true as const };
  });

export const archiveProductFn = createServerFn({ method: "POST" })
  .validator(z.object({ password, id }))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    await archiveProduct(data.id);
    return { ok: true as const };
  });

export const saveSettingsFn = createServerFn({ method: "POST" })
  .validator(z.object({
    password, preparationMinutes: z.number().int().min(0).max(240),
    pickupStartsAt: z.string().regex(/^\d{2}:\d{2}$/).nullable(), paused: z.boolean(),
    hours: z.array(z.object({
      weekday: z.number().int().min(0).max(6), enabled: z.boolean(),
      opensAt: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
      closesAt: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
    })).length(7),
  }))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    for (const hour of data.hours) {
      if (hour.enabled && (!hour.opensAt || !hour.closesAt || hour.opensAt === hour.closesAt)) {
        throw new Error("Informe horários diferentes para cada dia ativo.");
      }
    }
    await saveSettings({
      preparationMinutes: data.preparationMinutes, pickupStartsAt: data.pickupStartsAt,
      paused: data.paused, timezone: "America/Sao_Paulo", hours: data.hours,
    });
    return { ok: true as const };
  });

export const saveExtraFn = createServerFn({ method: "POST" })
  .validator(z.object({ password, id: z.number().int().positive().optional(),
    name: z.string().trim().min(1).max(80), price: z.number().min(0).max(9999), available: z.boolean(),
  }))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    await saveExtra(data);
    return { ok: true as const };
  });

export const saveSizeFn = createServerFn({ method: "POST" })
  .validator(z.object({ password, id, maxFlavors: z.number().int().min(1).max(4) }))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    await sql()`UPDATE tamanhos SET max_sabores = ${data.maxFlavors} WHERE id = ${data.id}::int`;
    return { ok: true as const };
  });

export const updateOrderStatusFn = createServerFn({ method: "POST" })
  .validator(z.object({ password, id, expected: orderStatus, next: orderStatus }))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    await updateOrderStatus(data.id, data.expected, data.next);
    return { ok: true as const };
  });

export const createPickupOrderFn = createServerFn({ method: "POST" })
  .validator(z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(/^[+()\d\s-]{10,20}$/),
    pickupType: z.enum(["quanto_antes", "agendado"]),
    pickupAt: z.string().datetime().optional(), payment,
    items: z.array(z.object({
      key: z.string().min(1).max(80), productId: id, sizeId: id,
      flavorIds: z.array(id).min(1).max(4), extraIds: z.array(z.number().int().positive()).max(12),
      quantity: z.number().int().min(1).max(20), note: z.string().trim().max(255),
    })).min(1).max(20),
  }))
  .handler(async ({ data }) => createPickupOrder(data));

// "Meus pedidos": o cliente manda os pares número + código guardados no celular.
export const getMyOrdersFn = createServerFn({ method: "POST" })
  .validator(z.object({
    orders: z.array(z.object({ id: z.string().regex(/^\d{1,18}$/), code: z.string().regex(/^[a-f0-9]{32}$/) })).max(20),
  }))
  .handler(async ({ data }) => listMyOrders(data.orders));
