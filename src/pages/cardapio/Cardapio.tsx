import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import * as Dialog from "@radix-ui/react-dialog";
import { Bike, Check, Clock, Minus, Plus, ShoppingBag, Store, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { lf } from "@/integrations/supabase/ligfood";
import type { Category, OptionGroup, PaymentMethod, Product, Restaurant, Zone } from "@/lib/ligfood/types";
import { PAYMENT_LABEL, brl, friendlyError, hexToHslTriple, maskPhone, onlyDigits, waLink } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import NotFound from "@/pages/NotFound";
import { cn } from "@/lib/utils";

type Chosen = { group: string; option: string; price: number };
type CartItem = { key: string; product_id: string; name: string; unit: number; quantity: number; options: Chosen[]; notes: string };

const cartKey = (slug: string) => `ligfood_cart_${slug}`;
const CUSTOMER_KEY = "ligfood_customer";
const lastOrderKey = (slug: string) => `ligfood_last_order_${slug}`;
const LF_FN = "https://otqrxqghzexfndzyuxak.supabase.co/functions/v1";
const lastCartKey = (slug: string) => `ligfood_last_cart_${slug}`;
type Via = { street: string; district: string; city: string };
type SavedLine = { product_id: string; quantity: number; options: Chosen[]; notes: string };

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function saveJSON(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* navegador sem armazenamento */
  }
}

