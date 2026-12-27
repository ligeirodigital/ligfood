import { useCallback, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { Category, OptionGroup, Product, Restaurant } from "@/lib/ligfood/types";
import { brl, friendlyError } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, ImageInput, Toggle, selectCls } from "./shared";
import { cn } from "@/lib/utils";

const parseMoney = (v: string) => Number(String(v).replace(/\./g, "").replace(",", ".")) || 0;
const moneyStr = (n: number) => (Number(n) || 0).toFixed(2).replace(".", ",");

export default function CardapioEditor({ restaurant }: { restaurant: Restaurant }) {
  const [cats, setCats] = useState<Category[]>([]);
  const [prods, setProds] = useState<Product[]>([]);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [newCat, setNewCat] = useState("");

  const load = useCallback(async () => {
    const [c, p] = await Promise.all([
      lf.from("categories").select("*").eq("restaurant_id", restaurant.id).order("position").order("name"),
      lf.from("products").select("*").eq("restaurant_id", restaurant.id).order("position").order("name"),
    ]);
    setCats((c.data as Category[]) || []);
    setProds((p.data as Product[]) || []);
  }, [restaurant.id]);
  useEffect(() => void load(), [load]);

  async function run(p: PromiseLike<{ error: unknown }>, ok?: string) {
    const { error } = await p;
    if (error) toast.error(friendlyError(error));
    else if (ok) toast.success(ok);
    await load();
  }

  async function addCat(e: React.FormEvent) {
    e.preventDefault();
    if (!newCat.trim()) return;
    await run(lf.from("categories").insert({ restaurant_id: restaurant.id, name: newCat.trim(), position: cats.length }));
    setNewCat("");
  }

  async function moveCat(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= cats.length) return;
    const a = cats[i], b = cats[j];
    await Promise.all([
      lf.from("categories").update({ position: j }).eq("id", a.id),
      lf.from("categories").update({ position: i }).eq("id", b.id),
    ]);
    // normaliza posições dos demais
    await Promise.all(cats.map((c, k) => (k !== i && k !== j && c.position !== k ? lf.from("categories").update({ position: k }).eq("id", c.id) : null)));
    await load();
  }

  const sections = [...cats.map((c) => ({ cat: c as Category | null, items: prods.filter((p) => p.category_id === c.id) }))];
  const loose = prods.filter((p) => !p.category_id || !cats.some((c) => c.id === p.category_id));
  if (loose.length) sections.push({ cat: null, items: loose });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3 items-end">
        <form onSubmit={addCat} className="flex gap-2 flex-1 min-w-[260px]">
          <Input placeholder="Nova categoria (ex.: Pratos, Bebidas)" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
          <Button type="submit" variant="secondary"><Plus /> Categoria</Button>
        </form>
        <Button onClick={() => setEditing({ category_id: cats[0]?.id ?? null, available: true, option_groups: [], price: 0 })}>
          <Plus /> Novo item
        </Button>
      </div>

      {sections.length === 0 && (
        <div className="surface p-8 text-center text-muted-foreground">Comece criando as categorias e depois os itens do cardápio.</div>
      )}

      {sections.map(({ cat, items }, idx) => (
        <section key={cat?.id || "sem"} className="surface overflow-hidden">
          <header className="flex items-center gap-2 px-4 py-3 border-b border-border bg-secondary/30">
            <h3 className={cn("text-base md:text-lg flex-1", cat && !cat.active && "opacity-50")}>{cat ? cat.name : "Sem categoria"}</h3>
            {cat && (
              <>
                <Toggle checked={cat.active} onChange={(v) => run(lf.from("categories").update({ active: v }).eq("id", cat.id))} />
                <Button size="icon" variant="ghost" className="size-8" onClick={() => moveCat(idx, -1)} aria-label="Subir"><ArrowUp /></Button>
                <Button size="icon" variant="ghost" className="size-8" onClick={() => moveCat(idx, 1)} aria-label="Descer"><ArrowDown /></Button>
                <Button size="icon" variant="ghost" className="size-8" aria-label="Renomear"
                  onClick={() => { const n = prompt("Nome da categoria", cat.name); if (n?.trim()) void run(lf.from("categories").update({ name: n.trim() }).eq("id", cat.id)); }}>
                  <Pencil />
                </Button>
                <Button size="icon" variant="ghost" className="size-8" aria-label="Excluir categoria"
                  onClick={() => confirm(`Excluir a categoria "${cat.name}"? Os itens ficam sem categoria.`) && run(lf.from("categories").delete().eq("id", cat.id))}>
                  <Trash2 />
                </Button>
              </>
            )}
          </header>
          <ul className="divide-y divide-border">
            {items.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                {p.image_url ? <img src={p.image_url} alt="" className="size-12 rounded-lg object-cover" /> : <div className="size-12 rounded-lg bg-secondary" />}
                <button className="flex-1 min-w-0 text-left" onClick={() => setEditing(p)}>
                  <div className={cn("font-semibold truncate", !p.available && "line-through opacity-60")}>{p.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {p.compare_at_price && Number(p.compare_at_price) > Number(p.price) && <span className="line-through mr-1">{brl(p.compare_at_price)}</span>}
                    {brl(p.price)}{p.option_groups?.length ? ` · ${p.option_groups.length} grupo(s) de opções` : ""}
                  </div>
                </button>
                <Toggle checked={p.available} label={p.available ? "" : "Esgotado"}
                  onChange={(v) => run(lf.from("products").update({ available: v }).eq("id", p.id))} />
              </li>
            ))}
            {!items.length && <li className="px-4 py-4 text-sm text-muted-foreground">Nenhum item nesta categoria.</li>}
          </ul>
        </section>
      ))}

      {editing && (
        <ProductForm
          restaurant={restaurant}
          cats={cats}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void load(); }}
          nextPosition={prods.length}
        />
      )}
    </div>
  );
}

