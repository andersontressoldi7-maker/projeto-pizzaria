import { describe, expect, it } from "vitest";
import { matchOwnedOrders } from "@/backend/my-orders";

// Os números de pedido são sequenciais; só o código secreto dá acesso.
const rows = [
  { id: "1", code: "a".repeat(32), status: "recebido" },
  { id: "2", code: "b".repeat(32), status: "pronto" },
  { id: "3", code: null, status: "recebido" }, // pedido antigo, feito antes do código existir
];

describe("matchOwnedOrders: acesso a Meus pedidos", () => {
  it("devolve o pedido quando número e código conferem", () => {
    expect(matchOwnedOrders(rows, [{ id: "2", code: "b".repeat(32) }]).map((row) => row.id)).toEqual(["2"]);
  });

  it("não devolve o pedido de outra pessoa com código errado", () => {
    expect(matchOwnedOrders(rows, [{ id: "1", code: "b".repeat(32) }, { id: "2", code: "x" }])).toEqual([]);
  });

  it("nunca devolve pedido sem código", () => {
    expect(matchOwnedOrders(rows, [{ id: "3", code: "" }])).toEqual([]);
  });
});