export default function Cardapio() {
  const { slug = "" } = useParams();
  const [state, setState] = useState<"loading" | "notfound" | "ready">("loading");
  const [rest, setRest] = useState<Restaurant | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [prods, setProds] = useState<Product[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [open, setOpen] = useState(true);
  const [cart, setCart] = useState<CartItem[]>(() => loadJSON(cartKey(slug), []));
  const [picking, setPicking] = useState<Product | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [done, setDone] = useState<{ id: string; number: number; total: number; text: string } | null>(null);
  const [lastOrder] = useState(() => loadJSON<{ id: string; number: number; at: number } | null>(lastOrderKey(slug), null));

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: r } = await lf.from("restaurants").select("*").eq("slug", slug).eq("active", true).maybeSingle();
      if (!alive) return;
      if (!r) return setState("notfound");
      const [c, p, z, o] = await Promise.all([
        lf.from("categories").select("*").eq("restaurant_id", r.id).eq("active", true).order("position").order("name"),
        lf.from("products").select("*").eq("restaurant_id", r.id).order("position").order("name"),
        lf.from("delivery_zones").select("*").eq("restaurant_id", r.id).eq("active", true).order("name"),
        lf.rpc("is_open", { p_restaurant: r.id }),
      ]);
      if (!alive) return;
      setRest(r as Restaurant);
      setCats((c.data as Category[]) || []);
      setProds((p.data as Product[]) || []);
      setZones((z.data as Zone[]) || []);
      setOpen(o.data !== false);
      setState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [slug]);

  useEffect(() => saveJSON(cartKey(slug), cart), [cart, slug]);

  const groups = useMemo(() => {
    const list = cats
      .map((c) => ({ cat: c, items: prods.filter((p) => p.category_id === c.id) }))
      .filter((g) => g.items.length);
    const loose = prods.filter((p) => !p.category_id || !cats.some((c) => c.id === p.category_id));
    if (loose.length) list.push({ cat: { id: "outros", name: "Outros" } as Category, items: loose });
    return list;
  }, [cats, prods]);

  // "Pedir de novo": refaz o último carrinho com os preços e opções de hoje (pula o que saiu do cardápio).
  const reorder = useMemo(() => {
    const lines = loadJSON<SavedLine[]>(lastCartKey(slug), []);
    return lines.flatMap((l) => {
      const p = prods.find((x) => x.id === l.product_id && x.available);
      if (!p) return [];
      const opts: Chosen[] = [];
      for (const o of l.options) {
        const g = (p.option_groups || []).find((gr) => gr.name === o.group);
        const op = g?.options.find((x) => x.name === o.option);
        if (!op) return [];
        opts.push({ group: o.group, option: o.option, price: Number(op.price) || 0 });
      }
      const missing = (p.option_groups || []).some((g) => opts.filter((o) => o.group === g.name).length < (g.min || 0));
      if (missing) return [];
      return [{ product_id: p.id, name: p.name, unit: Number(p.price) + opts.reduce((t, o) => t + o.price, 0), quantity: l.quantity, options: opts, notes: l.notes }];
    });
  }, [prods, slug]);
  const count = cart.reduce((s, i) => s + i.quantity, 0);
  const subtotal = cart.reduce((s, i) => s + i.unit * i.quantity, 0);

  if (state === "notfound") return <NotFound />;
  if (state === "loading" || !rest)
    return (
      <div className="theme-light min-h-screen flex items-center justify-center">
        <div className="size-6 border-2 border-neutral-300 border-t-neutral-800 rounded-full animate-spin" />
      </div>
    );

  const style = { "--primary": hexToHslTriple(rest.primary_color), "--ring": hexToHslTriple(rest.primary_color) } as React.CSSProperties;

  function add(item: Omit<CartItem, "key">) {
    const key = `${item.product_id}|${JSON.stringify(item.options)}|${item.notes}`;
    setCart((c) => {
      const found = c.find((i) => i.key === key);
      if (found) return c.map((i) => (i.key === key ? { ...i, quantity: Math.min(99, i.quantity + item.quantity) } : i));
      return [...c, { ...item, key }];
    });
    toast.success(`${item.name} na sacola`);
  }

  return (
    <div className="theme-light min-h-screen pb-28" style={style}>
      <Helmet>
        <title>{`${rest.name} — Cardápio e pedidos`}</title>
        <meta name="description" content={rest.tagline || `Peça online no ${rest.name}.`} />
        <meta name="theme-color" content={rest.primary_color} />
      </Helmet>

      <header className="relative">
        <div
          className="h-36 sm:h-48 w-full bg-cover bg-center"
          style={{ backgroundColor: rest.primary_color, backgroundImage: rest.cover_url ? `url(${rest.cover_url})` : undefined }}
        />
        <div className="max-w-3xl mx-auto px-4 -mt-10 relative">
          <div className="flex items-end gap-4">
            <div className="size-20 rounded-2xl bg-white shadow-md border border-border overflow-hidden flex items-center justify-center shrink-0">
              {rest.logo_url ? (
                <img src={rest.logo_url} alt={rest.name} className="w-full h-full object-cover" />
              ) : (
                <Store className="size-8 text-neutral-400" />
              )}
            </div>
          </div>
          <h1 className="text-3xl md:text-4xl mt-3">{rest.name}</h1>
          {rest.tagline && <p className="text-muted-foreground mt-1">{rest.tagline}</p>}
          <div className="flex flex-wrap gap-2 mt-3 text-xs font-semibold">
            <span className={cn("px-2.5 py-1 rounded-full", open ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700")}>
              {open ? "Aberto agora" : "Fechado agora"}
            </span>
            {rest.avg_minutes && (
              <span className="px-2.5 py-1 rounded-full bg-secondary flex items-center gap-1">
                <Clock className="size-3" /> ~{rest.avg_minutes} min
              </span>
            )}
            {rest.accepts_delivery && (
              <span className="px-2.5 py-1 rounded-full bg-secondary flex items-center gap-1">
                <Bike className="size-3" /> Entrega
              </span>
            )}
            {rest.accepts_pickup && (
              <span className="px-2.5 py-1 rounded-full bg-secondary flex items-center gap-1">
                <Store className="size-3" /> Retirada
              </span>
            )}
            {rest.min_order > 0 && <span className="px-2.5 py-1 rounded-full bg-secondary">Pedido mínimo {brl(rest.min_order)}</span>}
            {rest.accepts_delivery && rest.free_delivery_above && (
              <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary">Frete grátis acima de {brl(rest.free_delivery_above)}</span>
            )}
          </div>
        </div>
      </header>

      {groups.length > 1 && (
        <nav className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border mt-5">
          <div className="max-w-3xl mx-auto px-4 flex gap-2 overflow-x-auto py-3 no-scrollbar">
            {groups.map((g) => (
              <a
                key={g.cat.id}
                href={`#cat-${g.cat.id}`}
                className="shrink-0 px-3 py-1.5 rounded-full bg-secondary text-sm font-semibold hover:bg-primary hover:text-white transition-colors"
              >
                {g.cat.name}
              </a>
            ))}
          </div>
        </nav>
      )}

      <main className="max-w-3xl mx-auto px-4 mt-6 space-y-10">
        {reorder.length > 0 && cart.length === 0 && !done && (
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="text-sm font-bold">Pedir de novo?</div>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{reorder.map((l) => `${l.quantity}x ${l.name}`).join(" · ")}</p>
            <Button size="sm" className="mt-3" onClick={() => {
              setCart(reorder.map((l) => ({ ...l, key: `${l.product_id}|${JSON.stringify(l.options)}|${l.notes}` })));
              setBagOpen(true);
            }}>Repetir pedido · {brl(reorder.reduce((t, l) => t + l.unit * l.quantity, 0))}</Button>
          </div>
        )}
        {lastOrder && Date.now() - lastOrder.at < 12 * 3600 * 1000 && !done && (
          <Link to={`/${rest.slug}/pedido/${lastOrder.id}`}
            className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm font-semibold">
            <span>Seu pedido #{lastOrder.number} — acompanhe o andamento</span>
            <span className="text-primary">Ver →</span>
          </Link>
        )}
        {!open && (
          <div className="rounded-2xl border border-red-200 bg-red-50 text-red-800 p-4 text-sm">
            Estamos fechados agora. Você pode ver o cardápio, mas os pedidos só entram no horário de funcionamento.
          </div>
        )}
        {groups.length === 0 && (
          <p className="text-center text-muted-foreground py-16">O cardápio está sendo preparado. Volte em breve!</p>
        )}
        {groups.map((g) => (
          <section key={g.cat.id} id={`cat-${g.cat.id}`} className="scroll-mt-20">
            <h2 className="text-xl md:text-2xl mb-3">{g.cat.name}</h2>
            <div className="divide-y divide-border rounded-2xl border border-border bg-card overflow-hidden">
              {g.items.map((p) => (
                <button
                  key={p.id}
                  disabled={!p.available}
                  onClick={() => setPicking(p)}
                  className="w-full text-left flex gap-4 p-4 hover:bg-secondary/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold">{p.name}</div>
                    {p.description && <p className="text-sm text-muted-foreground line-clamp-2 mt-0.5">{p.description}</p>}
                    <div className="mt-2 font-bold text-primary">
                      {p.available ? (
                        <>
                          {p.option_groups?.some((gr) => gr.options.some((o) => o.price > 0)) && (
                            <span className="text-xs font-semibold text-muted-foreground mr-1">a partir de</span>
                          )}
                          {p.compare_at_price && Number(p.compare_at_price) > Number(p.price) && (
                            <span className="text-xs font-semibold text-muted-foreground line-through mr-1.5">{brl(p.compare_at_price)}</span>
                          )}
                          {brl(p.price)}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Indisponível</span>
                      )}
                    </div>
                  </div>
                  {p.image_url && (
                    <img src={p.image_url} alt="" loading="lazy" className="size-24 rounded-xl object-cover shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </section>
        ))}
        <footer className="text-center text-xs text-muted-foreground pt-6">
          {rest.address && <p className="mb-2">{rest.address}</p>}
          <Link to="/" className="hover:underline">
            Cardápio digital por <strong>LigFood</strong>
          </Link>
        </footer>
      </main>

      {count > 0 && !done && (
        <div className="fixed bottom-0 inset-x-0 z-30 p-3 bg-gradient-to-t from-background via-background/90 to-transparent">
          <Button className="w-full max-w-3xl mx-auto flex h-14 rounded-2xl text-base justify-between px-5" onClick={() => setBagOpen(true)}>
            <span className="flex items-center gap-2">
              <ShoppingBag /> Ver sacola · {count} {count === 1 ? "item" : "itens"}
            </span>
            <span>{brl(subtotal)}</span>
          </Button>
        </div>
      )}

      <ProductDialog product={picking} color={rest.primary_color} onClose={() => setPicking(null)} onAdd={add} />

      <Checkout
        open={bagOpen}
        onOpenChange={setBagOpen}
        rest={rest}
        zones={zones}
        isOpen={open}
        cart={cart}
        setCart={setCart}
        onDone={(d) => {
          saveJSON(lastOrderKey(rest.slug), { id: d.id, number: d.number, at: Date.now() });
          setDone(d);
          setCart([]);
          setBagOpen(false);
        }}
      />

      <Dialog.Root open={!!done} onOpenChange={(v) => !v && setDone(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
          <Dialog.Content className="theme-light fixed z-50 inset-x-3 top-1/2 -translate-y-1/2 max-w-md mx-auto rounded-3xl p-6 text-center shadow-xl" style={style}>
            <div className="size-14 rounded-full bg-green-100 text-green-700 flex items-center justify-center mx-auto">
              <Check className="size-7" />
            </div>
            <Dialog.Title className="text-2xl font-display font-black mt-4">Pedido #{done?.number} recebido!</Dialog.Title>
            <Dialog.Description className="text-muted-foreground mt-2">
              O {rest.name} já está vendo seu pedido. Total: <strong>{done && brl(done.total)}</strong>.
            </Dialog.Description>
            {done && (
              <Button asChild className="w-full mt-5">
                <Link to={`/${rest.slug}/pedido/${done.id}`}>Acompanhar pedido</Link>
              </Button>
            )}
            {rest.whatsapp && done && (
              <Button asChild variant="outline" className="w-full mt-2">
                <a href={waLink(rest.whatsapp, done.text)} target="_blank" rel="noreferrer">
                  Falar no WhatsApp
                </a>
              </Button>
            )}
            <Button variant="ghost" className="w-full mt-2" onClick={() => setDone(null)}>
              Voltar ao cardápio
            </Button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function ProductDialog({
  product,
  color,
  onClose,
  onAdd,
}: {
  product: Product | null;
  color: string;
  onClose: () => void;
  onAdd: (i: Omit<CartItem, "key">) => void;
}) {
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");
  const [chosen, setChosen] = useState<Chosen[]>([]);

  useEffect(() => {
    if (!product) return;
    setQty(1);
    setNotes("");
    // Pré-seleciona a 1ª opção dos grupos obrigatórios de escolha única
    setChosen(
      (product.option_groups || [])
        .filter((g) => g.min >= 1 && g.max === 1 && g.options[0])
        .map((g) => ({ group: g.name, option: g.options[0].name, price: Number(g.options[0].price) || 0 })),
    );
  }, [product]);

  if (!product) return null;
  const groups: OptionGroup[] = product.option_groups || [];
  const unit = Number(product.price) + chosen.reduce((s, c) => s + c.price, 0);
  const missing = groups.find((g) => chosen.filter((c) => c.group === g.name).length < (g.min || 0));

  function toggle(g: OptionGroup, name: string, price: number) {
    setChosen((cur) => {
      const inGroup = cur.filter((c) => c.group === g.name);
      const has = inGroup.some((c) => c.option === name);
      if (has) return cur.filter((c) => !(c.group === g.name && c.option === name));
      if (g.max === 1) return [...cur.filter((c) => c.group !== g.name), { group: g.name, option: name, price }];
      if (g.max && inGroup.length >= g.max) return cur;
      return [...cur, { group: g.name, option: name, price }];
    });
  }

  return (
    <Dialog.Root open onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="theme-light fixed z-50 inset-x-0 bottom-0 sm:inset-x-3 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 max-w-lg mx-auto max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-xl"
          style={{ ["--primary" as string]: hexToHslTriple(color), ["--ring" as string]: hexToHslTriple(color) }}
        >
          {product.image_url && <img src={product.image_url} alt="" className="w-full h-56 object-cover" />}
          <Dialog.Close className="absolute top-3 right-3 size-9 rounded-full bg-white/90 shadow flex items-center justify-center">
            <X className="size-4" />
          </Dialog.Close>
          <div className="p-5">
            <Dialog.Title className="text-2xl font-display font-black">{product.name}</Dialog.Title>
            {product.description && <Dialog.Description className="text-muted-foreground mt-1">{product.description}</Dialog.Description>}
            <div className="font-bold text-primary mt-2">
              {product.compare_at_price && Number(product.compare_at_price) > Number(product.price) && (
                <span className="text-sm font-semibold text-muted-foreground line-through mr-2">{brl(product.compare_at_price)}</span>
              )}
              {brl(product.price)}
            </div>

            {groups.map((g) => {
              const sel = chosen.filter((c) => c.group === g.name);
              return (
                <div key={g.name} className="mt-5">
                  <div className="flex items-center justify-between bg-secondary rounded-xl px-3 py-2">
                    <div>
                      <div className="font-bold text-sm">{g.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {g.max === 1 ? "Escolha 1" : `Escolha ${g.min ? `de ${g.min} ` : "até "}${g.max ? `${g.min ? "a " : ""}${g.max}` : ""}`}
                      </div>
                    </div>
                    {g.min > 0 && (
                      <span className={cn("text-[10px] font-black uppercase px-2 py-0.5 rounded", sel.length >= g.min ? "bg-green-100 text-green-800" : "bg-neutral-800 text-white")}>
                        {sel.length >= g.min ? "ok" : "obrigatório"}
                      </span>
                    )}
                  </div>
                  <div className="divide-y divide-border">
                    {g.options.map((o) => {
                      const on = sel.some((c) => c.option === o.name);
                      return (
                        <button
                          key={o.name}
                          type="button"
                          onClick={() => toggle(g, o.name, Number(o.price) || 0)}
                          className="w-full flex items-center justify-between py-3 px-1 text-left"
                        >
                          <span>
                            {o.name}
                            {Number(o.price) > 0 && <span className="text-muted-foreground text-sm"> + {brl(Number(o.price))}</span>}
                          </span>
                          <span
                            className={cn(
                              "size-5 border-2 flex items-center justify-center",
                              g.max === 1 ? "rounded-full" : "rounded-md",
                              on ? "border-primary bg-primary text-white" : "border-neutral-300",
                            )}
                          >
                            {on && <Check className="size-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="mt-5">
              <Label htmlFor="obs">Alguma observação?</Label>
              <Textarea id="obs" value={notes} maxLength={200} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: sem cebola" className="mt-1" />
            </div>

            <div className="flex items-center gap-3 mt-5 sticky bottom-0 bg-card pt-2 pb-1">
              <div className="flex items-center gap-1 border border-border rounded-xl">
                <button className="size-11 flex items-center justify-center" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Menos">
                  <Minus className="size-4" />
                </button>
                <span className="w-6 text-center font-bold">{qty}</span>
                <button className="size-11 flex items-center justify-center" onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label="Mais">
                  <Plus className="size-4" />
                </button>
              </div>
              <Button
                className="flex-1 h-12 justify-between"
                disabled={!!missing}
                onClick={() => {
                  onAdd({ product_id: product.id, name: product.name, unit, quantity: qty, options: chosen, notes: notes.trim() });
                  onClose();
                }}
              >
                <span>{missing ? `Escolha ${missing.name}` : "Adicionar"}</span>
                <span>{brl(unit * qty)}</span>
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Checkout({
  open,
  onOpenChange,
  rest,
  zones,
  isOpen,
  cart,
  setCart,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  rest: Restaurant;
  zones: Zone[];
  isOpen: boolean;
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  onDone: (d: { id: string; number: number; total: number; text: string }) => void;
}) {
  const saved = loadJSON<{ name?: string; phone?: string; address?: string; zone?: string; cep?: string; via?: Via | null; num?: string }>(CUSTOMER_KEY, {});
  const [name, setName] = useState(saved.name || "");
  const [phone, setPhone] = useState(saved.phone || "");
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">(rest.accepts_delivery ? "delivery" : "pickup");
  const [zoneId, setZoneId] = useState(saved.zone && zones.some((z) => z.id === saved.zone) ? saved.zone : "");
  const [address, setAddress] = useState(saved.address || "");
  const [cep, setCep] = useState(saved.cep || "");
  const [via, setVia] = useState<Via | null>(saved.via ?? null);
  const [num, setNum] = useState(saved.num || "");
  const [cepBusy, setCepBusy] = useState(false);
  const [cepErr, setCepErr] = useState("");

  async function lookupCep(v: string) {
    const d = v.replace(/\D/g, "").slice(0, 8);
    setCep(d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d);
    setCepErr("");
    if (d.length !== 8) { setVia(null); return; }
    setCepBusy(true);
    try {
      const j = await fetch(`https://viacep.com.br/ws/${d}/json/`).then((r) => r.json());
      if (j.erro) { setVia(null); setCepErr("CEP não encontrado. Escreva o endereço abaixo."); }
      else setVia({ street: j.logradouro || "", district: j.bairro || "", city: `${j.localidade}/${j.uf}` });
    } catch { setVia(null); setCepErr("Não consegui buscar o CEP. Escreva o endereço abaixo."); }
    finally { setCepBusy(false); }
  }
  const fullAddress = via ? `${via.street || "Endereço do CEP " + cep}, ${num.trim()} - ${via.district ? via.district + ", " : ""}${via.city} (CEP ${cep})` : address;
  const [pay, setPay] = useState<PaymentMethod>(rest.payment_methods[0] || "pix");
  const [change, setChange] = useState("");
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);

  const subtotal = cart.reduce((s, i) => s + i.unit * i.quantity, 0);
  const zone = zones.find((z) => z.id === zoneId);
  const freeAbove = rest.free_delivery_above ? Number(rest.free_delivery_above) : null;
  const freeShipping = fulfillment === "delivery" && freeAbove !== null && subtotal >= freeAbove;
  const fee = fulfillment === "delivery" && !freeShipping ? Number(zone?.fee || 0) : 0;
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState<{ code: string; discount: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  async function applyCoupon(code = coupon) {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setCouponBusy(true);
    const { data, error } = await lf.rpc("check_coupon", { p_slug: rest.slug, p_code: c, p_subtotal: subtotal });
    setCouponBusy(false);
    if (error) { setApplied(null); return toast.error(friendlyError(error)); }
    setApplied({ code: c, discount: Number(data) || 0 });
  }
  // Mudou o carrinho: recalcula o desconto do cupom aplicado.
  useEffect(() => { if (applied) void applyCoupon(applied.code); }, [subtotal]); // eslint-disable-line react-hooks/exhaustive-deps
  const discount = applied?.discount ?? 0;
  const total = subtotal - discount + fee;
  const belowMin = subtotal < Number(rest.min_order || 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return toast.error("Informe seu nome");
    if (onlyDigits(phone).length < 10) return toast.error("Informe um WhatsApp válido com DDD");
    if (fulfillment === "delivery" && !zoneId) return toast.error("Escolha o bairro");
    if (fulfillment === "delivery" && via && !num.trim()) return toast.error("Informe o número da casa");
    if (fulfillment === "delivery" && fullAddress.trim().length < 5) return toast.error("Informe o endereço");
    setSending(true);
    const payload = {
      customer_name: name.trim(),
      customer_phone: onlyDigits(phone),
      fulfillment,
      zone_id: fulfillment === "delivery" ? zoneId : null,
      address: fulfillment === "delivery" ? fullAddress.trim() : null,
      payment_method: pay,
      coupon: applied?.code ?? null,
      change_for: pay === "dinheiro" && change ? Number(change.replace(",", ".")) : null,
      notes: notes.trim() || null,
      items: cart.map((i) => ({ product_id: i.product_id, quantity: i.quantity, notes: i.notes, options: i.options.map(({ group, option }) => ({ group, option })) })),
    };
    const { data, error } = await lf.rpc("create_order", { p_slug: rest.slug, p_order: payload });
    setSending(false);
    if (error) return toast.error(friendlyError(error));
    saveJSON(CUSTOMER_KEY, { name: name.trim(), phone, address, zone: zoneId, cep, via, num });
    saveJSON(lastCartKey(rest.slug), cart.map(({ product_id, quantity, options, notes }) => ({ product_id, quantity, options, notes })));
    const res = data as { id: string; number: number; total: number };
    if (pay === "online") {
      // Gera o link do PagBank e leva o cliente direto para pagar (Pix ou cartão).
      setSending(true);
      const link = await fetch(`${LF_FN}/ligfood-pagbank`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "checkout", order_id: res.id }),
      }).then((r) => r.json()).then((j) => j.link as string | undefined).catch(() => undefined);
      setSending(false);
      setCart([]);
      saveJSON(cartKey(rest.slug), []);
      saveJSON(lastOrderKey(rest.slug), { id: res.id, number: res.number, at: Date.now() });
      if (link) { window.location.href = link; return; }
      toast.error("Pedido feito, mas o pagamento online falhou. Pague pela página do pedido ou fale com o restaurante.");
      window.location.href = `/${rest.slug}/pedido/${res.id}`;
      return;
    }
    const lines = [`Olá! Acabei de fazer o *pedido #${res.number}* pelo cardápio:`, ""];
    cart.forEach((i) => {
      lines.push(`${i.quantity}x ${i.name}${i.options.length ? ` (${i.options.map((o) => o.option).join(", ")})` : ""}`);
    });
    lines.push("", `Total: ${brl(Number(res.total))}`, `Nome: ${name.trim()}`);
    onDone({ id: res.id, number: res.number, total: Number(res.total), text: lines.join("\n") });
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          className="theme-light fixed z-50 inset-x-0 bottom-0 sm:inset-x-3 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 max-w-lg mx-auto max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-xl"
          style={{ ["--primary" as string]: hexToHslTriple(rest.primary_color), ["--ring" as string]: hexToHslTriple(rest.primary_color) }}
        >
          <form onSubmit={submit} className="p-5 space-y-5">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-2xl font-display font-black">Sua sacola</Dialog.Title>
              <Dialog.Close className="size-9 rounded-full bg-secondary flex items-center justify-center" type="button">
                <X className="size-4" />
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">Revise os itens e finalize o pedido</Dialog.Description>

            <ul className="divide-y divide-border border border-border rounded-2xl">
              {cart.map((i) => (
                <li key={i.key} className="p-3 flex gap-3 items-start">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{i.name}</div>
                    {i.options.length > 0 && <div className="text-xs text-muted-foreground">{i.options.map((o) => o.option).join(" · ")}</div>}
                    {i.notes && <div className="text-xs text-muted-foreground">Obs: {i.notes}</div>}
                    <div className="text-sm font-bold mt-1">{brl(i.unit * i.quantity)}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" className="size-8 rounded-lg bg-secondary flex items-center justify-center" aria-label="Menos"
                      onClick={() => setCart((c) => c.flatMap((x) => (x.key !== i.key ? [x] : x.quantity > 1 ? [{ ...x, quantity: x.quantity - 1 }] : [])))}>
                      {i.quantity > 1 ? <Minus className="size-3" /> : <Trash2 className="size-3" />}
                    </button>
                    <span className="w-6 text-center text-sm font-bold">{i.quantity}</span>
                    <button type="button" className="size-8 rounded-lg bg-secondary flex items-center justify-center" aria-label="Mais"
                      onClick={() => setCart((c) => c.map((x) => (x.key === i.key ? { ...x, quantity: Math.min(99, x.quantity + 1) } : x)))}>
                      <Plus className="size-3" />
                    </button>
                  </div>
                </li>
              ))}
              {cart.length === 0 && <li className="p-6 text-center text-muted-foreground text-sm">Sacola vazia</li>}
            </ul>

            {rest.accepts_delivery && rest.accepts_pickup && (
              <div className="grid grid-cols-2 gap-2">
                {(["delivery", "pickup"] as const).map((f) => (
                  <button key={f} type="button" onClick={() => setFulfillment(f)}
                    className={cn("h-12 rounded-xl border-2 font-bold flex items-center justify-center gap-2", fulfillment === f ? "border-primary text-primary bg-primary/5" : "border-border")}>
                    {f === "delivery" ? <><Bike className="size-4" /> Entrega</> : <><Store className="size-4" /> Retirar</>}
                  </button>
                ))}
              </div>
            )}

            <div className="grid gap-3">
              <div>
                <Label htmlFor="nome">Seu nome</Label>
                <Input id="nome" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="fone">WhatsApp</Label>
                <Input id="fone" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="tel" autoComplete="tel" placeholder="(85) 99999-9999" className="mt-1" />
              </div>
              {fulfillment === "delivery" && (
                <>
                  <div>
                    <Label htmlFor="bairro">Bairro</Label>
                    <select id="bairro" value={zoneId} onChange={(e) => setZoneId(e.target.value)}
                      className="mt-1 flex h-11 w-full rounded-xl border border-border bg-secondary/40 px-4 text-base md:text-sm">
                      <option value="">Escolha o bairro</option>
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>{z.name} — {Number(z.fee) ? brl(z.fee) : "grátis"}</option>
                      ))}
                    </select>
                    {zones.length === 0 && <p className="text-xs text-red-600 mt-1">O restaurante ainda não cadastrou bairros de entrega.</p>}
                  </div>
                  <div>
                    <Label htmlFor="cep">CEP</Label>
                    <Input id="cep" value={cep} onChange={(e) => void lookupCep(e.target.value)} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" className="mt-1" />
                    {cepBusy && <p className="text-xs text-muted-foreground mt-1">Buscando endereço...</p>}
                    {cepErr && <p className="text-xs text-red-600 mt-1">{cepErr}</p>}
                  </div>
                  {via ? (
                    <div className="rounded-xl bg-secondary p-3 space-y-2">
                      <p className="text-sm">{via.street || "Rua não informada pelo CEP"}{via.district ? ` · ${via.district}` : ""} · {via.city}</p>
                      <Input value={num} onChange={(e) => setNum(e.target.value)} maxLength={80} placeholder="Número, complemento e referência" autoComplete="address-line2" />
                      <button type="button" className="text-xs text-muted-foreground underline" onClick={() => { setAddress(fullAddress); setVia(null); setCep(""); }}>
                        Escrever o endereço de outro jeito
                      </button>
                    </div>
                  ) : (
                    <div>
                      <Label htmlFor="end">Endereço (rua, número, complemento, referência)</Label>
                      <Textarea id="end" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} rows={2} className="mt-1" />
                    </div>
                  )}
                </>
              )}
              <div>
                <Label>Pagamento</Label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  {rest.payment_methods.map((m) => (
                    <button key={m} type="button" onClick={() => setPay(m)}
                      className={cn("h-11 rounded-xl border-2 text-sm font-bold", pay === m ? "border-primary text-primary bg-primary/5" : "border-border")}>
                      {m === "cartao" ? "Cartão" : m === "online" ? "Pagar agora" : PAYMENT_LABEL[m]}
                    </button>
                  ))}
                </div>
              </div>
              {pay === "dinheiro" && (
                <div>
                  <Label htmlFor="troco">Troco para quanto? (opcional)</Label>
                  <Input id="troco" value={change} onChange={(e) => setChange(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" placeholder="Ex.: 100" className="mt-1" />
                </div>
              )}
              <div>
                <Label htmlFor="cupom">Cupom de desconto</Label>
                <div className="flex gap-2 mt-1">
                  <Input id="cupom" value={coupon} onChange={(e) => { setCoupon(e.target.value.toUpperCase()); if (applied) setApplied(null); }} placeholder="Tem um cupom?" autoCapitalize="characters" />
                  <Button type="button" variant="outline" disabled={!coupon.trim() || couponBusy} onClick={() => applyCoupon()}>{applied ? "Aplicado ✓" : "Aplicar"}</Button>
                </div>
              </div>
              <div>
                <Label htmlFor="obsg">Observações do pedido (opcional)</Label>
                <Input id="obsg" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className="mt-1" />
              </div>
            </div>

            <div className="rounded-2xl bg-secondary p-4 text-sm space-y-1">
              <div className="flex justify-between"><span>Subtotal</span><span>{brl(subtotal)}</span></div>
              {applied && <div className="flex justify-between text-green-700"><span>Cupom {applied.code}</span><span>− {brl(discount)}</span></div>}
              {fulfillment === "delivery" && (
                <div className="flex justify-between">
                  <span>Entrega</span>
                  <span>{freeShipping ? <strong className="text-green-700">Grátis</strong> : zone ? brl(fee) : "—"}</span>
                </div>
              )}
              {fulfillment === "delivery" && freeAbove !== null && !freeShipping && (
                <p className="text-xs text-primary">Faltam {brl(freeAbove - subtotal)} para o frete grátis</p>
              )}
              <div className="flex justify-between font-black text-base pt-1"><span>Total</span><span>{brl(total)}</span></div>
              {belowMin && <p className="text-red-600 text-xs">Pedido mínimo: {brl(rest.min_order)}</p>}
            </div>

            <Button type="submit" className="w-full h-13 text-base" disabled={sending || !cart.length || belowMin || !isOpen}>
              {!isOpen ? "Restaurante fechado agora" : sending ? "Enviando..." : `Fazer pedido · ${brl(total)}`}
            </Button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
