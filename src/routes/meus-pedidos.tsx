import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { getMyOrdersFn } from "@/backend/shop.functions";
import { MenuHeader } from "@/features/menu/MenuHeader";
import { loadMyOrders } from "@/features/menu/my-orders-storage";
import { money } from "@/features/menu/shop-types";

export const Route = createFileRoute("/meus-pedidos")({
  head: () => ({ meta: [{ title: "Meus pedidos | Pizzas M&G" }] }),
  component: MyOrdersPage,
});

type MyOrders = Awaited<ReturnType<typeof getMyOrdersFn>>;

const statusText: Record<string, string> = {
  recebido: "Recebido — aguardando a loja confirmar",
  confirmado: "Confirmado pela loja",
  em_preparo: "Em preparação",
  pronto: "Pronto para retirar",
  concluido: "Retirado",
  cancelado: "Cancelado",
};

function when(value: string | null) {
  return value ? new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";
}

function MyOrdersPage() {
  const [orders, setOrders] = useState<MyOrders | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    const saved = loadMyOrders();
    if (!saved.length) { setOrders([]); return; }
    try { setOrders(await getMyOrdersFn({ data: { orders: saved } })); }
    catch { setError("Não foi possível carregar seus pedidos agora. Tente atualizar."); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  return <main className="site-shell my-orders-page">
    <MenuHeader />
    <section className="my-orders">
      <span className="section-eyebrow">PEDIDOS FEITOS NESTE CELULAR</span>
      <div className="my-orders-title"><h1>Meus pedidos</h1>
        {orders?.length ? <button type="button" className="shop-outline-button" onClick={() => void refresh()}>Atualizar</button> : null}
      </div>
      {error && <p role="alert" className="checkout-error">{error}</p>}
      {orders === null && !error && <p className="my-orders-empty">Carregando…</p>}
      {orders?.length === 0 && <div className="my-orders-empty"><p>Você ainda não fez pedidos neste aparelho.</p>
        <Link to="/" hash="cardapio" className="shop-primary-button">Ver cardápio</Link></div>}
      <div className="my-orders-list">{orders?.map((order) => <article key={order.id} className={`my-order status-${order.status}`}>
        <div className="my-order-heading"><h2>Pedido #{order.id}</h2><strong>{money(order.total)}</strong></div>
        <p className="my-order-status">{statusText[order.status] ?? order.status}</p>
        <ul>{order.items.map((item, index) => item && <li key={index}>{item.quantity}× {item.label} — {item.flavors.join(" / ")}{item.extras.length ? ` · ${item.extras.join(", ")}` : ""}</li>)}</ul>
        <small>Feito em {when(order.createdAt)} · {order.pickupType === "agendado" && order.pickupAt ? `retirada ${when(order.pickupAt)}` : order.pickupAt ? `retirada por volta de ${when(order.pickupAt)}` : "retirada o quanto antes"} · pagamento na retirada</small>
      </article>)}</div>
    </section>
  </main>;
}
