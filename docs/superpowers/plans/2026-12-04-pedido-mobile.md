# Montagem em etapas, horário validado e "Meus pedidos": plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a montagem da pizza em 2 etapas, a validação imediata do horário de retirada e a página "Meus pedidos", segura sem login.

**Architecture:** A regra de horário vira uma função pura em `store-hours.ts`, usada no checkout e no servidor. "Meus pedidos" usa um código secreto por pedido, gerado no servidor e guardado no `localStorage`; a conferência é uma função pura no backend.

**Tech Stack:** React 19, TanStack Start (server functions + rotas por arquivo), Postgres (`postgres`), Vitest + Testing Library, bun.

**Spec:** `docs/superpowers/specs/2026-12-04-pedido-mobile-design.md`

## Global Constraints
- Fuso da loja: `settings.timezone` (`America/Sao_Paulo`); "mesmo dia" e "madrugada" são calculados nesse fuso.
- Madrugada = 00:00 até 05:59.
- Texto de bloqueio: `Horário não disponível!`
- Texto de encomenda: `Fora do horário de funcionamento: a loja precisa confirmar esta encomenda.`
- `getMyOrders` nunca devolve telefone; no máximo 20 pares `{id, code}` por chamada.
- Testes só nos pontos de risco (pedido do usuário).

## Review Focus
1. Celular em outro fuso: a regra usa o fuso da loja, não o do aparelho → caso de teste com `now` em UTC.
2. Limite exato 06:00 → aceito (05:59 bloqueia) → asserção no teste da Task 1.
3. Pedido criado antes da migração (sem `codigo_acesso`) → nunca devolvido → teste da Task 2 com código `null`.
4. `localStorage` adulterado (JSON inválido, ids repetidos) → a página não quebra e mostra vazio → leitura com `try/catch`, como o carrinho.
5. Loja que fecha depois da meia-noite: a madrugada continua bloqueando (decisão do spec: a madrugada é verificada antes do expediente).

---

### Task 1: Regra de horário compartilhada

**Files:**
- Modify: `src/features/menu/store-hours.ts`, `src/backend/shop.server.ts` (`createPickupOrder`), `src/features/menu/CheckoutDialog.tsx`
- Test: `src/test/pickup-time.test.ts`

**Interfaces:**
- Produces: `checkPickupTime(settings: ShopSettings, pickupAt: Date, now?: Date): { status: "ok" | "encomenda" | "indisponivel"; message: string }`

- [ ] **Step 1: Write the failing tests.** Expediente de seg a dom, 18:00–23:00, preparo de 40 min. `now` = quinta 04/12/2026 15:00 em SP (`2026-12-04T18:00:00Z`).
  - mesmo dia 16:00 → `indisponivel`, message `Horário não disponível!`
  - mesmo dia 19:00 → `ok`
  - sexta 05/12, 12:00 → `encomenda` (com a mensagem de encomenda)
  - sexta 03:00 → `indisponivel`; sexta 05:59 → `indisponivel`; sexta 06:00 → `encomenda`
  - daqui a 10 min → `indisponivel` (tempo de preparo)
- [ ] **Step 2:** `bunx vitest run src/test/pickup-time.test.ts` → FAIL (`checkPickupTime` não existe).
- [ ] **Step 3:** Implementar `checkPickupTime` com as regras 1–5 do spec, reaproveitando `localClock` e `storeStatus(settings, pickupAt).open`. Comparar o dia (ano-mês-dia) no fuso da loja.
- [ ] **Step 4:** `createPickupOrder` troca as checagens manuais por `checkPickupTime` e lança `message` quando `status === "indisponivel"`.
- [ ] **Step 5:** No `CheckoutDialog`, ao mudar o `datetime-local`, calcular a regra. `indisponivel` mostra o erro e desabilita "Confirmar pedido"; `encomenda` mostra um aviso.
- [ ] **Step 6:** Testes passam.

### Task 2: "Meus pedidos"

**Files:**
- Modify: `db/001-cardapio-e-retirada.sql` (`ALTER TABLE pedidos_retirada ADD COLUMN IF NOT EXISTS codigo_acesso TEXT`), `src/backend/shop.server.ts`, `src/backend/shop.functions.ts`, `src/features/menu/StorefrontPage.tsx`, `src/features/menu/CheckoutDialog.tsx`, `src/features/menu/MenuHeader.tsx`
- Create: `src/backend/my-orders.ts`, `src/features/menu/my-orders-storage.ts`, `src/routes/meus-pedidos.tsx`
- Test: `src/test/my-orders.test.ts`

**Interfaces:**
- Produces: `matchOwnedOrders<T extends { id: string; code: string | null }>(rows: T[], requested: { id: string; code: string }[]): T[]`
- Produces: `createPickupOrder` → `{ id: string; total: number; code: string }`
- Produces: `getMyOrdersFn({ data: { orders: { id: string; code: string }[] } })` → lista com `id, status, total, payment, pickupType, pickupAt, createdAt, items`
- Produces: `loadMyOrders(): {id, code}[]` e `rememberOrder(entry)` (chave `pizzas-mg-orders-v1`, máximo 20)

- [ ] **Step 1: Failing test.** `matchOwnedOrders` devolve só a linha com id **e** código iguais; código errado → vazio; linha com `code: null` → nunca devolvida.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar com comparação de tamanho fixo (`timingSafeEqual`).
- [ ] **Step 4:** Gerar o código em `createPickupOrder` (`randomBytes(16).toString("hex")`) e gravar. Criar `getMyOrdersFn` (validador zod com máximo de 20) e um SELECT sem telefone, filtrado por `matchOwnedOrders`.
- [ ] **Step 5:** O checkout chama `rememberOrder` ao confirmar e mostra o link "Acompanhar em Meus pedidos". Criar a rota `/meus-pedidos`, que lista status e itens e permite "Atualizar". Adicionar o link no menu.
- [ ] **Step 6:** Testes passam.

### Task 3: Montagem em etapas

**Files:** Modify `src/features/menu/ProductConfigurator.tsx`, `src/styles.css`

- [ ] Estado `step: 1 | 2`. Começa em 2 se o produto tiver um só tamanho.
- [ ] Etapa 1: só os tamanhos e o botão "Continuar", desabilitado sem tamanho.
- [ ] Etapa 2: resumo do tamanho com "Trocar" (volta à etapa 1), depois sabores, adicionais, observação, quantidade e "Adicionar".
- [ ] Sem teste novo (não é ponto de risco); conferir no navegador.

### Task 4: Enxugar testes
- [ ] Renomear `src/test/mobile-layout.test.tsx` para `src/test/add-to-cart.test.tsx`, mantendo só o teste do `crypto.randomUUID`.
- [ ] `bun run test` → tudo passa.

### Task 5: Verificação
- [ ] `bun run build` sem erro; o tsc só com os 8 erros antigos de `src/backend/`.
- [ ] Com banco novo, pelo IP da rede em 375×812: a montagem em 2 etapas; o horário 16:00 de hoje bloqueia; amanhã 12:00 avisa e permite o pedido; madrugada bloqueia; o pedido aparece em `/meus-pedidos`; um código adulterado no `localStorage` não mostra o pedido.
