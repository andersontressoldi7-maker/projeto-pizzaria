-- Cardápio real da Pizzas M&G (fonte: "Menu Pizzas.pdf", dez/2026).
-- Rode DEPOIS do schema.sql. Só insere se ainda não houver nenhum produto:
-- num banco que já tem produtos, este arquivo é ignorado (use a Administração).
--
-- Preços do PDF: todos os sabores custam o mesmo por tamanho.
--   Média  (30 cm) R$ 54,00, até 2 sabores, sem assar
--   Grande (35 cm) R$ 62,00, até 3 sabores, sem assar
--   Assada: acresce R$ 7,00 (cadastrado como adicional "Pizza assada")
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM produtos) THEN
    RAISE NOTICE 'Já existem produtos; seed ignorado.';
    RETURN;
  END IF;

  -- O nome com "doce" é o que coloca a categoria na aba "Pizzas doces" do site.
  INSERT INTO categorias (nome, ordem) VALUES ('Pizzas salgadas', 1), ('Pizzas doces', 3)
  ON CONFLICT (nome) DO NOTHING;

  -- A ordem de inserção é a ordem em que os tamanhos aparecem no site.
  INSERT INTO tamanhos (nome, fatias, max_sabores) VALUES ('Média', NULL, 2), ('Grande', NULL, 3)
  ON CONFLICT (nome) DO UPDATE SET max_sabores = EXCLUDED.max_sabores;

  INSERT INTO adicionais (nome, preco, disponivel) VALUES ('Pizza assada', 7.00, TRUE);

  WITH dados (ord, nome, descricao, categoria) AS (VALUES
    ( 1, 'Alho e Óleo',          'Molho, mussarela e alho frito no azeite.',                                         'Pizzas salgadas'),
    ( 2, 'Bacon Acebolado',      'Molho, mussarela, bacon, cebola e orégano.',                                       'Pizzas salgadas'),
    ( 3, 'Bacon com Abacaxi',    'Molho, mussarela, bacon, abacaxi e orégano.',                                      'Pizzas salgadas'),
    ( 4, 'Bacon',                'Molho, mussarela, bacon e orégano.',                                               'Pizzas salgadas'),
    ( 5, 'Brócolis',             'Molho, requeijão, brócolis, queijo e orégano. Sujeito à disponibilidade.',         'Pizzas salgadas'),
    ( 6, 'Brócolis com Bacon',   'Molho, requeijão, brócolis, bacon, queijo e orégano. Sujeito à disponibilidade.',  'Pizzas salgadas'),
    ( 7, 'Calabresa Acebolada',  'Molho, mussarela, calabresa, cebola refogada e orégano.',                          'Pizzas salgadas'),
    ( 8, 'Calabresa Alho e Óleo','Molho, mussarela, calabresa, alho e óleo e orégano.',                              'Pizzas salgadas'),
    ( 9, 'Calabresa',            'Molho, mussarela, calabresa e orégano.',                                           'Pizzas salgadas'),
    (10, 'Catupiry',             'Molho, requeijão, frango, mussarela, batata palha e orégano.',                     'Pizzas salgadas'),
    (11, 'Coração',              'Molho, coração, mussarela e orégano.',                                             'Pizzas salgadas'),
    (12, 'Dois Queijos',         'Molho, requeijão, mussarela e orégano.',                                           'Pizzas salgadas'),
    (13, 'Filé Acebolado',       'Carne em tirinhas com cebola refogada, mussarela e orégano.',                      'Pizzas salgadas'),
    (14, 'Filé Quatro Queijos',  'Carne em tirinhas, requeijão, cheddar, mussarela, provolone e orégano.',           'Pizzas salgadas'),
    (15, 'Frango',               'Molho, frango, mussarela e orégano.',                                              'Pizzas salgadas'),
    (16, 'Frango com Milho',     'Molho, frango, milho, mussarela e orégano.',                                       'Pizzas salgadas'),
    (17, 'Lombo com Abacaxi',    'Molho, mussarela, lombo canadense, abacaxi e orégano.',                            'Pizzas salgadas'),
    (18, 'Marguerita',           'Molho, mussarela, tomate, manjericão e azeitona.',                                 'Pizzas salgadas'),
    (19, 'Mussarela',            'Molho, mussarela, tomate, azeitona e orégano.',                                    'Pizzas salgadas'),
    (20, 'Picado',               'Molho, ervilha, milho, salame, calabresa ou presunto, tomate, queijo e orégano.',  'Pizzas salgadas'),
    (21, 'Portuguesa',           'Molho, cebola refogada, pimentão, tomate, ovo, presunto e mussarela.',             'Pizzas salgadas'),
    (22, 'Quatro Queijos',       'Molho, requeijão, cheddar, mussarela, provolone e orégano.',                       'Pizzas salgadas'),
    (23, 'Strogonoff',           'Molho, strogonoff, mussarela, batata palha e orégano.',                            'Pizzas salgadas'),
    (24, 'Três Queijos',         'Molho, requeijão, cheddar, mussarela e orégano.',                                  'Pizzas salgadas'),
    (25, 'Kit Kat',              'Chocolate preto e Kit Kat.',                                                       'Pizzas doces'),
    (26, 'Califórnia',           'Leite condensado, queijo, figo, pêssego, abacaxi e cereja.',                       'Pizzas doces'),
    (27, 'Estikadinho',          'Chocolate preto e Estikadinho.',                                                   'Pizzas doces'),
    (28, 'M&M''s',               'Chocolate preto e M&M''s.',                                                        'Pizzas doces'),
    (29, 'Ouro Branco',          'Chocolate preto e bombom Ouro Branco.',                                            'Pizzas doces')
  ),
  novos AS (
    INSERT INTO produtos (categoria_id, nome, descricao, eh_pizza)
    SELECT c.id, d.nome, d.descricao, TRUE
    FROM dados d JOIN categorias c ON c.nome = d.categoria
    ORDER BY d.ord
    RETURNING id
  )
  INSERT INTO produto_precos (produto_id, tamanho_id, preco)
  SELECT n.id, t.id, CASE t.nome WHEN 'Média' THEN 54.00 ELSE 62.00 END
  FROM novos n
  CROSS JOIN tamanhos t
  WHERE t.nome IN ('Média', 'Grande');
END $$;
