-- Carga de demonstração: executa uma única vez por banco.
CREATE TABLE IF NOT EXISTS app_initial_seed (id SMALLINT PRIMARY KEY CHECK (id = 1));
CREATE TABLE IF NOT EXISTS app_demo_seed (id SMALLINT PRIMARY KEY CHECK (id = 1));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_initial_seed WHERE id = 1) THEN
    INSERT INTO adicionais (nome, preco, disponivel)
    SELECT dados.nome, dados.preco, TRUE FROM (VALUES
      ('Borda de Catupiry', 9.00::numeric), ('Borda de Cheddar', 8.00::numeric), ('Azeitonas extras', 3.00::numeric)
    ) AS dados(nome, preco)
    WHERE NOT EXISTS (SELECT 1 FROM adicionais existente WHERE existente.nome = dados.nome);

    UPDATE horarios_loja SET ativo = TRUE, abre = '18:00', fecha = '23:00'
    WHERE dia_semana BETWEEN 0 AND 6 AND ativo = FALSE;

    INSERT INTO app_initial_seed (id) VALUES (1) ON CONFLICT DO NOTHING;
  END IF;

  IF EXISTS (SELECT 1 FROM app_demo_seed WHERE id = 1) THEN
    RETURN;
  END IF;

  -- Deixa dois produtos indisponíveis para demonstrar o controle no catálogo.
  UPDATE produtos SET disponivel = FALSE WHERE nome IN ('Portuguesa', 'Defumada');

  INSERT INTO pedidos_retirada
    (cliente_nome, cliente_telefone, retirada_em, retirada_tipo, pagamento, itens,
     subtotal, total, status, criado_em, atualizado_em)
  SELECT
    clientes.nome,
    '(31) 9' || lpad((80000000 + dados.i)::text, 8, '0'),
    CASE WHEN dados.i % 4 = 0 THEN dados.criado_em + interval '55 minutes' ELSE NULL END,
    CASE WHEN dados.i % 4 = 0 THEN 'agendado' ELSE 'quanto_antes' END,
    (ARRAY['pix', 'cartao_credito', 'cartao_debito', 'dinheiro']::tipo_pagamento[])[(dados.i % 4) + 1],
    jsonb_build_array(jsonb_build_object(
      'key', 'demo-' || dados.i,
      'productId', dados.produto_id::text,
      'sizeId', dados.tamanho_id::text,
      'flavorIds', jsonb_build_array(dados.produto_id::text),
      'extraIds', '[]'::jsonb,
      'quantity', dados.quantidade,
      'note', '',
      'label', 'Pizza grande',
      'flavors', jsonb_build_array(dados.produto_nome),
      'extras', '[]'::jsonb,
      'unitPrice', dados.preco,
      'lineTotal', dados.preco * dados.quantidade
    )),
    dados.preco * dados.quantidade,
    dados.preco * dados.quantidade,
    (ARRAY['recebido', 'confirmado', 'em_preparo', 'pronto', 'concluido', 'cancelado'])[((dados.i - 1) % 6) + 1],
    dados.criado_em,
    dados.criado_em + CASE WHEN dados.i % 6 IN (4, 5) THEN interval '25 minutes' ELSE interval '3 minutes' END
  FROM (
    SELECT
      i,
      (now() - ((i % 20) || ' days')::interval - ((i * 17 % 600) || ' minutes')::interval) AS criado_em,
      (1 + (i % 3))::int AS quantidade,
      p.id AS produto_id,
      p.nome AS produto_nome,
      t.id AS tamanho_id,
      pp.preco::numeric AS preco
    FROM generate_series(1, 36) AS serie(i)
    JOIN produtos p ON p.nome = (ARRAY[
      'Margherita', 'Calabresa', 'Portuguesa', 'Quatro Queijos',
      'Burrata & Tomate', 'Defumada', 'Fungos & Trufa'
    ])[((i - 1) % 7) + 1]
    JOIN tamanhos t ON t.nome = 'Grande'
    JOIN produto_precos pp ON pp.produto_id = p.id AND pp.tamanho_id = t.id
  ) AS dados
  JOIN (VALUES
    (1, 'Ana Souza'), (2, 'Bruno Lima'), (3, 'Camila Santos'), (4, 'Diego Alves'),
    (5, 'Elisa Costa'), (6, 'Felipe Rocha'), (7, 'Giovana Martins'), (8, 'Heitor Gomes'),
    (9, 'Isabela Ribeiro'), (10, 'João Carvalho'), (11, 'Karen Oliveira'), (12, 'Lucas Ferreira')
  ) AS clientes(ordem, nome) ON clientes.ordem = ((dados.i - 1) % 12) + 1;

  INSERT INTO app_demo_seed (id) VALUES (1) ON CONFLICT DO NOTHING;
END $$;
