# Publicar na Vercel com PostgreSQL da Aiven

O projeto é full-stack: a Vercel hospeda a interface e as funções de servidor TanStack Start. O Render não é necessário nessa configuração.

## Variáveis na Vercel

Em **Project Settings → Environment Variables**, configure `DATABASE_URL` e `ADMIN_PASSWORD` para Production. Só configure Preview se quiser que as versões de teste usem um banco separado; não aponte previews para os dados de produção.

- `DATABASE_URL`: URI PostgreSQL copiada da Aiven, com o database `pizzas-mg` e `?sslmode=require`.
- `ADMIN_PASSWORD`: senha usada para entrar na administração do cardápio.

Mantenha essas variáveis sem o prefixo `VITE_`, para que não sejam incluídas no JavaScript do navegador. Não coloque os valores no Git.

O pool do PostgreSQL usa uma conexão por instância Vercel para reduzir o consumo do limite de conexões da Aiven.

Confira o nome do database no fim da URI da Aiven. Se a URI terminar em `/defaultdb`, ela aponta para `defaultdb`; para usar `pizzas-mg`, use a URI do database `pizzas-mg`.

## Banco novo

Na primeira requisição ao app, o servidor executa `db/schema.sql`, `db/seed.sql`, `db/001-cardapio-e-retirada.sql` e `db/002-demo-data.sql` automaticamente. O esquema só é criado se ainda não existir; as migrações podem ser reaplicadas e um marcador impede duplicar os pedidos de demonstração. Um bloqueio advisory do PostgreSQL serializa a inicialização se várias instâncias iniciarem juntas.

O usuário PostgreSQL de `DATABASE_URL` precisa ter permissão para criar tabelas, tipos e índices. O usuário administrador `avnadmin` da Aiven atende a esse requisito.

## Deploy

Importe o repositório no Vercel. A configuração `vercel.json` identifica TanStack Start, e o build seleciona Nitro para Vercel automaticamente. Depois de cadastrar as variáveis e preparar o banco, faça um deploy de produção.
