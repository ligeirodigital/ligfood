import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Bike, Check, ChefHat, PackageCheck, Store, X } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { OrderStatus, PaymentMethod } from "@/lib/ligfood/types";
import { PAYMENT_LABEL, brl, hexToHslTriple, waLink } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Tracking = {
  number: number;
  status: OrderStatus;
  fulfillment: "delivery" | "pickup";
  total: number;
  delivery_fee: number;
  discount: number;
  coupon_code: string | null;
  payment_method: PaymentMethod;
  payment_status: "pending" | "paid" | "failed" | "expired" | null;
  payment_link: string | null;
  created_at: string;
  status_changed_at: string;
  zone_name: string | null;
  items: { name: string; quantity: number; options: string[] }[];
  restaurant: { name: string; slug: string; whatsapp: string | null; logo_url: string | null; primary_color: string; avg_minutes: number | null; address: string | null };
};

export default function Pedido() {
  const { slug = "", id = "" } = useParams();
  const [o, setO] = useState<Tracking | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data } = await lf.rpc("order_status", { p_id: id });
      if (alive) setO((data as Tracking) ?? null);
    };
    void load();
    const t = setInterval(load, 15000);
    return () => { alive = false; clearInterval(t); };
  }, [id]);

  if (o === undefined)
    return <div className="theme-light min-h-screen flex items-center justify-center"><div className="size-6 border-2 border-neutral-300 border-t-neutral-800 rounded-full animate-spin" /></div>;
  if (!o)
    return (
      <div className="theme-light min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg font-bold">Pedido não encontrado</p>
        <p className="text-sm text-muted-foreground">O link pode ter expirado (mostramos pedidos dos últimos 7 dias).</p>
        <Button asChild variant="outline"><Link to={`/${slug}`}>Ver cardápio</Link></Button>
      </div>
    );

  const r = o.restaurant;
  const style = { "--primary": hexToHslTriple(r.primary_color), "--ring": hexToHslTriple(r.primary_color) } as React.CSSProperties;
  const steps: { key: OrderStatus; label: string; icon: typeof Check }[] = [
    { key: "new", label: "Recebido", icon: Check },
    { key: "preparing", label: "Em preparo", icon: ChefHat },
    o.fulfillment === "delivery"
      ? { key: "out_for_delivery", label: "Saiu para entrega", icon: Bike }
      : { key: "ready", label: "Pronto para retirar", icon: Store },
    { key: "delivered", label: o.fulfillment === "delivery" ? "Entregue" : "Retirado", icon: PackageCheck },
  ];
  const order: OrderStatus[] = ["new", "preparing", "ready", "out_for_delivery", "delivered"];
  const reached = (k: OrderStatus) => o.status !== "cancelled" && order.indexOf(o.status) >= order.indexOf(k);
  const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const headline =
    o.status === "cancelled" ? "Pedido cancelado"
    : o.status === "new" ? "Aguardando o restaurante aceitar"
    : o.status === "preparing" ? "Seu pedido está sendo preparado"
    : o.status === "ready" ? (o.fulfillment === "pickup" ? "Pronto! Pode vir buscar" : "Pronto, saindo em instantes")
    : o.status === "out_for_delivery" ? "A caminho!"
    : "Pedido concluído. Bom apetite!";

  return (
    <div className="theme-light min-h-screen pb-10" style={style}>
      <Helmet>
        <title>{`Pedido #${o.number} — ${r.name}`}</title>
        <meta name="robots" content="noindex" />
        <meta name="theme-color" content={r.primary_color} />
      </Helmet>
      <header className="bg-primary text-white">
        <div className="max-w-lg mx-auto px-4 py-6 flex items-center gap-3">
          {r.logo_url && <img src={r.logo_url} alt="" className="size-12 rounded-xl object-cover bg-white" />}
          <div>
            <div className="text-sm opacity-90">{r.name}</div>
            <h1 className="text-2xl md:text-2xl text-white">Pedido #{o.number}</h1>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 -mt-3 space-y-4">
        {o.payment_method === "online" && o.status !== "cancelled" && (
          <section className={cn("rounded-3xl border p-4 text-sm font-semibold",
            o.payment_status === "paid" ? "bg-green-50 border-green-200 text-green-800" : "bg-amber-50 border-amber-200 text-amber-900")}>
            {o.payment_status === "paid" ? "✅ Pagamento confirmado"
              : o.payment_status === "failed" ? "O pagamento não foi aprovado. Tente de novo ou fale com o restaurante."
              : "⏳ Aguardando a confirmação do pagamento. Se já pagou, aguarde: a página se atualiza sozinha."}
            {o.payment_status !== "paid" && o.payment_link && (
              <Button asChild className="w-full h-11 mt-3"><a href={o.payment_link}>Pagar agora (Pix ou cartão)</a></Button>
            )}
          </section>
        )}
        <section className="rounded-3xl bg-card border border-border p-5 shadow-sm">
          <p className={cn("text-lg font-black", o.status === "cancelled" && "text-red-600")}>{headline}</p>
          <p className="text-xs text-muted-foreground mt-1">
            Feito às {time(o.created_at)} · atualizado às {time(o.status_changed_at)} · esta página se atualiza sozinha
          </p>
          {o.status !== "cancelled" ? (
            <ol className="mt-5 space-y-4">
              {steps.map((s, i) => {
                const on = reached(s.key);
                const current = on && (i === steps.length - 1 || !reached(steps[i + 1].key));
                return (
                  <li key={s.key} className="flex items-center gap-3">
                    <span className={cn("size-9 rounded-full flex items-center justify-center border-2 shrink-0",
                      on ? "bg-primary border-primary text-white" : "border-border text-muted-foreground", current && "ring-4 ring-primary/20")}>
                      <s.icon className="size-4" />
                    </span>
                    <span className={cn("font-semibold", !on && "text-muted-foreground")}>{s.label}</span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="mt-4 flex items-center gap-2 text-sm text-red-700"><X className="size-4" /> Fale com o restaurante se tiver dúvidas.</div>
          )}
          {o.status === "preparing" && r.avg_minutes && <p className="text-sm text-muted-foreground mt-4">Tempo médio: cerca de {r.avg_minutes} minutos.</p>}
          {o.fulfillment === "pickup" && r.address && <p className="text-sm text-muted-foreground mt-2">📍 Retirada em {r.address}</p>}
        </section>

        <section className="rounded-3xl bg-card border border-border p-5 text-sm">
          <h2 className="text-base md:text-base mb-2">Resumo</h2>
          <ul className="space-y-1">
            {o.items.map((it, i) => (
              <li key={i}>
                <strong>{it.quantity}x</strong> {it.name}
                {it.options.length > 0 && <span className="text-muted-foreground"> · {it.options.join(", ")}</span>}
              </li>
            ))}
          </ul>
          <div className="border-t border-border mt-3 pt-3 space-y-1">
            {o.fulfillment === "delivery" && <div className="flex justify-between"><span>Entrega ({o.zone_name})</span><span>{Number(o.delivery_fee) ? brl(o.delivery_fee) : "Grátis"}</span></div>}
            {Number(o.discount) > 0 && <div className="flex justify-between text-green-700"><span>Cupom {o.coupon_code}</span><span>− {brl(o.discount)}</span></div>}
            <div className="flex justify-between font-black text-base"><span>Total</span><span>{brl(o.total)}</span></div>
            <div className="text-muted-foreground">Pagamento: {o.payment_method === "online" ? (o.payment_status === "paid" ? "Pago online ✅" : "Online (aguardando)") : PAYMENT_LABEL[o.payment_method]}</div>
          </div>
        </section>

        {r.whatsapp && (
          <Button asChild className="w-full h-12 bg-[#25D366] hover:bg-[#1ebe5b]">
            <a href={waLink(r.whatsapp, `Olá! Sobre o meu pedido #${o.number}:`)} target="_blank" rel="noreferrer">Falar com o restaurante</a>
          </Button>
        )}
        <Button asChild variant="ghost" className="w-full"><Link to={`/${r.slug}`}>Voltar ao cardápio</Link></Button>
      </main>
    </div>
  );
}
