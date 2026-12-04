import { describe, expect, it } from "vitest";
import { priceItem, type CartItem, type ShopData, type ShopProduct } from "@/features/menu/shop-types";
import { shopLocalDateTimeToIso, storeStatus } from "@/features/menu/store-hours";

const products: ShopProduct[] = [
  { id: "1", name: "Margherita", description: "", imageDataUrl: null, categoryId: 1, categoryName: "Clássicas", group: "salgadas", isPizza: true, available: true, active: true,
    sizes: [{ id: "2", name: "Grande", price: 42, maxFlavors: 2 }] },
  { id: "2", name: "Calabresa", description: "", imageDataUrl: null, categoryId: 1, categoryName: "Clássicas", group: "salgadas", isPizza: true, available: true, active: true,
    sizes: [{ id: "2", name: "Grande", price: 46, maxFlavors: 2 }] },
];
const shop: ShopData = { products, categories: [], extras: [{ id: 7, name: "Borda", price: 7, available: true }],
  settings: { preparationMinutes: 40, pickupStartsAt: null, paused: false, timezone: "America/Sao_Paulo",
    hours: [{ weekday: 3, enabled: true, opensAt: "18:00", closesAt: "23:00" }] } };
const item: CartItem = { key: "a", productId: "1", sizeId: "2", flavorIds: ["1", "2"], extraIds: [7], quantity: 2, note: "" };

describe("pedido", () => {
  it("usa o sabor mais caro e soma o adicional por pizza", () => {
    expect(priceItem(item, shop)).toMatchObject({ unitPrice: 53, lineTotal: 106 });
  });
  it("não precifica sabor indisponível", () => {
    const changed = { ...shop, products: [{ ...products[0]! }, { ...products[1]!, available: false }] };
    expect(priceItem(item, changed)).toBeNull();
  });
});

describe("funcionamento", () => {
  it("usa a hora de São Paulo para mostrar aberto e fechado", () => {
    expect(storeStatus(shop.settings, new Date("2026-11-25T23:30:00Z")).open).toBe(true);
    expect(storeStatus(shop.settings, new Date("2026-11-26T03:30:00Z")).open).toBe(false);
  });
  it("não anuncia aberto quando não há horários cadastrados", () => {
    expect(storeStatus({ ...shop.settings, hours: [] }).configured).toBe(false);
  });
  it("interpreta agendamentos no horário da loja, mesmo em outro fuso do navegador", () => {
    expect(shopLocalDateTimeToIso("2026-11-25T20:30", "America/Sao_Paulo")).toBe("2026-11-25T23:30:00.000Z");
  });
});
