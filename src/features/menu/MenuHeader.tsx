import { Menu, Pizza } from "lucide-react";

const links = [
  { href: "/#inicio", label: "Início" },
  { href: "/#cardapio", label: "Cardápio" },
  { href: "/#sobre", label: "Sobre nós" },
  { href: "/meus-pedidos", label: "Meus pedidos" },
  { href: "/admin", label: "Administração" },
];

export function MenuHeader() {
  return (
    <header className="site-header">
      <nav className="site-nav" aria-label="Navegação principal">
        <a className="nav-brand" href="/#inicio" aria-label="Pizzas M&G, início">
          <Pizza aria-hidden="true" size={23} strokeWidth={1.6} />
          <span>Pizzas <strong>M&amp;G</strong></span>
        </a>
        <div className="nav-links">
          {links.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
        </div>
        <a className="nav-order" href="/#cardapio"><Pizza aria-hidden="true" size={18} /><span>Faça seu pedido</span></a>
        <details className="mobile-navigation">
          <summary aria-label="Abrir menu"><Menu aria-hidden="true" size={25} /></summary>
          {/* Tocar num link fecha o painel; o <details> sozinho continuaria aberto. */}
          <div className="mobile-navigation-panel" onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) event.currentTarget.closest("details")?.removeAttribute("open");
          }}>
            {links.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
            <a href="/#cardapio">Faça seu pedido</a>
          </div>
        </details>
      </nav>
    </header>
  );
}
