import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  archiveCategoryFn, archiveProductFn, getAdminDashboard, getOrderReportFn, saveCategoryFn, saveExtraFn, saveProductFn, saveSettingsFn, saveSizeFn,
  setAvailabilityFn, setTemporaryAvailabilityFn, updateOrderStatusFn,
} from "@/backend/shop.functions";
import { money, type ShopProduct, type ShopSettings } from "@/features/menu/shop-types";
import { prepareProductImage } from "@/features/menu/product-image";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Administração | Pizzas M&G" }] }),
  component: AdminPage,
});

type Dashboard = Awaited<ReturnType<typeof getAdminDashboard>>;
type OrderReport = Awaited<ReturnType<typeof getOrderReportFn>>;
type Tab = "pedidos" | "produtos" | "horarios" | "dashboard";
type ProductForm = { id?: string | undefined; name: string; description: string; imageDataUrl: string | null; categoryId: number; available: boolean; prices: Record<string, string> };
const PASSWORD_KEY = "pizzas-mg-admin";
const toLocalInput = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};
const dayNames = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const statusNames: Record<string, string> = {
  recebido: "Recebido", confirmado: "Confirmado", em_preparo: "Em preparação",
  pronto: "Pronto", concluido: "Concluído", cancelado: "Cancelado",
};
const nextStatus: Record<string, { value: "confirmado" | "em_preparo" | "pronto" | "concluido"; label: string } | undefined> = {
  recebido: { value: "confirmado", label: "Confirmar pedido" },
  confirmado: { value: "em_preparo", label: "Iniciar preparo" },
  em_preparo: { value: "pronto", label: "Marcar como pronto" },
  pronto: { value: "concluido", label: "Concluir pedido" },
};

