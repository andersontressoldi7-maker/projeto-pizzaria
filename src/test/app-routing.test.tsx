import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MenuCategory } from "@/features/menu/MenuCategory";
import { categories, initialPizzas } from "@/features/menu/data";

afterEach(cleanup);

describe("Cardápio", () => {
  it("mostra os sabores clássicos e controles na edição", () => {
    const category = categories.find((item) => item.id === "classicas");
    if (!category) throw new Error("Categoria clássicas não encontrada");
    render(<MenuCategory category={category} items={initialPizzas.filter((pizza) => pizza.category === "classicas")} editing onAdd={() => {}} onEdit={() => {}} onRemove={() => {}} />);
    expect(screen.getByText("Margherita")).toBeTruthy();
    expect(screen.getAllByText("Editar")).toHaveLength(4);
  });

  it("oculta os controles na prévia", () => {
    const category = categories.find((item) => item.id === "autorais");
    if (!category) throw new Error("Categoria autorais não encontrada");
    render(<MenuCategory category={category} items={initialPizzas.filter((pizza) => pizza.category === "autorais")} editing={false} onAdd={() => {}} onEdit={() => {}} onRemove={() => {}} />);
    expect(screen.getByText("Burrata & Tomate")).toBeTruthy();
    expect(screen.queryByText("Editar")).toBeNull();
  });
});
