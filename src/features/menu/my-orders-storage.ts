// Pedidos feitos neste aparelho: número + código secreto (sem login).
export type OwnedOrder = { id: string; code: string };

const KEY = "pizzas-mg-orders-v1";
const LIMIT = 20;
// Mesmo formato que o servidor exige: um registro estragado não derruba a lista toda.

export function loadMyOrders(): OwnedOrder[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((entry): entry is OwnedOrder => /^\d{1,18}$/.test(entry?.id) && /^[a-f0-9]{32}$/.test(entry?.code)).slice(0, LIMIT);
  } catch { return []; }
}

export function rememberOrder(entry: OwnedOrder) {
  const next = [entry, ...loadMyOrders().filter((saved) => saved.id !== entry.id)].slice(0, LIMIT);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* navegação privada pode bloquear */ }
}
