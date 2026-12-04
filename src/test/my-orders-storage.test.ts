// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { loadMyOrders } from "@/features/menu/my-orders-storage";

afterEach(() => localStorage.clear());

// O servidor recusa a lista inteira se um item vier fora do formato;
// por isso um registro estragado não pode esconder os pedidos bons.
it("descarta registros fora do formato e mantém os pedidos válidos", () => {
  localStorage.setItem("pizzas-mg-orders-v1", JSON.stringify([
    { id: "1", code: "x" }, { id: "abc", code: "a".repeat(32) }, null, { id: "2", code: "b".repeat(32) },
  ]));
  expect(loadMyOrders()).toEqual([{ id: "2", code: "b".repeat(32) }]);
});
