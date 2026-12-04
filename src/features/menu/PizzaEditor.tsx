import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Category } from "./data";

export type PizzaForm = { name: string; description: string; price: string; category: Category };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEditing: boolean;
  form: PizzaForm;
  onFormChange: (form: PizzaForm) => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
};

export function PizzaEditor({ open, onOpenChange, isEditing, form, onFormChange, onSave }: Props) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-sm border-border p-5">
      <DialogHeader className="text-left">
        <DialogTitle className="font-editorial text-2xl italic font-semibold">{isEditing ? "Editar pizza" : "Nova pizza"}</DialogTitle>
        <DialogDescription>Preencha os detalhes que aparecerão no cardápio.</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSave} className="space-y-4">
        <label className="block text-sm font-medium">Nome<Input required maxLength={60} value={form.name} onChange={(event) => onFormChange({ ...form, name: event.target.value })} className="mt-1 h-10" placeholder="Ex.: Margherita" /></label>
        <label className="block text-sm font-medium">Descrição<Textarea required maxLength={240} value={form.description} onChange={(event) => onFormChange({ ...form, description: event.target.value })} className="mt-1 min-h-24" placeholder="Ingredientes e detalhes do sabor" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">Preço (R$)<Input required inputMode="decimal" type="text" pattern="[0-9]+([,.][0-9]{1,2})?" value={form.price} onChange={(event) => onFormChange({ ...form, price: event.target.value })} className="mt-1 h-10" placeholder="49,90" /></label>
          <label className="block text-sm font-medium">Categoria<select value={form.category} onChange={(event) => onFormChange({ ...form, category: event.target.value as Category })} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"><option value="classicas">Clássicas</option><option value="autorais">Autorais</option></select></label>
        </div>
        <Button type="submit" className="h-11 w-full rounded-sm">Salvar pizza</Button>
      </form>
    </DialogContent>
  </Dialog>;
}