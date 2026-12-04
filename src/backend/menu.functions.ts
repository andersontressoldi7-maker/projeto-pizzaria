import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createPizza, hidePizza, listPizzas, updatePizza } from "./menu.server";

const pizzaSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().min(1).max(240),
  price: z.number().positive().max(9999),
  category: z.enum(["classicas", "autorais"]),
});
const adminSchema = z.object({ password: z.string().min(1).max(200) });
const idSchema = z.object({ id: z.string().regex(/^\d+$/) });

function assertAdmin(password: string) {
  const expected = process.env["ADMIN_PASSWORD"];
  if (!expected) throw new Error("ADMIN_PASSWORD não configurada no servidor.");
  // Comparação sem sair no primeiro caractere diferente.
  let diff = password.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) diff |= (password.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  if (diff !== 0) throw new Error("UNAUTHORIZED");
}

// Leitura pública: qualquer visitante pode ver o cardápio.
export const getMenu = createServerFn({ method: "GET" }).handler(async () => listPizzas());

// Escrita: exige a senha de administrador (ADMIN_PASSWORD).
export const savePizzaFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => pizzaSchema.merge(adminSchema).merge(idSchema.partial()).parse(data))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    const pizza = { name: data.name, description: data.description, price: data.price, category: data.category };
    if (data.id) await updatePizza(data.id, pizza);
    else await createPizza(pizza);
    return { ok: true as const };
  });

export const removePizzaFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => adminSchema.merge(idSchema).parse(data))
  .handler(async ({ data }) => {
    assertAdmin(data.password);
    await hidePizza(data.id);
    return { ok: true as const };
  });