function ProductForm({
  restaurant, cats, initial, onClose, onSaved, nextPosition,
}: {
  restaurant: Restaurant; cats: Category[]; initial: Partial<Product>; onClose: () => void; onSaved: () => void; nextPosition: number;
}) {
  const [name, setName] = useState(initial.name || "");
  const [description, setDescription] = useState(initial.description || "");
  const [price, setPrice] = useState(moneyStr(initial.price || 0));
  const [comparePrice, setComparePrice] = useState(initial.compare_at_price ? moneyStr(initial.compare_at_price) : "");
  const [categoryId, setCategoryId] = useState(initial.category_id || "");
  const [image, setImage] = useState<string | null>(initial.image_url || null);
  const [available, setAvailable] = useState(initial.available ?? true);
  const [groups, setGroups] = useState<OptionGroup[]>(initial.option_groups || []);
  const [busy, setBusy] = useState(false);

  function setGroup(i: number, patch: Partial<OptionGroup>) {
    setGroups((g) => g.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error("Dê um nome ao item");
    const cleanGroups = groups
      .map((g) => ({ name: g.name.trim(), min: Math.max(0, Number(g.min) || 0), max: Math.max(1, Number(g.max) || 1), options: g.options.filter((o) => o.name.trim()).map((o) => ({ name: o.name.trim(), price: Number(o.price) || 0 })) }))
      .filter((g) => g.name && g.options.length);
    if (cleanGroups.some((g) => g.min > g.max)) return toast.error("Em um grupo, o mínimo está maior que o máximo");
    if (new Set(cleanGroups.map((g) => g.name)).size !== cleanGroups.length) return toast.error("Grupos de opções com nomes repetidos");
    const row = {
      restaurant_id: restaurant.id,
      name: name.trim(),
      description: description.trim() || null,
      price: parseMoney(price),
      compare_at_price: comparePrice && parseMoney(comparePrice) > parseMoney(price) ? parseMoney(comparePrice) : null,
      category_id: categoryId || null,
      image_url: image,
      available,
      option_groups: cleanGroups,
    };
    setBusy(true);
    const { error } = initial.id
      ? await lf.from("products").update(row).eq("id", initial.id)
      : await lf.from("products").insert({ ...row, position: nextPosition });
    setBusy(false);
    if (error) return toast.error(friendlyError(error));
    toast.success("Item salvo");
    onSaved();
  }

  async function remove() {
    if (!initial.id || !confirm(`Excluir "${initial.name}"?`)) return;
    const { error } = await lf.from("products").delete().eq("id", initial.id);
    if (error) return toast.error(friendlyError(error));
    onSaved();
  }

  return (
    <Dialog.Root open onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
        <Dialog.Content className="fixed z-50 inset-x-0 bottom-0 sm:inset-x-3 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 max-w-xl mx-auto max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-card border border-border p-5">
          <form onSubmit={save} className="space-y-4">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-xl font-display font-black">{initial.id ? "Editar item" : "Novo item"}</Dialog.Title>
              <Dialog.Close type="button" className="size-9 rounded-full bg-secondary flex items-center justify-center"><X className="size-4" /></Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">Dados do item do cardápio</Dialog.Description>
            <div className="flex gap-4">
              <ImageInput restaurantId={restaurant.id} value={image} onChange={setImage} />
              <div className="flex-1 space-y-3">
                <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
              </div>
            </div>
            <Field label="Descrição"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={600} rows={2} /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Preço (R$)"><Input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" /></Field>
              <Field label="Preço “de” (riscado)"><Input value={comparePrice} placeholder="opcional" onChange={(e) => setComparePrice(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" /></Field>
              <Field label="Categoria" className="col-span-3 sm:col-span-1">
                <select className={selectCls} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Sem categoria</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            </div>
            <Toggle checked={available} onChange={setAvailable} label={available ? "Disponível" : "Esgotado (aparece, mas não dá para pedir)"} />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Opções e adicionais</span>
                <Button type="button" size="sm" variant="secondary" onClick={() => setGroups((g) => [...g, { name: "", min: 0, max: 1, options: [{ name: "", price: 0 }] }])}>
                  <Plus /> Grupo
                </Button>
              </div>
              {groups.map((g, i) => (
                <div key={i} className="rounded-xl border border-border p-3 space-y-2">
                  <div className="flex gap-2 items-end">
                    <Field label="Grupo" className="flex-1"><Input value={g.name} placeholder="Ex.: Tamanho, Acompanhamentos" onChange={(e) => setGroup(i, { name: e.target.value })} /></Field>
                    <Field label="Mín." className="w-16"><Input type="number" min={0} value={g.min} onChange={(e) => setGroup(i, { min: Number(e.target.value) })} /></Field>
                    <Field label="Máx." className="w-16"><Input type="number" min={1} value={g.max} onChange={(e) => setGroup(i, { max: Number(e.target.value) })} /></Field>
                    <Button type="button" size="icon" variant="ghost" onClick={() => setGroups((x) => x.filter((_, k) => k !== i))} aria-label="Remover grupo"><Trash2 /></Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Mín. 1 = obrigatório. Máx. 1 = escolhe só uma.</p>
                  {g.options.map((o, j) => (
                    <div key={j} className="flex gap-2">
                      <Input value={o.name} placeholder="Opção" onChange={(e) => setGroup(i, { options: g.options.map((x, k) => (k === j ? { ...x, name: e.target.value } : x)) })} />
                      <Input className="w-28" type="number" min={0} step="0.01" value={o.price || ""} placeholder="+ R$ 0" inputMode="decimal"
                        onChange={(e) => setGroup(i, { options: g.options.map((x, k) => (k === j ? { ...x, price: Number(e.target.value) || 0 } : x)) })} />
                      <Button type="button" size="icon" variant="ghost" onClick={() => setGroup(i, { options: g.options.filter((_, k) => k !== j) })} aria-label="Remover opção"><X /></Button>
                    </div>
                  ))}
                  <Button type="button" size="sm" variant="ghost" onClick={() => setGroup(i, { options: [...g.options, { name: "", price: 0 }] })}><Plus /> Opção</Button>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              {initial.id && <Button type="button" variant="ghost" onClick={remove}><Trash2 /> Excluir</Button>}
              <Button type="submit" className="flex-1" disabled={busy}>{busy ? "Salvando..." : "Salvar item"}</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
