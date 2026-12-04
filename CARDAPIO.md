# Cardápio interativo

O cliente pode escolher uma categoria, abrir um produto, selecionar tamanho, combinar
sabores, incluir adicionais, escrever observações e ajustar a quantidade. O carrinho
fica salvo neste navegador. Em pizzas com vários sabores, o valor é o maior preço
entre os sabores selecionados, somado aos adicionais. O servidor recalcula o valor
antes de registrar o pedido.

## Preparar o banco local

Execute `db/001-cardapio-e-retirada.sql` **uma vez** no banco `banco_cardapio`,
usando a conexão que criou as tabelas no Navicat. O usuário `cardapio_app` do site
não tem permissão para criar tabelas. O arquivo cria as tabelas necessárias e concede
ao usuário do site os acessos para usá-las.

Até essa etapa, o cardápio permanece visível, mas o checkout não recebe pedidos.
Não há horário real cadastrado de fábrica, para não anunciar um horário inventado.

## Administração

Abra `/admin` e entre com a senha definida em `ADMIN_PASSWORD` no `.env`. No painel:

- **Produtos:** cadastre pizzas e bebidas, altere preços por tamanho, disponibilidade,
  adicionais e número máximo de sabores.
- **Horários e preparo:** configure cada dia da semana, o tempo mínimo, o início da
  retirada e a pausa manual.
- **Pedidos:** confirme, inicie o preparo, marque como pronto, conclua ou cancele.
- **Resumo:** veja os totais dos pedidos recentes.

Os pedidos são para retirada no local. A forma de pagamento é escolhida no checkout,
mas o pagamento ocorre na retirada. O site não cobra online. O envio por WhatsApp
fica para quando o número da loja for cadastrado.
