import { describe, expect, it } from "vitest";
import { checkPickupTime, firstPickupTime } from "@/features/menu/store-hours";
import type { ShopSettings } from "@/features/menu/shop-types";

// Loja aberta todos os dias das 18:00 às 23:00 (horário de São Paulo, UTC-3).
const settings: ShopSettings = {
  preparationMinutes: 40, pickupStartsAt: null, paused: false, timezone: "America/Sao_Paulo",
  hours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, enabled: true, opensAt: "18:00", closesAt: "23:00" })),
};
const now = new Date("2026-12-04T18:00:00Z"); // 04/12, 15:00 em SP
const sp = (local: string) => new Date(`${local}-03:00`);
const ENCOMENDA = "Fora do horário de funcionamento: a loja precisa confirmar esta encomenda.";

describe("checkPickupTime: regra de retirada agendada", () => {
  it("bloqueia horário fora do expediente no mesmo dia", () => {
    expect(checkPickupTime(settings, sp("2026-12-04T16:00"), now)).toEqual({ status: "indisponivel", message: "Horário não disponível!" });
  });

  it("aceita horário dentro do expediente", () => {
    expect(checkPickupTime(settings, sp("2026-12-04T19:00"), now).status).toBe("ok");
  });

  it("aceita encomenda para outro dia fora do expediente, com aviso", () => {
    expect(checkPickupTime(settings, sp("2026-12-05T12:00"), now)).toEqual({ status: "encomenda", message: ENCOMENDA });
  });

  it("bloqueia a madrugada até 05:59 e libera a partir das 06:00", () => {
    expect(checkPickupTime(settings, sp("2026-12-05T03:00"), now).status).toBe("indisponivel");
    expect(checkPickupTime(settings, sp("2026-12-05T05:59"), now).status).toBe("indisponivel");
    expect(checkPickupTime(settings, sp("2026-12-05T06:00"), now).status).toBe("encomenda");
  });

  it("respeita o tempo mínimo de preparo", () => {
    expect(checkPickupTime(settings, new Date(now.getTime() + 10 * 60_000), now).status).toBe("indisponivel");
  });
});

// RF10 do termo: primeiro horário de retirada = pedido + preparo, dentro do expediente.
describe("firstPickupTime: primeiro horário possível de retirada", () => {
  it("pedido às 19:20 com 40 min de preparo fica pronto às 20:00 (exemplo do termo)", () => {
    expect(firstPickupTime(settings, sp("2026-12-04T19:20"))).toEqual({ at: sp("2026-12-04T20:00"), sameShift: true });
  });

  it("quando o preparo terminaria no fechamento ou depois, passa para a próxima abertura + preparo", () => {
    expect(firstPickupTime(settings, sp("2026-12-04T22:20"))).toEqual({ at: sp("2026-12-05T18:40"), sameShift: false });
    expect(firstPickupTime(settings, sp("2026-12-04T22:50"))).toEqual({ at: sp("2026-12-05T18:40"), sameShift: false });
  });

  it("com a loja fechada, conta o preparo a partir da abertura", () => {
    expect(firstPickupTime(settings, sp("2026-12-04T15:00"))).toEqual({ at: sp("2026-12-04T18:40"), sameShift: false });
  });
});
