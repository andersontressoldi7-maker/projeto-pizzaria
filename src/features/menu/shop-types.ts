export type ShopGroup = "salgadas" | "doces" | "bebidas";

export type ShopSize = {
  id: string;
  name: string;
  price: number;
  maxFlavors: number;
};

export type ShopProduct = {
  id: string;
  name: string;
  description: string;
  imageDataUrl: string | null;
  categoryId: number;
  categoryName: string;
  group: ShopGroup;
  isPizza: boolean;
  available: boolean;
  unavailableFrom?: string | null;
  unavailableUntil?: string | null;
  active: boolean;
  sizes: ShopSize[];
};

export type ShopCategory = { id: number; name: string; group: ShopGroup; order?: number; active?: boolean };
export type ShopExtra = { id: number; name: string; price: number; available: boolean };
export type ShopHours = { weekday: number; enabled: boolean; opensAt: string | null; closesAt: string | null; pauseStartsAt?: string | null; pauseEndsAt?: string | null };
export type ShopException = { date: string; enabled: boolean; opensAt: string | null; closesAt: string | null; pauseStartsAt: string | null; pauseEndsAt: string | null; note: string };
export type ShopSettings = {
  preparationMinutes: number;
  pickupStartsAt: string | null;
  paused: boolean;
  timezone: string;
  hours: ShopHours[];
  exceptions?: ShopException[];
};

export type ShopData = {
  products: ShopProduct[];
  categories: ShopCategory[];
  extras: ShopExtra[];
  settings: ShopSettings;
};

export type CartItem = {
  key: string;
  productId: string;
  sizeId: string;
  flavorIds: string[];
  extraIds: number[];
  quantity: number;
  note: string;
};

export type PricedCartItem = CartItem & {
  label: string;
  flavors: string[];
  extras: string[];
  unitPrice: number;
  lineTotal: number;
};

export const money = (value: number) => new Intl.NumberFormat("pt-BR", {
  style: "currency", currency: "BRL", minimumFractionDigits: 2,
}).format(value);

export function productGroup(category: string, isPizza: boolean): ShopGroup {
  if (!isPizza) return "bebidas";
  return category.toLocaleLowerCase("pt-BR").includes("doce") ? "doces" : "salgadas";
}

export function priceItem(item: CartItem, shop: ShopData): PricedCartItem | null {
  const product = shop.products.find((candidate) => candidate.id === item.productId);
  if (!product || !product.active || !product.available) return null;
  const size = product.sizes.find((candidate) => candidate.id === item.sizeId);
  if (!size) return null;
  const selected = item.flavorIds.length ? item.flavorIds : [product.id];
  if (!product.isPizza && (selected.length !== 1 || selected[0] !== product.id || item.extraIds.length)) return null;
  const flavors = selected.map((id) => shop.products.find((candidate) => candidate.id === id));
  if (flavors.some((flavor) => !flavor || !flavor.active || !flavor.available || flavor.group !== product.group)) return null;
  if (selected.length > size.maxFlavors || new Set(selected).size !== selected.length) return null;
  const flavorPrices = flavors.map((flavor) => flavor?.sizes.find((option) => option.id === size.id)?.price);
  if (flavorPrices.some((price) => price === undefined)) return null;
  const extras = item.extraIds.map((id) => shop.extras.find((extra) => extra.id === id));
  if (new Set(item.extraIds).size !== item.extraIds.length || extras.some((extra) => !extra || !extra.available)) return null;
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) return null;
  const unitPrice = Math.max(...(flavorPrices as number[])) + extras.reduce((sum, extra) => sum + (extra?.price ?? 0), 0);
  return {
    ...item, label: product.isPizza ? `Pizza ${size.name.toLocaleLowerCase("pt-BR")}` : product.name,
    flavors: flavors.map((flavor) => flavor?.name ?? ""), extras: extras.map((extra) => extra?.name ?? ""),
    unitPrice, lineTotal: unitPrice * item.quantity,
  };
}
