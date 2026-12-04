import { sql } from "./db.server";
import type { Category, Pizza } from "@/features/menu/data";

// O site mostra o preço de um único tamanho. Os outros tamanhos ficam para a tela de pedido.
const TAMANHO_CARDAPIO = "Grande";
const CATEGORIA_NOME: Record<Category, string> = { classicas: "Clássicas", autorais: "Autorais" };

export type PizzaInput = { name: string; description: string; price: number; category: Category };

export async function listPizzas(): Promise<Pizza[]> {
  const rows = await sql()`
    SELECT p.id::text AS id,
           p.nome AS name,
           COALESCE(p.descricao, '') AS description,
           pp.preco::float8 AS price,
           CASE c.nome WHEN ${CATEGORIA_NOME.classicas} THEN 'classicas' ELSE 'autorais' END AS category
    FROM produtos p
    JOIN categorias c      ON c.id = p.categoria_id
    JOIN produto_precos pp ON pp.produto_id = p.id
    JOIN tamanhos t        ON t.id = pp.tamanho_id AND t.nome = ${TAMANHO_CARDAPIO}
    WHERE p.eh_pizza AND p.disponivel
    ORDER BY c.ordem, p.id`;
  return rows as Pizza[];
}

export async function createPizza(input: PizzaInput): Promise<void> {
  await sql()`
    WITH novo AS (
      INSERT INTO produtos (categoria_id, nome, descricao, eh_pizza)
      SELECT id, ${input.name}, ${input.description}, TRUE FROM categorias WHERE nome = ${CATEGORIA_NOME[input.category]}
      RETURNING id
    )
    INSERT INTO produto_precos (produto_id, tamanho_id, preco)
    SELECT novo.id, t.id, ${input.price}::numeric FROM novo, tamanhos t WHERE t.nome = ${TAMANHO_CARDAPIO}`;
}

export async function updatePizza(id: string, input: PizzaInput): Promise<void> {
  await sql()`
    WITH atualizado AS (
      UPDATE produtos
      SET nome = ${input.name},
          descricao = ${input.description},
          categoria_id = (SELECT id FROM categorias WHERE nome = ${CATEGORIA_NOME[input.category]})
      WHERE id = ${id}::bigint AND eh_pizza
      RETURNING id
    )
    UPDATE produto_precos
    SET preco = ${input.price}::numeric
    WHERE produto_id IN (SELECT id FROM atualizado)
      AND tamanho_id = (SELECT id FROM tamanhos WHERE nome = ${TAMANHO_CARDAPIO})`;
}

// Não apagamos a linha: pedidos antigos podem referenciar a pizza. Só a tiramos do cardápio.
export async function hidePizza(id: string): Promise<void> {
  await sql()`UPDATE produtos SET disponivel = FALSE WHERE id = ${id}::bigint AND eh_pizza`;
}
