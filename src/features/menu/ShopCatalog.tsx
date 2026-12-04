import { Clock3, Flame, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { money, type ShopData, type ShopGroup, type ShopProduct } from "./shop-types";
import { storeStatus } from "./store-hours";

const tabs: { id: ShopGroup; label: string }[] = [
  { id: "salgadas", label: "Pizzas salgadas" },
  { id: "doces", label: "Pizzas doces" },
  { id: "bebidas", label: "Bebidas" },
];

type Props = { shop: ShopData; onSelect: (product: ShopProduct) => void; onViewOrder: () => void; cartCount: number };

export function ShopCatalog({ shop, onSelect, onViewOrder, cartCount }: Props) {
  const [active, setActive] = useState<ShopGroup>("salgadas");
  const [, setTick] = useState(0);
  // O aviso acompanha a hora local mesmo se a página ficar aberta.
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const status = storeStatus(shop.settings);
  const products = shop.products.filter((product) => product.group === active);

  return <section id="cardapio" className="menu-section shop-section" aria-labelledby="menu-title">
    <div className="menu-introduction">
      <span className="section-eyebrow">ESCOLHA SEU FAVORITO</span>
      <h2 id="menu-title">Nosso <em>cardápio</em></h2>
      <p>Escolha seu sabor, personalize a pizza e veja o valor antes de pedir.</p>
    </div>
    <div className="shop-catalog-wrap">
      <div className={`shop-status ${status.open ? "is-open" : "is-closed"}`} role="status">
        <span className="shop-status-dot" />
        <strong>{status.text}</strong>
      </div>
      <div className="shop-meta"><span><Clock3 size={16} /> Preparo mínimo {shop.settings.preparationMinutes} min</span><span>Pagamento na retirada</span><span>Pix, cartão ou dinheiro</span></div>
      <div className="shop-tabs" role="tablist" aria-label="Categorias do cardápio">
        {tabs.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={active === tab.id}
          className={active === tab.id ? "active" : ""} onClick={() => setActive(tab.id)}>
          {tab.label} <span>{shop.products.filter((product) => product.group === tab.id).length}</span>
        </button>)}
      </div>
      <div role="tabpanel" className="shop-panel">
        <div className="shop-panel-heading"><div><span className="section-eyebrow">DO FORNO PARA A SUA MESA</span><h3>{tabs.find((tab) => tab.id === active)?.label}</h3></div>
          {active !== "bebidas" && <p>Escolha o tamanho e combine sabores. O preço de uma pizza com vários sabores é o maior preço entre os escolhidos.</p>}
        </div>
        {products.length ? <div className="shop-product-grid">{products.map((product) => {
          const starting = product.sizes.length ? Math.min(...product.sizes.map((size) => size.price)) : null;
          return <button key={product.id} type="button" className="shop-product" disabled={!product.available || starting === null}
            onClick={() => onSelect(product)} aria-label={`${product.name}, ${product.available ? `a partir de ${starting === null ? "preço não cadastrado" : money(starting)}` : "indisponível"}`}>
            <div className="shop-product-top"><span className={`availability ${product.available && starting !== null ? "available" : "unavailable"}`}>{product.available && starting !== null ? "● Disponível" : "● Indisponível"}</span><span className={`shop-product-art ${product.imageDataUrl ? "has-image" : ""}`} aria-hidden="true">{product.imageDataUrl ? <img src={product.imageDataUrl} alt="" loading="lazy" /> : active === "bebidas" ? "🥤" : "🍕"}</span></div>
            <h4>{product.name}</h4><p>{product.description}</p>
            <div className="shop-product-bottom"><span>{starting === null ? "Preço a cadastrar" : <>a partir de <strong>{money(starting)}</strong></>}</span><span className="shop-product-arrow">↗</span></div>
          </button>;
        })}</div> : <div className="shop-empty"><Flame size={26} /><h4>Novidades chegando</h4><p>Os produtos desta categoria serão cadastrados pela administração.</p></div>}
      </div>
    </div>
    {cartCount > 0 && <button type="button" className="cart-floating" onClick={onViewOrder}>
      <span className="cart-floating-count">{cartCount}</span><ShoppingBag size={19} /><strong>Ver pedido</strong>
    </button>}
  </section>;
}
