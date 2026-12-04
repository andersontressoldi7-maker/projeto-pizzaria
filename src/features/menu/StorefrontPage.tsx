import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { createPickupOrderFn } from "@/backend/shop.functions";
import pizzaImage from "@/assets/pizza-editorial.jpg";
import { MenuHeader } from "./MenuHeader";
import { MenuIntro } from "./MenuIntro";
import { ShopCatalog } from "./ShopCatalog";
import { ProductConfigurator } from "./ProductConfigurator";
import { OrderCart } from "./OrderCart";
import { CheckoutDialog } from "./CheckoutDialog";
import { rememberOrder } from "./my-orders-storage";
import { priceItem, type CartItem, type ShopData, type ShopProduct } from "./shop-types";

const CART_KEY = "pizzas-mg-cart-v1";

export function StorefrontPage({ shop }: { shop: ShopData }) {
  const [selected, setSelected] = useState<ShopProduct | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CART_KEY) ?? "[]");
      if (Array.isArray(saved)) setCart(saved.filter((item) => item && typeof item.key === "string"
        && typeof item.productId === "string" && typeof item.sizeId === "string"
        && Array.isArray(item.flavorIds) && Array.isArray(item.extraIds)
        && Number.isInteger(item.quantity) && typeof item.note === "string").slice(0, 20));
    } catch { /* Um carrinho antigo inválido começa vazio. */ }
    setCartReady(true);
  }, []);
  useEffect(() => {
    if (!cartReady) return;
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* Navegação privada pode bloquear o armazenamento. */ }
  }, [cart, cartReady]);

  const priced = useMemo(() => cart.map((item) => priceItem(item, shop)).filter((item) => item !== null), [cart, shop]);
  const total = priced.reduce((sum, item) => sum + item.lineTotal, 0);
  const count = priced.reduce((sum, item) => sum + item.quantity, 0);
  const staleCount = cart.length - priced.length;

  return <main className="site-shell">
    <MenuHeader />
    <MenuIntro />
    <div className="flavor-strip" aria-hidden="true">
      {/* Cada frase fica inteira na mesma linha; no celular elas quebram como blocos. */}
      {["FEITA PARA COMPARTILHAR", "SABOR EM CADA FATIA", "PIZZAS M&G"].map((phrase) => <b key={phrase}><span>✦</span>{phrase}</b>)}<span>✦</span>
    </div>
    {staleCount > 0 && <div className="cart-stale" role="status">Alguns itens salvos ficaram indisponíveis e não entram no total. <button type="button" onClick={() => setCart(priced.map(({ key, productId, sizeId, flavorIds, extraIds, quantity, note }) => ({ key, productId, sizeId, flavorIds, extraIds, quantity, note })))}>Remover indisponíveis</button></div>}
    <ShopCatalog shop={shop} onSelect={setSelected} onViewOrder={() => setCartOpen(true)} cartCount={count} />
    <section id="sobre" className="story-section" aria-labelledby="story-title">
      <div className="story-image"><img src={pizzaImage} alt="Pizza assada com ingredientes frescos" loading="eager" /></div>
      <div className="story-copy"><span className="section-eyebrow">PIZZAS M&amp;G</span>
        <h2 id="story-title">Toda boa história começa <em>à mesa.</em></h2>
        <p>Uma pizza, várias fatias e um motivo para reunir todo mundo. Acreditamos que os melhores momentos acontecem quando a gente desacelera, se senta à mesa e compartilha algo gostoso.</p>
        <div className="story-beliefs">
          <article><h3>O que nos move</h3><p>Ver a mesa cheia, as conversas fluindo e cada fatia aproximando quem está junto.</p></article>
          <article><h3>Nosso propósito</h3><p>Levar sabor para os encontros do dia a dia e transformar refeições simples em boas lembranças.</p></article>
        </div>
        <p className="story-signoff">Pizzas M&amp;G. Feita para compartilhar.</p>
        <a href="#cardapio">Voltar ao cardápio</a></div>
    </section>
    <footer className="site-footer"><div><strong>Pizzas M&amp;G</strong><span>Delivery &amp; sabor</span></div><Link to="/admin">Administração</Link></footer>
    {selected && <ProductConfigurator key={selected.id} product={selected} shop={shop} onClose={() => setSelected(null)}
      onAdd={(item) => setCart((current) => [...current, item])} />}
    <OrderCart open={cartOpen} onClose={() => setCartOpen(false)} items={priced}
      onUpdate={(key, quantity) => setCart((current) => current.map((item) => item.key === key ? { ...item, quantity } : item))}
      onRemove={(key) => setCart((current) => current.filter((item) => item.key !== key))}
      onCheckout={() => { setCartOpen(false); setCheckoutOpen(true); }} />
    {checkoutOpen && <CheckoutDialog open onClose={() => setCheckoutOpen(false)} items={priced} settings={shop.settings}
      onConfirm={async (form) => {
        const result = await createPickupOrderFn({ data: { ...form, items: cart.filter((item) => priced.some((price) => price.key === item.key)) } });
        rememberOrder({ id: result.id, code: result.code });
        setCart([]);
        return result;
      }} />}
    {count > 0 && <button type="button" className="order-bar" onClick={() => setCartOpen(true)}>
      <span>{count} {count === 1 ? "item" : "itens"}</span><strong>Ver pedido</strong><b>{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(total)}</b>
    </button>}
  </main>;
}
