export type Category = "classicas" | "autorais";
export type Pizza = { id: string; name: string; description: string; price: number; category: Category };

// Exemplos usados nos testes. O cardápio real vem do banco (db/seed.sql insere estes mesmos exemplos).
export const initialPizzas: Pizza[] = [
  { id: "1", name: "Margherita", description: "Molho de tomate, muçarela de búfala, manjericão fresco e azeite extravirgem.", price: 42, category: "classicas" },
  { id: "2", name: "Calabresa", description: "Calabresa fatiada, cebola roxa, muçarela e orégano.", price: 46, category: "classicas" },
  { id: "3", name: "Portuguesa", description: "Presunto, ovos, cebola, ervilha e muçarela sobre molho de tomate.", price: 48, category: "classicas" },
  { id: "4", name: "Quatro Queijos", description: "Muçarela, provolone, parmesão e gorgonzola.", price: 52, category: "classicas" },
  { id: "5", name: "Burrata & Tomate", description: "Burrata, tomate confitado, pesto de manjericão e redução balsâmica.", price: 58, category: "autorais" },
  { id: "6", name: "Defumada", description: "Costela desfiada, barbecue defumado e cebola caramelizada.", price: 54, category: "autorais" },
  { id: "7", name: "Fungos & Trufa", description: "Mix de cogumelos, creme de trufa, muçarela de búfala e rúcula.", price: 62, category: "autorais" },
];

export const categories: { id: Category; title: string; label: string }[] = [
  { id: "classicas", title: "Pizzas clássicas", label: "CLÁSSICAS" },
  { id: "autorais", title: "Autorais da casa", label: "AUTORAIS" },
];

export const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 }).format(value);