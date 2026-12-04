import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { money, priceItem, type CartItem, type ShopData, type ShopProduct } from "./shop-types";

// crypto.randomUUID só existe em HTTPS ou localhost; pelo IP da rede (http://192.168...) ele não existe
// e o botão "Adicionar" quebrava. getRandomValues funciona em qualquer contexto.
function newCartKey() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

type Props = { product: ShopProduct; shop: ShopData; onClose: () => void; onAdd: (item: CartItem) => void };

export function ProductConfigurator({ product, shop, onClose, onAdd }: Props) {
  const initialSize = product.sizes.find((size) => size.name === "Grande") ?? product.sizes[0];
  const [sizeId, setSizeId] = useState(initialSize?.id ?? "");
  const [flavorIds, setFlavorIds] = useState<string[]>([product.id]);
  const [extraIds, setExtraIds] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const [quantity, setQuantity] = useState(1);
  const size = product.sizes.find((option) => option.id === sizeId);
  const flavors = shop.products.filter((option) => option.isPizza && option.group === product.group && option.available && option.sizes.some((price) => price.id === sizeId));
  const draft: CartItem = { key: "draft", productId: product.id, sizeId, flavorIds, extraIds, note, quantity };
  const priced = priceItem(draft, shop);

  function toggleFlavor(id: string) {
    setFlavorIds((current) => {
      if (current.includes(id)) return current.length > 1 ? current.filter((value) => value !== id) : current;
      if (current.length >= (size?.maxFlavors ?? 1)) return current;
      return [...current, id];
    });
  }

  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="product-dialog max-h-[92svh] w-[calc(100%-1.4rem)] max-w-xl overflow-hidden p-0" aria-describedby="product-description">
      <div className="product-dialog-content max-h-[92svh] overflow-y-auto">
        <span className="section-eyebrow">MONTE DO SEU JEITO</span>
        <DialogTitle className="product-dialog-title">{product.name}</DialogTitle>
        <p id="product-description" className="product-dialog-description">{product.description}</p>
        {product.imageDataUrl && <img className="product-dialog-image" src={product.imageDataUrl} alt={product.name} />}

        <div className="product-option-block"><h3>{product.isPizza ? "Tamanho" : "Opção"}</h3>
          <div className="size-options">{product.sizes.map((option) => <button type="button" key={option.id}
            className={`size-option ${sizeId === option.id ? "selected" : ""}`} aria-pressed={sizeId === option.id}
            onClick={() => { setSizeId(option.id); setFlavorIds([product.id]); }}>
            <strong>{option.name}</strong><span>{product.isPizza ? `Até ${option.maxFlavors} ${option.maxFlavors === 1 ? "sabor" : "sabores"}` : ""}</span><b>{money(option.price)}</b>
          </button>)}</div>
        </div>

        {product.isPizza && <div className="product-option-block"><div className="option-heading"><h3>Sabores · escolha até {size?.maxFlavors ?? 1}</h3><span>{flavorIds.length} de {size?.maxFlavors ?? 1}</span></div>
          <div className="flavor-options">{flavors.map((flavor) => <label key={flavor.id} className="flavor-option">
            <input type="checkbox" checked={flavorIds.includes(flavor.id)} onChange={() => toggleFlavor(flavor.id)} />
            <span><strong>{flavor.name}</strong><small>{flavor.sizes.find((option) => option.id === sizeId) ? money(flavor.sizes.find((option) => option.id === sizeId)?.price ?? 0) : ""}</small></span>
          </label>)}</div>
          <p className="option-help">Em pizzas com mais de um sabor, vale o maior preço entre os sabores escolhidos.</p>
        </div>}

        {product.isPizza && shop.extras.some((extra) => extra.available) && <div className="product-option-block"><h3>Adicionais</h3>
          <div className="extra-options">{shop.extras.filter((extra) => extra.available).map((extra) => <label key={extra.id} className="extra-option">
            <input type="checkbox" checked={extraIds.includes(extra.id)} onChange={() => setExtraIds((current) => current.includes(extra.id) ? current.filter((id) => id !== extra.id) : [...current, extra.id])} />
            <span>{extra.name}</span><strong>+ {money(extra.price)}</strong>
          </label>)}</div>
        </div>}

        <div className="product-option-block"><label htmlFor="product-note"><h3>Observação</h3></label>
          <textarea id="product-note" maxLength={255} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ex.: sem cebola, bem assada" />
        </div>
        <div className="quantity-row"><span>Quantidade</span><div className="quantity-control">
          <button type="button" disabled={quantity <= 1} onClick={() => setQuantity((value) => value - 1)} aria-label="Diminuir quantidade">−</button>
          <strong>{quantity}</strong><button type="button" disabled={quantity >= 20} onClick={() => setQuantity((value) => value + 1)} aria-label="Aumentar quantidade">+</button>
        </div></div>
        <button type="button" className="shop-primary-button product-add-button" disabled={!priced} onClick={() => {
          onAdd({ ...draft, key: newCartKey() }); onClose();
        }}><span>Adicionar {quantity} {quantity === 1 ? "item" : "itens"}</span><strong>{money(priced?.lineTotal ?? 0)}</strong></button>
      </div>
    </DialogContent>
  </Dialog>;
}
