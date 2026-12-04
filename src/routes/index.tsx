import { createFileRoute } from "@tanstack/react-router";
import { getShop } from "@/backend/shop.functions";
import { StorefrontPage } from "@/features/menu/StorefrontPage";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Pizzas M&G | Cardápio" },
    { name: "description", content: "Conheça os sabores, monte seu pedido e escolha a retirada na Pizzas M&G." },
    { property: "og:title", content: "Pizzas M&G | Cardápio" },
    { property: "og:description", content: "Conheça os sabores, monte seu pedido e escolha a retirada na Pizzas M&G." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: () => getShop(),
  component: IndexPage,
});

function IndexPage() {
  return <StorefrontPage shop={Route.useLoaderData()} />;
}
