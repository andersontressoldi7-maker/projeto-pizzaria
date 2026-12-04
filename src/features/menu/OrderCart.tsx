import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { money, type PricedCartItem } from "./shop-types";

type Props = {
  open: boolean; onClose: () => void; items: PricedCartItem[];
  onUpdate: (key: string, quantity: number) => void; onRemove: (key: string) => void;
  onCheckout: () => void;
};

export function OrderCart({ open, onClose, items, onUpdate, onRemove, onCheckout }: Props) {
  const total = items.reduce((sum, item) => sum + item.lineTotal, 0);
  return <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
    <DialogContent className="cart-dialog max-h-[92svh] w-[calc(100%-1.4rem)] max-w-xl overflow-hidden p-0" aria-describedby="cart-description">
      <div className="cart-dialog-content max-h-[92svh] overflow-y-auto"><span className="section-eyebrow">PIZZAS M&amp;G</span><DialogTitle className="cart-title">Seu pedido</DialogTitle>
        <p id="cart-description" className="cart-subtitle">Retirada no local · pagamento na retirada</p>
        {items.length === 0 ? <p className="cart-empty">Seu pedido ainda está vazio. Escolha um sabor no cardápio.</p> : <div className="cart-lines">{items.map((item) => <div className="cart-line" key={item.key}>
          <div className="cart-line-heading"><strong>{item.quantity}× {item.label}</strong><b>{money(item.lineTotal)}</b></div>
          <p>{item.flavors.join(" · ")}</p>
          {item.extras.length > 0 && <p>Adicionais: {item.extras.join(", ")}</p>}
          {item.note && <p className="cart-note">Obs.: {item.note}</p>}
          <div className="cart-line-actions"><div className="quantity-control">
            <button type="button" disabled={item.quantity <= 1} onClick={() => onUpdate(item.key, item.quantity - 1)} aria-label={`Diminuir ${item.label}`}>−</button>
            <strong>{item.quantity}</strong><button type="button" disabled={item.quantity >= 20} onClick={() => onUpdate(item.key, item.quantity + 1)} aria-label={`Aumentar ${item.label}`}>+</button>
          </div><button type="button" className="cart-remove" onClick={() => onRemove(item.key)}>Remover</button></div>
        </div>)}</div>}
        <div className="cart-totals"><div><span>Subtotal</span><span>{money(total)}</span></div><div><span>Retirada no local</span><span>Grátis</span></div><div className="cart-grand-total"><strong>Total</strong><strong>{money(total)}</strong></div></div>
        <div className="cart-footer-actions"><button type="button" className="shop-outline-button" onClick={onClose}>Continuar escolhendo</button>
          <button type="button" className="shop-primary-button" disabled={!items.length} onClick={onCheckout}>Retirada e pagamento</button></div>
      </div>
    </DialogContent>
  </Dialog>;
}
