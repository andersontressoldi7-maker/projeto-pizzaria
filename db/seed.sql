-- Dados iniciais do cardápio (os mesmos exemplos que estavam em src/features/menu/data.ts).
-- Rode DEPOIS do schema.sql. Só insere se ainda não houver nenhum produto.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM produtos) THEN
    RAISE NOTICE 'Já existem produtos; seed ignorado.';
    RETURN;
  END IF;

  INSERT INTO categorias (nome, ordem) VALUES ('Clássicas', 1), ('Autorais', 2)
  ON CONFLICT (nome) DO NOTHING;

  -- O cardápio do site mostra o preço do tamanho "Grande".
  INSERT INTO tamanhos (nome, fatias, max_sabores) VALUES ('Grande', 8, 2)
  ON CONFLICT (nome) DO NOTHING;

  WITH dados (ord, nome, descricao, preco, categoria) AS (VALUES
    (1, 'Margherita',      'Molho de tomate, muçarela de búfala, manjericão fresco e azeite extravirgem.', 42.00, 'Clássicas'),
    (2, 'Calabresa',       'Calabresa fatiada, cebola roxa, muçarela e orégano.',                           46.00, 'Clássicas'),
    (3, 'Portuguesa',      'Presunto, ovos, cebola, ervilha e muçarela sobre molho de tomate.',             48.00, 'Clássicas'),
    (4, 'Quatro Queijos',  'Muçarela, provolone, parmesão e gorgonzola.',                                   52.00, 'Clássicas'),
    (5, 'Burrata & Tomate','Burrata, tomate confitado, pesto de manjericão e redução balsâmica.',           58.00, 'Autorais'),
    (6, 'Defumada',        'Costela desfiada, barbecue defumado e cebola caramelizada.',                    54.00, 'Autorais'),
    (7, 'Fungos & Trufa',  'Mix de cogumelos, creme de trufa, muçarela de búfala e rúcula.',                62.00, 'Autorais')
  ),
  novos AS (
    INSERT INTO produtos (categoria_id, nome, descricao, eh_pizza)
    SELECT c.id, d.nome, d.descricao, TRUE
    FROM dados d JOIN categorias c ON c.nome = d.categoria
    ORDER BY d.ord
    RETURNING id, nome
  )
  INSERT INTO produto_precos (produto_id, tamanho_id, preco)
  SELECT n.id, t.id, d.preco
  FROM novos n
  JOIN dados d ON d.nome = n.nome
  CROSS JOIN tamanhos t
  WHERE t.nome = 'Grande';
END $$;
