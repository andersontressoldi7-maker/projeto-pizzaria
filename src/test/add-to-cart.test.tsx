import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductConfigurator } from "@/features/menu/ProductConfigurator";
import type { CartItem, ShopData } from "@/features/menu/shop-types";

const shop: ShopData = {
  products: [{ id: "1", name: "Calabresa", description: "molho, mussarela, calabresa", imageDataUrl: null, categoryId: 1, categoryName: "Salgadas",
    group: "salgadas", isPizza: true, available: true, active: true, sizes: [{ id: "m", name: "Média", price: 54, maxFlavors: 2 }] }],
  categories: [{ id: 1, name: "Salgadas", group: "salgadas" }],
  extras: [],
  settings: { preparationMinutes: 40, pickupStartsAt: null, paused: false, timezone: "America/Sao_Paulo", hours: [] },
};

describe("Adicionar ao pedido pelo celular na rede local (http, sem crypto.randomUUID)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("coloca o item no pedido mesmo sem crypto.randomUUID", () => {
    vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const added: CartItem[] = [];
    render(<ProductConfigurator product={shop.products[0]!} shop={shop} onClose={() => {}} onAdd={(item) => added.push(item)} />);

    fireEvent.click(screen.getByRole("button", { name: /Adicionar 1 item/ }));

    expect(added).toHaveLength(1);
    expect(added[0]!.key).toMatch(/\S{8,}/);
  });
});

afterEach(cleanup);

