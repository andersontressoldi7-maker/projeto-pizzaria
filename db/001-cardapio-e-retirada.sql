-- Complementos do cardápio interativo. Seguro para executar novamente.
-- Tabela separada porque a conta do site não precisa ser dona de produtos.
CREATE TABLE IF NOT EXISTS produto_config (
  produto_id BIGINT PRIMARY KEY REFERENCES produtos(id) ON DELETE CASCADE,
  visivel BOOLEAN NOT NULL DEFAULT TRUE,
  imagem TEXT
);
ALTER TABLE produto_config ADD COLUMN IF NOT EXISTS imagem TEXT;
ALTER TABLE produto_config ADD COLUMN IF NOT EXISTS indisponivel_de TIMESTAMPTZ;
ALTER TABLE produto_config ADD COLUMN IF NOT EXISTS indisponivel_ate TIMESTAMPTZ;
INSERT INTO produto_config (produto_id, visivel)
SELECT id, disponivel FROM produtos ON CONFLICT (produto_id) DO NOTHING;

INSERT INTO categorias (nome, ordem) VALUES
  ('Pizzas doces', 3),
  ('Bebidas', 4)
ON CONFLICT (nome) DO NOTHING;

INSERT INTO tamanhos (nome, fatias, max_sabores) VALUES
  ('Média', 6, 2),
  ('Único', NULL, 1)
ON CONFLICT (nome) DO NOTHING;

CREATE TABLE IF NOT EXISTS configuracao_loja (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  fuso_horario TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  preparo_minutos SMALLINT NOT NULL DEFAULT 40 CHECK (preparo_minutos BETWEEN 0 AND 240),
  retirada_inicio TIME,
  pausa_manual BOOLEAN NOT NULL DEFAULT FALSE,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO configuracao_loja (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS horarios_loja (
  dia_semana SMALLINT PRIMARY KEY CHECK (dia_semana BETWEEN 0 AND 6),
  abre TIME,
  fecha TIME,
  ativo BOOLEAN NOT NULL DEFAULT FALSE,
  CHECK (NOT ativo OR (abre IS NOT NULL AND fecha IS NOT NULL AND abre <> fecha))
);
ALTER TABLE horarios_loja ADD COLUMN IF NOT EXISTS pausa_inicio TIME;
ALTER TABLE horarios_loja ADD COLUMN IF NOT EXISTS pausa_fim TIME;
INSERT INTO horarios_loja (dia_semana)
SELECT generate_series(0, 6) ON CONFLICT (dia_semana) DO NOTHING;

CREATE TABLE IF NOT EXISTS horarios_excepcionais (
  data DATE PRIMARY KEY,
  aberto BOOLEAN NOT NULL DEFAULT FALSE,
  abre TIME,
  fecha TIME,
  pausa_inicio TIME,
  pausa_fim TIME,
  observacao VARCHAR(120),
  CHECK (NOT aberto OR (abre IS NOT NULL AND fecha IS NOT NULL AND abre <> fecha))
);

CREATE TABLE IF NOT EXISTS pedidos_retirada (
  id BIGSERIAL PRIMARY KEY,
  cliente_nome VARCHAR(120) NOT NULL,
  cliente_telefone VARCHAR(20) NOT NULL,
  retirada_em TIMESTAMPTZ,
  retirada_tipo VARCHAR(20) NOT NULL CHECK (retirada_tipo IN ('quanto_antes', 'agendado')),
  pagamento tipo_pagamento NOT NULL,
  itens JSONB NOT NULL,
  subtotal NUMERIC(10,2) NOT NULL CHECK (subtotal >= 0),
  total NUMERIC(10,2) NOT NULL CHECK (total >= 0),
  status VARCHAR(24) NOT NULL DEFAULT 'recebido'
    CHECK (status IN ('recebido', 'confirmado', 'em_preparo', 'pronto', 'concluido', 'cancelado')),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pedidos_retirada_status ON pedidos_retirada (status, criado_em DESC);
CREATE TABLE IF NOT EXISTS pedido_retirada_historico (
  id BIGSERIAL PRIMARY KEY,
  pedido_id BIGINT NOT NULL REFERENCES pedidos_retirada(id) ON DELETE CASCADE,
  status VARCHAR(24) NOT NULL CHECK (status IN ('recebido', 'confirmado', 'em_preparo', 'pronto', 'concluido', 'cancelado')),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pedido_retirada_historico ON pedido_retirada_historico (pedido_id, criado_em);
INSERT INTO pedido_retirada_historico (pedido_id, status, criado_em)
SELECT p.id, p.status, COALESCE(p.atualizado_em, p.criado_em)
FROM pedidos_retirada p
WHERE NOT EXISTS (SELECT 1 FROM pedido_retirada_historico h WHERE h.pedido_id = p.id);
-- Código secreto de cada pedido: é o que dá acesso a "Meus pedidos" (o número é sequencial).
ALTER TABLE pedidos_retirada ADD COLUMN IF NOT EXISTS codigo_acesso TEXT;

-- No banco local, o app usa um usuário diferente do dono das tabelas.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cardapio_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON produto_config TO cardapio_app;
    GRANT SELECT, UPDATE ON configuracao_loja, horarios_loja TO cardapio_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON horarios_excepcionais TO cardapio_app;
    GRANT SELECT, INSERT, UPDATE ON pedidos_retirada TO cardapio_app;
    GRANT SELECT, INSERT ON pedido_retirada_historico TO cardapio_app;
    GRANT USAGE, SELECT ON SEQUENCE pedidos_retirada_id_seq, produtos_id_seq, adicionais_id_seq TO cardapio_app;
    GRANT USAGE, SELECT ON SEQUENCE pedido_retirada_historico_id_seq TO cardapio_app;
    GRANT DELETE ON produto_precos TO cardapio_app;
  END IF;
END $$;
