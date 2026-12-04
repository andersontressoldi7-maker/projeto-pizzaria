import { ArrowDown, Flame } from "lucide-react";

export function MenuIntro() {
  return (
    <section id="inicio" className="hero" aria-labelledby="hero-title">
      <div className="hero-picture" aria-hidden="true" />
      <div className="hero-slices" aria-hidden="true">
        <div className="hero-slice hero-slice-left" />
        <div className="hero-slice hero-slice-center" />
        <div className="hero-slice hero-slice-right" />
      </div>
      <div className="hero-medallion-mask" aria-hidden="true" />
      <div className="hero-desktop-final" aria-hidden="true" />
      <div className="hero-vignette" aria-hidden="true" />
      <div className="oven-glow" aria-hidden="true" />
      <div className="embers" aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => <i key={index} />)}
      </div>
      <div className="hero-content">
        <span className="hero-kicker"><Flame size={17} aria-hidden="true" /> A magia começa no forno</span>
        <h1 id="hero-title" className="hero-title"><span>Pizzas</span><strong>M&amp;G</strong></h1>
        <div className="hero-ribbon">Delivery &amp; sabor</div>
        <p className="hero-description">Sabores para compartilhar, momentos para lembrar.</p>
        <a className="hero-button" href="#cardapio">Explore o cardápio</a>
      </div>
      <a className="hero-scroll" href="#cardapio" aria-label="Ir para o cardápio">
        <span>Descubra nossos sabores</span><ArrowDown size={18} aria-hidden="true" />
      </a>
    </section>
  );
}
