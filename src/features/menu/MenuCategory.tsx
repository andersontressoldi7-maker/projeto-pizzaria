import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money, type Category, type Pizza } from "./data";

type Props = {
  category: { id: Category; title: string; label: string };
  items: Pizza[];
  editing: boolean;
  onAdd: (category: Category) => void;
  onEdit: (pizza: Pizza) => void;
  onRemove: (pizza: Pizza) => void;
};

export function MenuCategory({ category, items, editing, onAdd, onEdit, onRemove }: Props) {
  return (
    <section className="menu-category" aria-labelledby={`heading-${category.id}`}>
      <div className="category-heading">
        <div>
          <span className="section-eyebrow">{category.label}</span>
          <h3 id={`heading-${category.id}`}>{category.title}</h3>
        </div>
        {editing && <Button type="button" variant="menuText" onClick={() => onAdd(category.id)}><Plus aria-hidden="true" /> Adicionar</Button>}
      </div>
      <div className="pizza-grid">
        {items.map((pizza) => (
          <article key={pizza.id} className="pizza-card">
            <div className="pizza-card-top"><span aria-hidden="true">✦</span><span>Feita para compartilhar</span></div>
            <div className="pizza-card-main">
              <div>
                <h4>{pizza.name}</h4>
                <p>{pizza.description}</p>
              </div>
              <strong>{money(pizza.price)}</strong>
            </div>
            {editing && <div className="pizza-card-actions">
              <Button type="button" variant="menuAction" size="sm" onClick={() => onEdit(pizza)}><Pencil aria-hidden="true" /> Editar</Button>
              <Button type="button" variant="menuDanger" size="sm" onClick={() => onRemove(pizza)}><Trash2 aria-hidden="true" /> Remover</Button>
            </div>}
          </article>
        ))}
        {items.length === 0 && <p className="empty-category">Nenhuma pizza nesta categoria.</p>}
      </div>
    </section>
  );
}