function AdminPage() {
  const [password, setPassword] = useState("");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [tab, setTab] = useState<Tab>("pedidos");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [productForm, setProductForm] = useState<ProductForm | null>(null);
  const [extraForm, setExtraForm] = useState({ id: undefined as number | undefined, name: "", price: "", available: true });
  const [sizeLimits, setSizeLimits] = useState<Record<string, number>>({});
  const [categoryForm, setCategoryForm] = useState<{ id?: number; name: string; order: number }>({ name: "", order: 1 });
  const [availabilityWindows, setAvailabilityWindows] = useState<Record<string, { from: string; until: string }>>({});
  const today = new Date().toLocaleDateString("en-CA");
  const [reportRange, setReportRange] = useState({ from: `${today.slice(0, 7)}-01`, to: today });
  const [report, setReport] = useState<OrderReport | null>(null);
  const [exceptionDraft, setExceptionDraft] = useState({ date: "", enabled: false, opensAt: "", closesAt: "", pauseStartsAt: "", pauseEndsAt: "", note: "" });
  const [orderFilter, setOrderFilter] = useState("andamento");

  async function refresh(pass = password) {
    const result = await getAdminDashboard({ data: { password: pass } });
    setDashboard(result);
    setAvailabilityWindows(Object.fromEntries(result.shop.products.map((product) => [product.id, {
      from: toLocalInput(product.unavailableFrom), until: toLocalInput(product.unavailableUntil),
    }])));
    setSizeLimits(Object.fromEntries(result.sizes.map((size) => [size.id, size.maxFlavors])));
    setSettings({ ...result.shop.settings, exceptions: result.shop.settings.exceptions ?? [], hours: result.shop.settings.hours.length
      ? result.shop.settings.hours.map((hour) => ({ ...hour, opensAt: hour.opensAt?.slice(0, 5) ?? null, closesAt: hour.closesAt?.slice(0, 5) ?? null,
        pauseStartsAt: hour.pauseStartsAt?.slice(0, 5) ?? null, pauseEndsAt: hour.pauseEndsAt?.slice(0, 5) ?? null }))
      : dayNames.map((_, weekday) => ({ weekday, enabled: false, opensAt: null, closesAt: null, pauseStartsAt: null, pauseEndsAt: null })) });
    return result;
  }

  useEffect(() => {
    const saved = sessionStorage.getItem(PASSWORD_KEY);
    if (!saved) return;
    setPassword(saved);
    refresh(saved).catch(() => sessionStorage.removeItem(PASSWORD_KEY));
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try { await refresh(password); sessionStorage.setItem(PASSWORD_KEY, password); }
    catch { setError("Senha incorreta ou banco ainda não configurado."); }
    finally { setBusy(false); }
  }

  async function run(action: () => Promise<unknown>) {
    setError(""); setBusy(true);
    try { await action(); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }

  function editProduct(product?: ShopProduct) {
    const prices: Record<string, string> = {};
    for (const size of product?.sizes ?? []) prices[size.id] = String(size.price).replace(".", ",");
    setProductForm({ id: product?.id, name: product?.name ?? "", description: product?.description ?? "", imageDataUrl: product?.imageDataUrl ?? null,
      categoryId: product?.categoryId ?? dashboard?.shop.categories.find((category) => category.active)?.id ?? 0,
      available: product?.available ?? true, prices });
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!productForm || !dashboard) return;
    const prices = Object.entries(productForm.prices).filter(([, value]) => value.trim()).map(([sizeId, value]) => ({ sizeId, price: Number(value.replace(",", ".")) }));
    if (!prices.length || prices.some((price) => !Number.isFinite(price.price) || price.price <= 0)) { setError("Informe pelo menos um preço válido."); return; }
    const category = dashboard.shop.categories.find((option) => option.id === productForm.categoryId);
    await run(async () => {
      await saveProductFn({ data: { password, id: productForm.id, name: productForm.name,
        description: productForm.description, imageDataUrl: productForm.imageDataUrl, categoryId: productForm.categoryId,
        isPizza: category?.group !== "bebidas", available: productForm.available, prices } });
      setProductForm(null);
    });
  }

  async function submitExtra(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(extraForm.price.replace(",", "."));
    if (!Number.isFinite(price) || price < 0) { setError("Preço inválido."); return; }
    await run(async () => {
      await saveExtraFn({ data: { password, id: extraForm.id, name: extraForm.name, price, available: extraForm.available } });
      setExtraForm({ id: undefined, name: "", price: "", available: true });
    });
  }

  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      await saveCategoryFn({ data: { password, ...categoryForm } });
      setCategoryForm({ name: "", order: (dashboard?.shop.categories.length ?? 0) + 1 });
    });
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setBusy(true);
    try { setReport(await getOrderReportFn({ data: { password, ...reportRange } })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível gerar o relatório."); }
    finally { setBusy(false); }
  }

  async function submitSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    await run(() => saveSettingsFn({ data: { password, preparationMinutes: settings.preparationMinutes,
      pickupStartsAt: settings.pickupStartsAt || null, paused: settings.paused,
      hours: settings.hours.map((hour) => ({ ...hour, opensAt: hour.opensAt || null, closesAt: hour.closesAt || null,
        pauseStartsAt: hour.pauseStartsAt || null, pauseEndsAt: hour.pauseEndsAt || null })),
      exceptions: (settings.exceptions ?? []).map((entry) => ({ ...entry, opensAt: entry.opensAt || null, closesAt: entry.closesAt || null,
        pauseStartsAt: entry.pauseStartsAt || null, pauseEndsAt: entry.pauseEndsAt || null })) } }));
  }

  function addException() {
    if (!settings || !exceptionDraft.date) { setError("Informe a data da exceção."); return; }
    if (exceptionDraft.enabled && (!exceptionDraft.opensAt || !exceptionDraft.closesAt || exceptionDraft.opensAt === exceptionDraft.closesAt)) {
      setError("Para abrir em uma data especial, informe abertura e fechamento diferentes."); return;
    }
    if (Boolean(exceptionDraft.pauseStartsAt) !== Boolean(exceptionDraft.pauseEndsAt) || exceptionDraft.pauseStartsAt && exceptionDraft.pauseStartsAt === exceptionDraft.pauseEndsAt) {
      setError("Informe início e fim diferentes para a pausa especial."); return;
    }
    const entry = { ...exceptionDraft, opensAt: exceptionDraft.enabled ? exceptionDraft.opensAt : null,
      closesAt: exceptionDraft.enabled ? exceptionDraft.closesAt : null,
      pauseStartsAt: exceptionDraft.pauseStartsAt || null, pauseEndsAt: exceptionDraft.pauseEndsAt || null };
    setSettings({ ...settings, exceptions: [...(settings.exceptions ?? []).filter((item) => item.date !== entry.date), entry].sort((a, b) => a.date.localeCompare(b.date)) });
    setExceptionDraft({ date: "", enabled: false, opensAt: "", closesAt: "", pauseStartsAt: "", pauseEndsAt: "", note: "" });
    setError("");
  }

  const orders = dashboard?.orders ?? [];
  const filteredOrders = orders.filter((order) => {
    if (orderFilter === "andamento") return !["concluido", "cancelado"].includes(order.status);
    if (orderFilter === "agendados") return order.pickupType === "agendado" && !["concluido", "cancelado"].includes(order.status);
    if (orderFilter === "todos") return true;
    return order.status === orderFilter;
  });
  const maxDailyRevenue = Math.max(1, ...(report?.daily.map((day) => day.revenue) ?? []));

  return <main className="admin-page"><header className="admin-header"><Link to="/" className="admin-brand">Pizzas M&amp;G</Link><Link to="/">Ver cardápio</Link>
    {dashboard && <button type="button" onClick={() => { sessionStorage.removeItem(PASSWORD_KEY); setDashboard(null); setPassword(""); }}>Sair</button>}</header>
    {!dashboard ? <section className="admin-login"><span className="section-eyebrow">ÁREA RESTRITA</span><h1>Entrar na administração</h1>
      <p>Use a senha de administrador configurada para esta loja.</p><form onSubmit={login}><label>Senha<input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" /></label>
        {error && <p role="alert" className="admin-error">{error}</p>}<button className="shop-primary-button" disabled={busy}>Entrar</button></form></section>
    : <div className="admin-main"><div className="admin-title-row"><div><span className="section-eyebrow">PAINEL DA LOJA</span><h1>Administração</h1></div><button type="button" onClick={() => run(async () => {})} disabled={busy}>Atualizar dados</button></div>
      <div className="admin-tabs" role="tablist" aria-label="Áreas da administração">
        {(["pedidos", "produtos", "horarios", "dashboard"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item === "horarios" ? "Horários e preparo" : item === "dashboard" ? "Resumo" : item.charAt(0).toUpperCase() + item.slice(1)}</button>)}
      </div>
      {!dashboard.setupComplete && <p role="status" className="admin-error">Falta preparar o banco local para salvar horários e pedidos. Execute <code>db/001-cardapio-e-retirada.sql</code> com a conexão administradora do PostgreSQL.</p>}
      {error && <p role="alert" className="admin-error">{error}</p>}
      {tab === "pedidos" && <section className="admin-content"><div className="admin-filter-tabs">{([
        ["andamento", "Em andamento"], ["agendados", "Encomendas e agendados"], ["concluido", "Concluídos"], ["cancelado", "Cancelados"], ["todos", "Todos"],
      ] as const).map(([id, label]) => <button type="button" key={id} className={orderFilter === id ? "active" : ""} onClick={() => setOrderFilter(id)}>{label} <span>{orders.filter((order) => id === "todos" || id === "andamento" && !["concluido", "cancelado"].includes(order.status) || id === "agendados" && order.pickupType === "agendado" || order.status === id).length}</span></button>)}</div>
        {filteredOrders.length ? <div className="admin-order-grid">{filteredOrders.map((order) => <article className="admin-order-card" key={order.id}><div className="admin-order-heading"><h3>#{order.id}</h3><span className={`order-status status-${order.status}`}>{statusNames[order.status]}</span></div>
          <p>{order.name} · {order.phone}</p><small>Feito em {new Date(order.createdAt).toLocaleString("pt-BR")}</small>
          <div className="admin-order-lines">{order.items.map((item, index) => item && <div key={index}><span>{item.quantity}× {item.label} — {item.flavors.join(" / ")}{item.extras.length ? ` · ${item.extras.join(", ")}` : ""}</span><strong>{money(item.lineTotal)}</strong>{item.note && <small>Obs.: {item.note}</small>}</div>)}</div>
          <p className="admin-order-total"><strong>{money(order.total)}</strong> · {order.payment.replaceAll("_", " ")} · {order.pickupType === "agendado" && order.pickupAt ? `retirada ${new Date(order.pickupAt).toLocaleString("pt-BR")}` : order.pickupAt ? `o quanto antes · pronto por volta das ${new Date(order.pickupAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "o quanto antes"}</p>
          <div className="admin-order-actions">{order.status !== "cancelado" && order.status !== "concluido" && <button type="button" className="admin-cancel" disabled={busy} onClick={() => { if (confirm(`Cancelar pedido #${order.id}?`)) run(() => updateOrderStatusFn({ data: { password, id: order.id, expected: order.status, next: "cancelado" } })); }}>Cancelar</button>}
            {nextStatus[order.status] && <button type="button" className="shop-primary-button" disabled={busy} onClick={() => run(() => updateOrderStatusFn({ data: { password, id: order.id, expected: order.status, next: nextStatus[order.status]!.value } }))}>{nextStatus[order.status]?.label}</button>}</div>
        </article>)}</div> : <p className="admin-empty">Nenhum pedido nesta lista.</p>}</section>}
      {tab === "produtos" && <section className="admin-content"><div className="admin-section-title"><h2>Produtos e preços</h2><button type="button" className="shop-primary-button" onClick={() => editProduct()}>Novo produto</button></div>
        <p>Altere os preços por tamanho, a disponibilidade e os produtos que aparecem no cardápio.</p>
        {productForm && <form className="admin-editor" onSubmit={submitProduct}><h3>{productForm.id ? "Editar produto" : "Novo produto"}</h3><div className="admin-form-grid"><label>Nome<input required maxLength={100} value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} /></label>
          <label>Categoria<select value={productForm.categoryId} onChange={(event) => setProductForm({ ...productForm, categoryId: Number(event.target.value), prices: {} })}>{dashboard.shop.categories.filter((category) => category.active).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label></div>
          <label>Descrição<textarea maxLength={500} value={productForm.description} onChange={(event) => setProductForm({ ...productForm, description: event.target.value })} /></label>
          <div className="admin-image-field">
            <div className="admin-image-preview">{productForm.imageDataUrl ? <img src={productForm.imageDataUrl} alt="Prévia do produto" /> : <span>Sem imagem</span>}</div>
            <div className="admin-image-controls">
              <strong>Foto do produto</strong><p>Escolha JPG, PNG ou WebP. A imagem será otimizada antes de salvar.</p>
              <label className="admin-image-pick">Escolher imagem<input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                try { setError(""); const imageDataUrl = await prepareProductImage(file); setProductForm((current) => current ? { ...current, imageDataUrl } : null); }
                catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível abrir a imagem."); }
                event.target.value = "";
              }} /></label>
              {productForm.imageDataUrl && <button type="button" className="admin-image-remove" onClick={() => setProductForm({ ...productForm, imageDataUrl: null })}>Remover imagem</button>}
            </div>
          </div>
          <div className="admin-price-grid">{dashboard.sizes.filter((size) => dashboard.shop.categories.find((category) => category.id === productForm.categoryId)?.group === "bebidas" ? size.name === "Único" : size.name !== "Único").map((size) => <label key={size.id}>Preço · {size.name}<input inputMode="decimal" placeholder="Não cadastrado" value={productForm.prices[size.id] ?? ""} onChange={(event) => setProductForm({ ...productForm, prices: { ...productForm.prices, [size.id]: event.target.value } })} /></label>)}</div>
          <label className="admin-check"><input type="checkbox" checked={productForm.available} onChange={(event) => setProductForm({ ...productForm, available: event.target.checked })} /> Disponível para pedidos</label>
          <div className="admin-form-actions"><button type="button" className="shop-outline-button" onClick={() => setProductForm(null)}>Cancelar</button><button className="shop-primary-button" disabled={busy}>Salvar produto</button></div></form>}
        <div className="admin-product-list">{dashboard.shop.products.filter((product) => product.active).map((product) => <div key={product.id} className="admin-product-row"><div><strong>{product.name}</strong><small>{product.categoryName} · {product.sizes.map((size) => `${size.name}: ${money(size.price)}`).join(" · ") || "sem preço"}</small></div>
          <span className={`availability ${product.available ? "available" : "unavailable"}`}>{product.available ? "Disponível" : "Indisponível"}</span><div className="admin-product-actions"><button type="button" onClick={() => editProduct(product)}>Editar</button><button type="button" disabled={busy} onClick={() => run(() => setAvailabilityFn({ data: { password, id: product.id, available: !product.available } }))}>{product.available ? "Indisponibilizar" : "Disponibilizar"}</button><button type="button" disabled={busy} onClick={() => { if (confirm(`Retirar ${product.name} do cardápio?`)) run(() => archiveProductFn({ data: { password, id: product.id } })); }}>Retirar</button></div></div>)}</div>
        <div className="admin-extras"><h2>Indisponibilidade temporária</h2><p>Defina um período em que cada produto ficará oculto como indisponível. Deixe os dois campos vazios para remover o período.</p><div className="admin-product-list">{dashboard.shop.products.filter((product) => product.active).map((product) => { const window = availabilityWindows[product.id] ?? { from: "", until: "" }; return <div className="admin-product-row" key={product.id}><strong>{product.name}</strong><label>De<input type="datetime-local" value={window.from} onChange={(event) => setAvailabilityWindows({ ...availabilityWindows, [product.id]: { ...window, from: event.target.value } })} /></label><label>Até<input type="datetime-local" value={window.until} onChange={(event) => setAvailabilityWindows({ ...availabilityWindows, [product.id]: { ...window, until: event.target.value } })} /></label><button type="button" disabled={busy} onClick={() => run(() => setTemporaryAvailabilityFn({ data: { password, id: product.id, from: window.from ? new Date(window.from).toISOString() : null, until: window.until ? new Date(window.until).toISOString() : null } }))}>Salvar período</button></div>; })}</div></div>
        <div className="admin-extras"><h2>Tamanhos e sabores</h2><p>Defina quantos sabores podem ser combinados em cada tamanho.</p><div className="admin-product-list">{dashboard.sizes.filter((size) => size.name !== "Único").map((size) => <div className="admin-product-row" key={size.id}><strong>{size.name}</strong><label>Máximo de sabores<input type="number" min={1} max={4} value={sizeLimits[size.id] ?? size.maxFlavors} onChange={(event) => setSizeLimits({ ...sizeLimits, [size.id]: Number(event.target.value) })} /></label><button type="button" disabled={busy} onClick={() => run(() => saveSizeFn({ data: { password, id: size.id, maxFlavors: sizeLimits[size.id] ?? size.maxFlavors } }))}>Salvar</button></div>)}</div></div>
        <div className="admin-extras"><h2>Categorias</h2><p>Cadastre, renomeie e ordene as categorias do cardápio.</p><div className="admin-product-list">{dashboard.shop.categories.map((category) => <div className="admin-product-row" key={category.id}><div><strong>{category.name}</strong><small>Posição {category.order ?? 0} · {category.active ? "ativa" : "inativa"}</small></div><div className="admin-product-actions"><button type="button" onClick={() => setCategoryForm({ id: category.id, name: category.name, order: category.order ?? 0 })}>{category.active ? "Editar" : "Reativar"}</button>{category.active && <button type="button" disabled={busy} onClick={() => { if (confirm(`Desativar a categoria ${category.name}?`)) run(() => archiveCategoryFn({ data: { password, id: category.id } })); }}>Desativar</button>}</div></div>)}</div>
          <form className="admin-editor" onSubmit={submitCategory}><h3>{categoryForm.id ? "Editar categoria" : "Nova categoria"}</h3><div className="admin-form-grid"><label>Nome<input required maxLength={60} value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} /></label><label>Ordem<input type="number" min={0} max={999} value={categoryForm.order} onChange={(event) => setCategoryForm({ ...categoryForm, order: Number(event.target.value) })} /></label></div><div className="admin-form-actions"><button type="button" className="shop-outline-button" onClick={() => setCategoryForm({ name: "", order: dashboard.shop.categories.length + 1 })}>Limpar</button><button className="shop-primary-button" disabled={busy}>Salvar categoria</button></div></form></div>
        <div className="admin-extras"><h2>Adicionais</h2><div className="admin-product-list">{dashboard.shop.extras.map((extra) => <div className="admin-product-row" key={extra.id}><div><strong>{extra.name}</strong><small>{money(extra.price)} · {extra.available ? "disponível" : "indisponível"}</small></div><button type="button" onClick={() => setExtraForm({ id: extra.id, name: extra.name, price: String(extra.price).replace(".", ","), available: extra.available })}>Editar</button></div>)}</div>
          <form className="admin-editor" onSubmit={submitExtra}><h3>{extraForm.id ? "Editar adicional" : "Novo adicional"}</h3><div className="admin-form-grid"><label>Nome<input required value={extraForm.name} onChange={(event) => setExtraForm({ ...extraForm, name: event.target.value })} /></label><label>Preço<input required inputMode="decimal" value={extraForm.price} onChange={(event) => setExtraForm({ ...extraForm, price: event.target.value })} /></label></div><label className="admin-check"><input type="checkbox" checked={extraForm.available} onChange={(event) => setExtraForm({ ...extraForm, available: event.target.checked })} /> Disponível</label><button className="shop-primary-button" disabled={busy}>Salvar adicional</button></form></div>
      </section>}
      {tab === "horarios" && settings && <section className="admin-content"><form className="admin-editor" onSubmit={submitSettings}><h2>Horários e preparo</h2><p>O aviso de aberto ou fechado usa o fuso de São Paulo e os horários abaixo.</p>
        <div className="admin-form-grid"><label>Preparo mínimo (minutos)<input type="number" min={0} max={240} value={settings.preparationMinutes} onChange={(event) => setSettings({ ...settings, preparationMinutes: Number(event.target.value) })} /></label><label>Retirada a partir de<input type="time" value={settings.pickupStartsAt ?? ""} onChange={(event) => setSettings({ ...settings, pickupStartsAt: event.target.value || null })} /></label></div>
        <label className="admin-check"><input type="checkbox" checked={settings.paused} onChange={(event) => setSettings({ ...settings, paused: event.target.checked })} /> Pausar novos pedidos manualmente</label>
        <div className="admin-hours-list">{settings.hours.map((hour) => <div key={hour.weekday} className="admin-hours-row"><label className="admin-check"><input type="checkbox" checked={hour.enabled} onChange={(event) => setSettings({ ...settings, hours: settings.hours.map((item) => item.weekday === hour.weekday ? { ...item, enabled: event.target.checked } : item) })} /> {dayNames[hour.weekday]}</label>
          <label>Abre<input type="time" disabled={!hour.enabled} value={hour.opensAt ?? ""} onChange={(event) => setSettings({ ...settings, hours: settings.hours.map((item) => item.weekday === hour.weekday ? { ...item, opensAt: event.target.value || null } : item) })} /></label><label>Fecha<input type="time" disabled={!hour.enabled} value={hour.closesAt ?? ""} onChange={(event) => setSettings({ ...settings, hours: settings.hours.map((item) => item.weekday === hour.weekday ? { ...item, closesAt: event.target.value || null } : item) })} /></label><label>Pausa começa<input type="time" disabled={!hour.enabled} value={hour.pauseStartsAt ?? ""} onChange={(event) => setSettings({ ...settings, hours: settings.hours.map((item) => item.weekday === hour.weekday ? { ...item, pauseStartsAt: event.target.value || null } : item) })} /></label><label>Pausa termina<input type="time" disabled={!hour.enabled} value={hour.pauseEndsAt ?? ""} onChange={(event) => setSettings({ ...settings, hours: settings.hours.map((item) => item.weekday === hour.weekday ? { ...item, pauseEndsAt: event.target.value || null } : item) })} /></label></div>)}</div>
        <div className="admin-extras"><h3>Datas excepcionais</h3><p>Cadastre feriados, fechamentos ou horários diferentes. As alterações entram em vigor ao salvar os horários.</p><div className="admin-product-list">{(settings.exceptions ?? []).map((entry) => <div className="admin-product-row" key={entry.date}><strong>{new Date(`${entry.date}T12:00:00`).toLocaleDateString("pt-BR")}</strong><span>{entry.enabled ? `${entry.opensAt}–${entry.closesAt}` : "Fechado"}{entry.note ? ` · ${entry.note}` : ""}</span><button type="button" onClick={() => setSettings({ ...settings, exceptions: (settings.exceptions ?? []).filter((item) => item.date !== entry.date) })}>Remover</button></div>)}</div><div className="admin-editor"><div className="admin-form-grid"><label>Data<input type="date" value={exceptionDraft.date} onChange={(event) => setExceptionDraft({ ...exceptionDraft, date: event.target.value })} /></label><label className="admin-check"><input type="checkbox" checked={exceptionDraft.enabled} onChange={(event) => setExceptionDraft({ ...exceptionDraft, enabled: event.target.checked })} /> Abrir nesta data</label><label>Abre<input type="time" disabled={!exceptionDraft.enabled} value={exceptionDraft.opensAt} onChange={(event) => setExceptionDraft({ ...exceptionDraft, opensAt: event.target.value })} /></label><label>Fecha<input type="time" disabled={!exceptionDraft.enabled} value={exceptionDraft.closesAt} onChange={(event) => setExceptionDraft({ ...exceptionDraft, closesAt: event.target.value })} /></label><label>Pausa começa<input type="time" disabled={!exceptionDraft.enabled} value={exceptionDraft.pauseStartsAt} onChange={(event) => setExceptionDraft({ ...exceptionDraft, pauseStartsAt: event.target.value })} /></label><label>Pausa termina<input type="time" disabled={!exceptionDraft.enabled} value={exceptionDraft.pauseEndsAt} onChange={(event) => setExceptionDraft({ ...exceptionDraft, pauseEndsAt: event.target.value })} /></label><label>Observação<input maxLength={120} value={exceptionDraft.note} onChange={(event) => setExceptionDraft({ ...exceptionDraft, note: event.target.value })} /></label></div><button type="button" className="shop-outline-button" onClick={addException}>Adicionar data especial</button></div></div>
        <button className="shop-primary-button" disabled={busy}>Salvar horários</button></form></section>}
      {tab === "dashboard" && <section className="admin-content"><form className="admin-editor" onSubmit={submitReport}><h2>Dashboard e relatórios</h2><p>Os valores de faturamento consideram pedidos concluídos no período.</p><div className="admin-form-grid"><label>De<input type="date" required value={reportRange.from} onChange={(event) => setReportRange({ ...reportRange, from: event.target.value })} /></label><label>Até<input type="date" required value={reportRange.to} onChange={(event) => setReportRange({ ...reportRange, to: event.target.value })} /></label></div><button className="shop-primary-button" disabled={busy}>Gerar relatório</button></form>
        {report && <><div className="admin-stats"><div><span>Pedidos no período</span><strong>{report.summary.orders}</strong></div><div><span>Em andamento</span><strong>{report.summary.in_progress}</strong></div><div><span>Concluídos / cancelados</span><strong>{report.summary.completed} / {report.summary.cancelled}</strong></div><div><span>Faturamento concluído</span><strong>{money(report.summary.revenue)}</strong></div><div><span>Ticket médio</span><strong>{money(report.summary.average_ticket)}</strong></div></div>
          <div className="admin-extras"><h3>Vendas por dia</h3>{report.daily.length ? report.daily.map((day) => <div className="admin-product-row" key={day.date}><span>{new Date(`${day.date}T12:00:00`).toLocaleDateString("pt-BR")}</span><span>{day.orders} pedidos</span><strong>{money(day.revenue)}</strong><div aria-label={`Faturamento ${money(day.revenue)}`} style={{ height: 8, width: `${Math.max(2, day.revenue / maxDailyRevenue * 100)}%`, background: "var(--shop-accent, #c8783b)", borderRadius: 8 }} /></div>) : <p>Nenhum pedido no período.</p>}</div>
          <div className="admin-extras"><h3>Formas de pagamento</h3>{report.payments.map((entry) => <div className="admin-product-row" key={entry.payment}><strong>{entry.payment.replaceAll("_", " ")}</strong><span>{entry.orders} pedidos</span><span>{money(entry.revenue)} concluídos</span></div>)}</div>
          <div className="admin-extras"><h3>Produtos mais pedidos</h3>{report.products.length ? report.products.map((entry) => <div className="admin-product-row" key={entry.name}><strong>{entry.name}</strong><span>{entry.quantity} unidades</span></div>) : <p>Sem itens no período.</p>}</div>
          <div className="admin-extras"><h3>Horários de maior movimento</h3>{report.busyHours.length ? report.busyHours.map((entry) => <div className="admin-product-row" key={entry.hour}><strong>{entry.hour}</strong><span>{entry.orders} pedidos</span></div>) : <p>Sem pedidos no período.</p>}</div></>}</section>}
    </div>}
  </main>;
}
