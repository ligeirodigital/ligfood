import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Bell, BellOff, Bike, ChefHat, ChevronRight, MessageCircle, Monitor, Printer, Store, X } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { Order, OrderStatus, Restaurant } from "@/lib/ligfood/types";
import { PAYMENT_LABEL, brl, maskPhone, minutesSince, waLink } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { useAlarm, useTitleBadge, useWakeLock } from "./kitchen";
import { cn } from "@/lib/utils";

const COLUMNS: { status: OrderStatus; title: string; tone: string }[] = [
  { status: "new", title: "Novos", tone: "border-primary" },
  { status: "preparing", title: "Em preparo", tone: "border-warning" },
  { status: "ready", title: "Prontos", tone: "border-info" },
  { status: "out_for_delivery", title: "Saiu p/ entrega", tone: "border-info" },
  { status: "delivered", title: "Concluídos", tone: "border-success" },
];

function nextStatus(o: Order): OrderStatus | null {
  switch (o.status) {
    case "new": return "preparing";
    case "preparing": return "ready";
    case "ready": return o.fulfillment === "delivery" ? "out_for_delivery" : "delivered";
    case "out_for_delivery": return "delivered";
    default: return null;
  }
}
const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  preparing: "Aceitar e preparar",
  ready: "Marcar pronto",
  out_for_delivery: "Saiu para entrega",
  delivered: "Concluir",
};

function customerMessage(o: Order, r: Restaurant) {
  const first = o.customer_name.split(" ")[0];
  switch (o.status) {
    case "new":
    case "preparing": return `Olá, ${first}! Seu pedido #${o.number} no ${r.name} foi aceito e já está sendo preparado. 🍽️${r.avg_minutes ? ` Previsão: ~${r.avg_minutes} min.` : ""}`;
    case "ready": return o.fulfillment === "pickup" ? `Olá, ${first}! Seu pedido #${o.number} está pronto para retirada no ${r.name}. ✅` : `Olá, ${first}! Seu pedido #${o.number} está pronto e logo sai para entrega. ✅`;
    case "out_for_delivery": return `Olá, ${first}! Seu pedido #${o.number} saiu para entrega. 🛵`;
    case "delivered": return `Obrigado pelo pedido, ${first}! Esperamos que tenha gostado. 🧡 — ${r.name}`;
    default: return `Olá, ${first}! Sobre seu pedido #${o.number} no ${r.name}:`;
  }
}

