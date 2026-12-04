# Desenho: montagem em etapas, horário validado e "Meus pedidos"

Aprovado na conversa em 04/12/2026.

## Por quê
O cliente pede pelo celular. A montagem da pizza era uma tela longa, o horário só era recusado no fim (no servidor) e o cliente não tinha como acompanhar o pedido depois de fazê-lo.

## Objetivos
1. **Montagem em etapas:** 1) tamanho; 2) sabores, adicionais, observação e quantidade.
2. **Horário validado ao escolher**, com a mesma regra no site e no servidor.
3. **"Meus pedidos":** o cliente vê o status dos pedidos feitos naquele aparelho.

## Fora do escopo
Login de cliente; notificações; envio por WhatsApp; o "filtro doces/salgadas" (não reproduzido; o usuário avisa se reaparecer).

## Anti-objetivo
"Meus pedidos" nunca pode expor pedidos de outra pessoa. Os números são sequenciais (#1, #2), então o número sozinho não pode dar acesso.

## Regra de horário (agendado)
Na ordem:
1. Data inválida, antes do tempo de preparo ou a mais de 30 dias → indisponível.
2. Entre 00:00 e 05:59 no fuso da loja (madrugada) → "Horário não disponível!".
3. Dentro do expediente → ok.
4. Fora do expediente **no mesmo dia** do pedido → "Horário não disponível!".
5. Fora do expediente **em outro dia** (encomenda) → aceito, com o aviso "Fora do horário de funcionamento: a loja precisa confirmar esta encomenda".

Uma função pura em `store-hours.ts` decide; o checkout a usa ao mudar o campo, e `createPickupOrder` a usa antes de gravar.
*Decisão do Claude:* "encomenda" = retirada em outro dia; madrugada = 00h–06h.

## Meus pedidos
- **Abordagens:** (a) número + telefone; (b) código secreto por pedido guardado no aparelho. **Escolhida: (b)**, porque telefone se adivinha e (b) não exige login.
- `pedidos_retirada` ganha a coluna `codigo_acesso` (migração idempotente). O servidor gera o código com `crypto.randomBytes` ao criar o pedido e o devolve.
- O site guarda `{id, codigo}` no `localStorage` (no máximo 20).
- A função de servidor `getMyOrders` recebe esses pares e devolve só os pedidos cujo código confere: status, itens, total e retirada, **sem telefone**.
- Rota `/meus-pedidos`, com link no menu e na confirmação do pedido.

## Testes (só pontos de risco)
- Regra de horário (casos 2, 3, 4 e 5).
- Conferência do código em "Meus pedidos" (código errado não devolve o pedido).
- Botão "Adicionar" sem `crypto.randomUUID` (já existe).
- Sai: os testes de layout do menu e do botão de fechar.
