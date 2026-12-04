import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { money, type PricedCartItem, type ShopSettings } from "./shop-types";
import { checkPickupTime, describePickup, firstPickupTime, shopLocalDateTimeToIso, storeStatus, type PickupCheck } from "./store-hours";

function checkTypedPickup(value: string, settings: ShopSettings): PickupCheck | null {
  if (!value) return null;
  try { return checkPickupTime(settings, new Date(shopLocalDateTimeToIso(value, settings.timezone))); }
  catch { return { status: "indisponivel", message: "Informe um dia e horário de retirada válido." }; }
}

type Payment = "pix" | "cartao_credito" | "cartao_debito" | "dinheiro";
type Props = {
  open: boolean; onClose: () => void; items: PricedCartItem[]; settings: ShopSettings;
  onConfirm: (input: { name: string; phone: string; pickupType: "quanto_antes" | "agendado"; pickupAt?: string | undefined; payment: Payment }) => Promise<{ id: string; total: number }>;
};

const methods: { id: Payment; label: string }[] = [
  { id: "pix", label: "Pix" }, { id: "cartao_credito", label: "Cartão de crédito" },
  { id: "cartao_debito", label: "Cartão de débito" }, { id: "dinheiro", label: "Dinheiro" },
];

export function CheckoutDialog({ open, onClose, items, settings, onConfirm }: Props) {
  const status = storeStatus(settings);
  // RF10: "o quanto antes" só quando o preparo termina antes de a loja fechar.
  const first = firstPickupTime(settings);
  const asapAvailable = status.open && Boolean(first?.sameShift);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupType, setPickupType] = useState<"quanto_antes" | "agendado">(asapAvailable ? "quanto_antes" : "agendado");
  const [pickupAt, setPickupAt] = useState("");
  const [payment, setPayment] = useState<Payment>("pix");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<{ id: string; total: number } | null>(null);
  const total = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const pickupCheck = pickupType === "agendado" ? checkTypedPickup(pickupAt, settings) : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await onConfirm({ name, phone, pickupType,
        pickupAt: pickupType === "agendado" ? shopLocalDateTimeToIso(pickupAt, settings.timezone) : undefined, payment });
      setConfirmed(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível registrar o pedido.");
    } finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
    <DialogContent className="checkout-dialog max-h-[92svh] w-[calc(100%-1.4rem)] max-w-xl overflow-hidden p-0" aria-describedby="checkout-description">
      <div className="checkout-dialog-content max-h-[92svh] overflow-y-auto">
        {confirmed ? <div className="checkout-confirmed"><span className="checkout-confirmed-icon">✓</span><DialogTitle>Pedido #{confirmed.id} registrado</DialogTitle>
          <p>O pedido apareceu na administração da loja. Aguarde a confirmação antes de ir retirar.</p>
          <strong>{money(confirmed.total)}</strong><Link to="/meus-pedidos" className="shop-primary-button">Acompanhar em Meus pedidos</Link><button type="button" className="shop-outline-button" onClick={onClose}>Voltar ao cardápio</button>
        </div> : <><span className="section-eyebrow">ÚLTIMA ETAPA</span><DialogTitle className="cart-title">Retirada e pagamento</DialogTitle>
          <p id="checkout-description" className="cart-subtitle">O pagamento é feito na retirada. Nada é cobrado agora.</p>
          <form onSubmit={submit} className="checkout-form">
            <h3>Seus dados</h3><div className="checkout-fields"><label>Nome<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Como devemos chamar você" /></label>
              <label>Telefone (WhatsApp)<input required inputMode="tel" maxLength={20} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(55) 99999-0000" /></label></div>
            <h3>Quando retirar</h3>
            <div className="checkout-choices"><label className={pickupType === "quanto_antes" ? "selected" : ""}><input type="radio" name="pickup" value="quanto_antes" checked={pickupType === "quanto_antes"} disabled={!asapAvailable} onChange={() => setPickupType("quanto_antes")} /><span><strong>O quanto antes</strong><small>{asapAvailable && first ? `Fica pronto ${describePickup(first.at, settings)} (preparo de ${settings.preparationMinutes} min)`
                : status.open ? "Não dá mais tempo de preparar hoje" : "Disponível com a loja aberta"}</small></span></label>
              <label className={pickupType === "agendado" ? "selected" : ""}><input type="radio" name="pickup" value="agendado" checked={pickupType === "agendado"} disabled={!status.configured || settings.paused} onChange={() => setPickupType("agendado")} /><span><strong>Agendar horário ou encomenda</strong><small>Escolha o dia e a hora de retirada</small></span></label></div>
            {pickupType === "agendado" && first && <p className="checkout-hint">Primeiro horário disponível: {describePickup(first.at, settings)}.</p>}
            {pickupType === "agendado" && <label className="checkout-schedule">Dia e horário (São Paulo)<input required type="datetime-local" value={pickupAt} onChange={(event) => setPickupAt(event.target.value)} /></label>}
            {pickupCheck && pickupCheck.status !== "ok" && <p role="alert" className={pickupCheck.status === "encomenda" ? "checkout-warning" : "checkout-error"}>{pickupCheck.message}</p>}
            <h3>Forma de pagamento</h3><div className="payment-choices">{methods.map((method) => <label key={method.id} className={payment === method.id ? "selected" : ""}><input type="radio" name="payment" value={method.id} checked={payment === method.id} onChange={() => setPayment(method.id)} />{method.label}</label>)}</div>
            <p className="payment-help">O pagamento é feito na retirada. Nada é cobrado agora.</p>
            <div className="checkout-summary"><span>{items.reduce((sum, item) => sum + item.quantity, 0)} itens</span><strong>{money(total)}</strong></div>
            {error && <p className="checkout-error" role="alert">{error}</p>}
            {!status.configured && <p className="checkout-error" role="status">A loja ainda precisa configurar os horários para receber pedidos.</p>}
            <button type="submit" className="shop-primary-button checkout-submit" disabled={busy || !status.configured || settings.paused || !items.length || pickupCheck?.status === "indisponivel"}>{busy ? "Registrando..." : "Confirmar pedido"}<strong>{money(total)}</strong></button>
          </form></>}
      </div>
    </DialogContent>
  </Dialog>;
}