export default function Pedidos({ restaurant }: { restaurant: Restaurant }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [sound, setSound] = useState(false);
  const [, tick] = useState(0);
  const [live, setLive] = useState(false);
  const { unlock, ring: beep } = useAlarm();
  const [keepAwake, setKeepAwake] = useState(() => localStorage.getItem("ligfood_keep_awake") !== "0");
  const awake = useWakeLock(keepAwake);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const known = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 18 * 3600 * 1000).toISOString();
    const { data, error } = await lf
      .from("orders")
      .select("*")
      .eq("restaurant_id", restaurant.id)
      .or(`status.in.(new,preparing,ready,out_for_delivery),created_at.gte.${since}`)
      .order("created_at", { ascending: true })
      .limit(300);
    if (error) return;
    const list = data as Order[];
    const fresh = list.filter((o) => o.status === "new" && !known.current.has(o.id));
    if (known.current.size && fresh.length) {
      if (soundRef.current) beep();
      toast.success(`Novo pedido #${fresh[fresh.length - 1].number}`);
    }
    list.forEach((o) => known.current.add(o.id));
    setOrders(list);
  }, [restaurant.id, beep]);

  useEffect(() => {
    known.current = new Set();
    void load().then(() => {
      if (!known.current.size) known.current.add("__init__");
    });
    const ch = lf
      .channel(`orders-${restaurant.id}`)
      .on("postgres_changes", { event: "*", schema: "ligfood", table: "orders", filter: `restaurant_id=eq.${restaurant.id}` }, () => void load())
      .subscribe((s) => setLive(s === "SUBSCRIBED"));
    const poll = setInterval(() => void load(), 20000);
    const clock = setInterval(() => tick((n) => n + 1), 30000);
    return () => {
      void lf.removeChannel(ch);
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [restaurant.id, load]);

  // Enquanto houver pedido novo sem aceitar, lembra com bipe a cada 15 s
  const pending = orders.filter((o) => o.status === "new").length;
  useTitleBadge(pending);
  useEffect(() => {
    if (!sound || !pending) return;
    const t = setInterval(beep, 10000);
    return () => clearInterval(t);
  }, [sound, pending, beep]);

  async function move(o: Order, status: OrderStatus) {
    const prev = orders;
    setOrders((list) => list.map((x) => (x.id === o.id ? { ...x, status } : x)));
    const { error } = await lf.from("orders").update({ status }).eq("id", o.id);
    if (error) {
      setOrders(prev);
      toast.error("Não foi possível atualizar o pedido");
    }
  }

  const byStatus = useMemo(() => {
    const m: Record<string, Order[]> = {};
    for (const c of COLUMNS) m[c.status] = [];
    for (const o of orders) if (m[o.status]) m[o.status].push(o);
    m.delivered.reverse();
    return m;
  }, [orders]);

  const todays = orders.filter((o) => o.status !== "cancelled" && new Date(o.created_at).toDateString() === new Date().toDateString());

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Button
          variant={sound ? "secondary" : "default"}
          size="sm"
          onClick={() => {
            unlock();
            setSound((s) => !s);
            if (!sound) setTimeout(beep, 50);
          }}
        >
          {sound ? <><Bell /> Som ligado</> : <><BellOff /> Ativar som de novos pedidos</>}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => { const v = !keepAwake; setKeepAwake(v); localStorage.setItem("ligfood_keep_awake", v ? "1" : "0"); }}
          title="Impede o tablet/celular de apagar a tela">
          <Monitor /> {keepAwake ? (awake ? "Tela sempre acesa" : "Tela acesa (toque na tela)") : "Deixar tela acesa"}
        </Button>
        <span className={cn("text-xs flex items-center gap-1.5", live ? "text-success" : "text-muted-foreground")}>
          <span className={cn("size-2 rounded-full", live ? "bg-success animate-pulse" : "bg-muted-foreground")} />
          {live ? "Ao vivo" : "Atualizando a cada 20 s"}
        </span>
        <span className="text-xs text-muted-foreground ml-auto">
          Hoje: <strong className="text-foreground">{todays.length}</strong> pedidos ·{" "}
          <strong className="text-foreground">{brl(todays.reduce((s, o) => s + Number(o.total), 0))}</strong>
        </span>
      </div>

      {!sound && (
        <button onClick={() => { unlock(); setSound(true); setTimeout(beep, 50); }}
          className="w-full mb-4 rounded-2xl border-2 border-warning bg-warning/10 text-warning font-bold py-3 flex items-center justify-center gap-2">
          <BellOff className="size-5" /> Toque aqui para ligar o alarme de pedido novo
        </button>
      )}
      <div className="flex gap-4 overflow-x-auto pb-4 snap-x">
        {COLUMNS.filter((c) => c.status !== "out_for_delivery" || restaurant.accepts_delivery).map((c) => (
          <section key={c.status} className="w-[300px] shrink-0 snap-start">
            <h3 className={cn("text-sm font-black uppercase tracking-wider border-l-4 pl-2 mb-3 flex justify-between", c.tone)}>
              {c.title}
              <span className="text-muted-foreground">{byStatus[c.status].length}</span>
            </h3>
            <div className="space-y-3">
              {byStatus[c.status].map((o) => (
                <OrderCard key={o.id} o={o} r={restaurant} onMove={move} />
              ))}
              {!byStatus[c.status].length && <div className="text-xs text-muted-foreground border border-dashed border-border rounded-xl p-4 text-center">Nada aqui</div>}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function OrderCard({ o, r, onMove }: { o: Order; r: Restaurant; onMove: (o: Order, s: OrderStatus) => void }) {
  const next = nextStatus(o);
  const mins = minutesSince(o.created_at);
  const late = o.status !== "delivered" && mins >= (r.avg_minutes || 45);
  return (
    <article className={cn("surface p-3 text-sm", o.status === "new" && "border-primary/70 heat-lamp")}>
      <header className="flex items-center justify-between">
        <span className="font-black text-base">#{o.number}</span>
        <span className={cn("text-xs", late ? "text-destructive font-bold" : "text-muted-foreground")}>
          {mins < 1 ? "agora" : `${mins} min`}
        </span>
      </header>
      <div className="mt-1 font-semibold">{o.customer_name}</div>
      <div className="text-xs text-muted-foreground flex items-center gap-1">
        {o.fulfillment === "delivery" ? <><Bike className="size-3" /> {o.zone_name}</> : <><Store className="size-3" /> Retirada</>}
        {o.channel !== "cardapio" && <span className="ml-1 px-1.5 rounded bg-secondary">{o.channel}</span>}
      </div>
      <ul className="mt-2 space-y-1">
        {o.items.map((it, i) => (
          <li key={i}>
            <span className="font-bold">{it.quantity}x</span> {it.name}
            {it.options.length > 0 && <div className="text-xs text-muted-foreground pl-5">{it.options.map((x) => x.option).join(" · ")}</div>}
            {it.notes && <div className="text-xs text-warning pl-5">Obs: {it.notes}</div>}
          </li>
        ))}
      </ul>
      {o.notes && <p className="text-xs text-warning mt-1">Obs: {o.notes}</p>}
      {o.fulfillment === "delivery" && <p className="text-xs text-muted-foreground mt-1">{o.address}</p>}
      <div className="flex justify-between mt-2 pt-2 border-t border-border">
        <span className="text-xs text-muted-foreground">
          {o.payment_method === "online"
            ? <span className={cn("font-bold", o.payment_status === "paid" ? "text-success" : "text-warning")}>{o.payment_status === "paid" ? "✅ Pago online" : o.payment_status === "failed" ? "❌ Pagamento recusado" : "⏳ Aguardando pagamento"}</span>
            : PAYMENT_LABEL[o.payment_method]}
          {o.change_for ? ` · troco p/ ${brl(o.change_for)}` : ""}
        </span>
        <span className="font-black">{brl(o.total)}{Number(o.discount) > 0 && <span className="block text-[10px] font-semibold text-success text-right">cupom {o.coupon_code}</span>}</span>
      </div>
      <div className="flex gap-1.5 mt-3">
        {next && (
          <Button size="sm" className="flex-1" onClick={() => onMove(o, next)}>
            {NEXT_LABEL[next]} <ChevronRight />
          </Button>
        )}
        <Button size="sm" variant="outline" asChild title="Mensagem para o cliente no WhatsApp">
          <a href={waLink(o.customer_phone, customerMessage(o, r))} target="_blank" rel="noreferrer">
            <MessageCircle />
          </a>
        </Button>
        <Button size="sm" variant="outline" title="Imprimir comanda da cozinha" onClick={() => printTicket(o, r, "cozinha")}>
          <ChefHat />
        </Button>
        <Button size="sm" variant="outline" title={o.fulfillment === "delivery" ? "Imprimir via de entrega" : "Imprimir via do balcão"} onClick={() => printTicket(o, r, "entrega")}>
          <Printer />
        </Button>
        {o.status !== "delivered" && (
          <Button size="sm" variant="ghost" title="Cancelar pedido"
            onClick={() => confirm(`Cancelar o pedido #${o.number}?`) && onMove(o, "cancelled")}>
            <X />
          </Button>
        )}
      </div>
      <div className="text-[11px] text-muted-foreground mt-2">{maskPhone(o.customer_phone)}</div>
    </article>
  );
}

function printTicket(o: Order, r: Restaurant, kind: "cozinha" | "entrega") {
  const w = window.open("", "_blank", "width=380,height=640");
  if (!w) return;
  const esc = (v: string) => v.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
  const when = new Date(o.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const tipo = o.fulfillment === "delivery" ? "ENTREGA" : "RETIRADA";
  let body: string;
  if (kind === "cozinha") {
    const items = o.items.map((it) => `<div class="it"><b>${it.quantity}x ${esc(it.name)}</b>${it.options.map((op) => `<div class="op">• ${esc(op.option)}</div>`).join("")}${it.notes ? `<div class="obs">OBS: ${esc(it.notes)}</div>` : ""}</div>`).join("");
    body = `<h1>#${o.number}</h1><div class="c">COZINHA · ${tipo}</div><div class="c">${when}</div><hr>${items}${o.notes ? `<hr><div class="obs">OBS DO PEDIDO: ${esc(o.notes)}</div>` : ""}`;
  } else {
    const items = o.items.map((it) => `<div class="row"><span>${it.quantity}x ${esc(it.name)}${it.options.length ? ` (${esc(it.options.map((x) => x.option).join(", "))})` : ""}</span><span>${brl(it.total)}</span></div>`).join("");
    const pay = `${o.payment_method === "online" ? (o.payment_status === "paid" ? "PAGO ONLINE — NÃO COBRAR" : "ONLINE — AGUARDANDO PAGAMENTO") : PAYMENT_LABEL[o.payment_method]}${o.change_for ? ` · TROCO PARA ${brl(o.change_for)} (devolver ${brl(Number(o.change_for) - Number(o.total))})` : ""}`;
    body = `<div class="c"><b>${esc(r.name)}</b></div><h1>#${o.number}</h1><div class="c">${tipo} · ${when}</div><hr>
<div><b>${esc(o.customer_name)}</b></div><div>${maskPhone(o.customer_phone)}</div>
${o.fulfillment === "delivery" ? `<div class="addr">${esc(o.address ?? "")}</div><div>${esc(o.zone_name ?? "")}</div>` : ""}
<hr>${items}<hr>
<div class="row"><span>Subtotal</span><span>${brl(o.subtotal)}</span></div>
${Number(o.discount) ? `<div class="row"><span>Cupom ${esc(o.coupon_code ?? "")}</span><span>- ${brl(o.discount)}</span></div>` : ""}
${o.fulfillment === "delivery" ? `<div class="row"><span>Entrega</span><span>${Number(o.delivery_fee) ? brl(o.delivery_fee) : "Grátis"}</span></div>` : ""}
<div class="row tot"><span>TOTAL</span><span>${brl(o.total)}</span></div>
<div class="pay">${esc(pay)}</div>${o.notes ? `<hr><div>Obs: ${esc(o.notes)}</div>` : ""}`;
  }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>#${o.number} ${kind}</title>
<style>@page{margin:0}body{font:14px/1.35 Arial,Helvetica,sans-serif;width:72mm;margin:0 auto;padding:6px;color:#000}
h1{font-size:34px;text-align:center;margin:4px 0}.c{text-align:center}hr{border:0;border-top:1px dashed #000;margin:8px 0}
.it{font-size:17px;margin:6px 0}.op{font-size:15px;padding-left:10px}.obs{font-size:15px;font-weight:bold;padding-left:10px}
.row{display:flex;justify-content:space-between;gap:8px}.tot{font-size:18px;font-weight:bold;margin-top:4px}.addr{font-size:16px;font-weight:bold}.pay{margin-top:6px;font-weight:bold}</style></head>
<body>${body}<script>window.onload=()=>{window.print();setTimeout(()=>window.close(),400)}</script></body></html>`);
  w.document.close();
}
