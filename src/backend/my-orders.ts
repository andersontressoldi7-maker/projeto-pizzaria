import { timingSafeEqual } from "node:crypto";

// Os números de pedido são sequenciais (#1, #2...): sozinhos, deixariam qualquer
// pessoa ver o pedido dos outros. Só devolvemos quando o código secreto confere.
function sameCode(stored: string | null, given: string) {
  if (!stored || !given) return false;
  const a = Buffer.from(stored);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function matchOwnedOrders<T extends { id: string; code: string | null }>(rows: T[], requested: { id: string; code: string }[]): T[] {
  return rows.filter((row) => requested.some((entry) => entry.id === row.id && sameCode(row.code, entry.code)));
}
