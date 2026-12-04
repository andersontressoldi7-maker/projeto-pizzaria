-- =====================================================================
-- Banco de dados: Pizzaria Delivery (estilo iFood)
-- SGBD: PostgreSQL 14+
-- =====================================================================

-- ---------- ENUMS ----------
CREATE TYPE status_pedido AS ENUM (
  'aguardando_pagamento', 'recebido', 'em_preparo', 'pronto',
  'saiu_para_entrega', 'entregue', 'cancelado'
);
CREATE TYPE tipo_pagamento AS ENUM ('pix', 'cartao_credito', 'cartao_debito', 'dinheiro');
CREATE TYPE status_pagamento AS ENUM ('pendente', 'aprovado', 'recusado', 'estornado');
CREATE TYPE tipo_desconto AS ENUM ('percentual', 'valor_fixo');
CREATE TYPE status_entregador AS ENUM ('disponivel', 'em_entrega', 'offline');

-- ---------- CLIENTES ----------
CREATE TABLE clientes (
  id              BIGSERIAL PRIMARY KEY,
  nome            VARCHAR(120) NOT NULL,
  email           VARCHAR(160) UNIQUE,
  telefone        VARCHAR(20)  NOT NULL UNIQUE,
  senha_hash      VARCHAR(255) NOT NULL,
  ativo           BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE enderecos (
  id            BIGSERIAL PRIMARY KEY,
  cliente_id    BIGINT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  apelido       VARCHAR(40),                -- "Casa", "Trabalho"
  cep           CHAR(8)      NOT NULL,
  logradouro    VARCHAR(160) NOT NULL,
  numero        VARCHAR(10)  NOT NULL,
  complemento   VARCHAR(80),
  bairro        VARCHAR(80)  NOT NULL,
  cidade        VARCHAR(80)  NOT NULL,
  uf            CHAR(2)      NOT NULL,
  referencia    VARCHAR(160),
  latitude      NUMERIC(9,6),
  longitude     NUMERIC(9,6),
  padrao        BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_enderecos_cliente ON enderecos(cliente_id);

-- ---------- CARDÁPIO ----------
CREATE TABLE categorias (
  id      SERIAL PRIMARY KEY,
  nome    VARCHAR(60) NOT NULL UNIQUE,      -- Pizzas Salgadas, Doces, Bebidas, Sobremesas
  ordem   SMALLINT NOT NULL DEFAULT 0,
  ativa   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE produtos (
  id            BIGSERIAL PRIMARY KEY,
  categoria_id  INT NOT NULL REFERENCES categorias(id),
  nome          VARCHAR(100) NOT NULL,      -- "Calabresa", "Coca-Cola 2L"
  descricao     TEXT,
  imagem_url    VARCHAR(255),
  eh_pizza      BOOLEAN NOT NULL DEFAULT FALSE,  -- permite meio a meio / tamanhos
  disponivel    BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_produtos_categoria ON produtos(categoria_id);

-- Tamanhos (Broto, Média, Grande, Gigante). Para bebidas use um tamanho "Único".
CREATE TABLE tamanhos (
  id          SERIAL PRIMARY KEY,
  nome        VARCHAR(40) NOT NULL UNIQUE,
  fatias      SMALLINT,
  max_sabores SMALLINT NOT NULL DEFAULT 1   -- Grande = 2 (meio a meio), etc.
);

-- Preço de cada produto em cada tamanho
CREATE TABLE produto_precos (
  produto_id  BIGINT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  tamanho_id  INT    NOT NULL REFERENCES tamanhos(id),
  preco       NUMERIC(10,2) NOT NULL CHECK (preco >= 0),
  PRIMARY KEY (produto_id, tamanho_id)
);

-- Adicionais e bordas (Borda de catupiry, Bacon extra, ...)
CREATE TABLE adicionais (
  id          SERIAL PRIMARY KEY,
  nome        VARCHAR(80) NOT NULL,
  preco       NUMERIC(10,2) NOT NULL CHECK (preco >= 0),
  disponivel  BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- CUPONS ----------
CREATE TABLE cupons (
  id               SERIAL PRIMARY KEY,
  codigo           VARCHAR(30) NOT NULL UNIQUE,
  tipo             tipo_desconto NOT NULL,
  valor            NUMERIC(10,2) NOT NULL CHECK (valor > 0),
  pedido_minimo    NUMERIC(10,2) NOT NULL DEFAULT 0,
  validade_inicio  TIMESTAMPTZ NOT NULL,
  validade_fim     TIMESTAMPTZ NOT NULL,
  limite_usos      INT,
  ativo            BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- ENTREGA ----------
-- Taxa de entrega por bairro (simples e eficaz; pode evoluir p/ raio em km)
CREATE TABLE zonas_entrega (
  id                 SERIAL PRIMARY KEY,
  bairro             VARCHAR(80) NOT NULL,
  cidade             VARCHAR(80) NOT NULL,
  taxa               NUMERIC(10,2) NOT NULL CHECK (taxa >= 0),
  tempo_estimado_min SMALLINT NOT NULL,
  ativa              BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (bairro, cidade)
);

CREATE TABLE entregadores (
  id        SERIAL PRIMARY KEY,
  nome      VARCHAR(120) NOT NULL,
  telefone  VARCHAR(20) NOT NULL UNIQUE,
  veiculo   VARCHAR(40),
  placa     VARCHAR(10),
  status    status_entregador NOT NULL DEFAULT 'offline'
);

-- ---------- PEDIDOS ----------
CREATE TABLE pedidos (
  id               BIGSERIAL PRIMARY KEY,
  cliente_id       BIGINT NOT NULL REFERENCES clientes(id),
  -- Snapshot do endereço: se o cliente editar o cadastro depois, o pedido não muda
  endereco_entrega JSONB NOT NULL,
  zona_entrega_id  INT REFERENCES zonas_entrega(id),
  cupom_id         INT REFERENCES cupons(id),
  status           status_pedido NOT NULL DEFAULT 'aguardando_pagamento',
  subtotal         NUMERIC(10,2) NOT NULL CHECK (subtotal >= 0),
  taxa_entrega     NUMERIC(10,2) NOT NULL DEFAULT 0,
  desconto         NUMERIC(10,2) NOT NULL DEFAULT 0,
  total            NUMERIC(10,2) NOT NULL CHECK (total >= 0),
  observacao       VARCHAR(255),
  criado_em        TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_pedidos_cliente ON pedidos(cliente_id, criado_em DESC);
CREATE INDEX idx_pedidos_status  ON pedidos(status);

-- Cada linha do carrinho (ex.: 1 pizza Grande meio a meio)
CREATE TABLE itens_pedido (
  id              BIGSERIAL PRIMARY KEY,
  pedido_id       BIGINT NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  tamanho_id      INT NOT NULL REFERENCES tamanhos(id),
  quantidade      SMALLINT NOT NULL CHECK (quantidade > 0),
  preco_unitario  NUMERIC(10,2) NOT NULL,   -- preço congelado no momento da compra
  observacao      VARCHAR(255)              -- "sem cebola"
);
CREATE INDEX idx_itens_pedido ON itens_pedido(pedido_id);

-- Sabores de cada item: 1 linha = pizza inteira; 2 linhas = meio a meio
CREATE TABLE item_pedido_sabores (
  item_id      BIGINT NOT NULL REFERENCES itens_pedido(id) ON DELETE CASCADE,
  produto_id   BIGINT NOT NULL REFERENCES produtos(id),
  fracao       NUMERIC(3,2) NOT NULL DEFAULT 1.00 CHECK (fracao > 0 AND fracao <= 1),
  PRIMARY KEY (item_id, produto_id)
);

CREATE TABLE item_pedido_adicionais (
  item_id        BIGINT NOT NULL REFERENCES itens_pedido(id) ON DELETE CASCADE,
  adicional_id   INT    NOT NULL REFERENCES adicionais(id),
  preco_cobrado  NUMERIC(10,2) NOT NULL,
  PRIMARY KEY (item_id, adicional_id)
);

-- Histórico de status (alimenta o "acompanhe seu pedido")
CREATE TABLE pedido_historico (
  id          BIGSERIAL PRIMARY KEY,
  pedido_id   BIGINT NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  status      status_pedido NOT NULL,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_historico_pedido ON pedido_historico(pedido_id);

-- ---------- PAGAMENTO ----------
CREATE TABLE pagamentos (
  id               BIGSERIAL PRIMARY KEY,
  pedido_id        BIGINT NOT NULL REFERENCES pedidos(id),
  tipo             tipo_pagamento NOT NULL,
  status           status_pagamento NOT NULL DEFAULT 'pendente',
  valor            NUMERIC(10,2) NOT NULL,
  troco_para       NUMERIC(10,2),            -- só para dinheiro
  id_transacao_gw  VARCHAR(100),             -- ID no gateway (Mercado Pago, Stripe...)
  criado_em        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_pagamentos_pedido ON pagamentos(pedido_id);

-- ---------- ENTREGAS ----------
CREATE TABLE entregas (
  id               BIGSERIAL PRIMARY KEY,
  pedido_id        BIGINT NOT NULL UNIQUE REFERENCES pedidos(id),
  entregador_id    INT REFERENCES entregadores(id),
  saiu_em          TIMESTAMPTZ,
  entregue_em      TIMESTAMPTZ
);

-- ---------- AVALIAÇÕES ----------
CREATE TABLE avaliacoes (
  id          BIGSERIAL PRIMARY KEY,
  pedido_id   BIGINT NOT NULL UNIQUE REFERENCES pedidos(id),
  nota        SMALLINT NOT NULL CHECK (nota BETWEEN 1 AND 5),
  comentario  TEXT,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- Exemplo de consulta: cardápio de pizzas com preço por tamanho
-- =====================================================================
-- SELECT p.nome, t.nome AS tamanho, pp.preco
-- FROM produtos p
-- JOIN produto_precos pp ON pp.produto_id = p.id
-- JOIN tamanhos t        ON t.id = pp.tamanho_id
-- WHERE p.eh_pizza AND p.disponivel
-- ORDER BY p.nome, t.fatias;
