import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageCircle } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { Restaurant } from "@/lib/ligfood/types";
import { PAYMENT_LABEL, brl, maskPhone, waLink } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Summary = {
  orders: number; revenue: number; items_revenue: number; avg_ticket: number; cancelled: number; delivery: number;
  customers: number; new_customers: number;
  by_day: { d: string; orders: number; revenue: number }[];
  by_payment: Record<string, number>;
  top_items: { name: string; qty: number; revenue: number }[];
};
type Customer = { phone: string; name: string; orders: number; spent: number; first_at: string; last_at: string };

const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
const PERIODS = [
  { id: "hoje", label: "Hoje", days: 0 },
  { id: "7", label: "7 dias", days: 6 },
  { id: "30", label: "30 dias", days: 29 },
  { id: "mes", label: "Este mês", days: -1 },
] as const;
// Comissão dos apps de delivery por pedido: plano básico ~12%; plano entrega + pagamento online ~26,2%.
const APP_MIN = 0.12, APP_MAX = 0.262;

export default function Vendas({ restaurant }: { restaurant: Restaurant }) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("7");
  const [s, setS] = useState<Summary | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [filter, setFilter] = useState<"todos" | "sumidos" | "fieis">("todos");

  const range = useMemo(() => {
    const now = new Date();
    const p = PERIODS.find((x) => x.id === period)!;
    const from = p.days === -1 ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(now.getTime() - p.days * 86400000);
    return { from: iso(from), to: iso(now) };
  }, [period]);

  const load = useCallback(async () => {
    const [{ data }, { data: c }] = await Promise.all([
      lf.rpc("sales_summary", { p_restaurant: restaurant.id, p_from: range.from, p_to: range.to }),
      lf.rpc("customers", { p_restaurant: restaurant.id }),
    ]);
    setS(data as Summary);
    setCustomers((c as Customer[]) || []);
  }, [restaurant.id, range]);
  useEffect(() => void load(), [load]);

  const maxDay = Math.max(1, ...(s?.by_day ?? []).map((d) => Number(d.revenue)));
  const daysAgo = (d: string) => Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  const shown = customers.filter((c) => filter === "todos" || (filter === "sumidos" ? daysAgo(c.last_at) >= 21 && c.orders >= 1 : c.orders >= 3));
  const first = (n: string) => n.trim().split(/\s+/)[0] ?? "";

  return (
    <div className="space-y-6">
      <div className="flex gap-2 flex-wrap">
        {PERIODS.map((p) => (
          <button key={p.id} onClick={() => setPeriod(p.id)}
            className={cn("px-3 h-9 rounded-lg border text-sm font-semibold", period === p.id ? "border-primary text-primary" : "border-border text-muted-foreground")}>{p.label}</button>
        ))}
      </div>

      {s && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            {[
              ["Faturamento", brl(s.revenue)],
              ["Pedidos", String(s.orders)],
              ["Ticket médio", brl(s.avg_ticket)],
              ["Clientes", `${s.customers}${s.new_customers ? ` (${s.new_customers} novos)` : ""}`],
            ].map(([k, v]) => (
              <div key={k} className="surface p-4">
                <div className="text-xs text-muted-foreground">{k}</div>
                <div className="text-2xl font-black mt-1">{v}</div>
              </div>
            ))}
          </div>

          <div className="surface p-4 border-primary/40">
            <div className="text-sm font-bold">💰 Comissão que ficou com você</div>
            <p className="text-sm text-muted-foreground mt-1">
              Se esses {s.orders} pedidos tivessem passado por um app de delivery, a comissão seria de{" "}
              <strong className="text-foreground">{brl(s.items_revenue * APP_MIN)} a {brl(s.items_revenue * APP_MAX)}</strong>{" "}
              (12% a 26,2% sobre os itens, conforme o plano).
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="surface p-4">
              <h3 className="text-base md:text-base mb-3">Faturamento por dia</h3>
              {s.by_day.length ? (
                <ul className="space-y-1.5">
                  {s.by_day.map((d) => (
                    <li key={d.d} className="grid grid-cols-[52px_1fr_auto] gap-2 items-center text-xs">
                      <span className="text-muted-foreground">{d.d.slice(8, 10)}/{d.d.slice(5, 7)}</span>
                      <span className="h-3 rounded bg-primary/80" style={{ width: `${Math.max(3, (Number(d.revenue) / maxDay) * 100)}%` }} />
                      <span className="font-semibold">{brl(d.revenue)} · {d.orders}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">Nenhum pedido no período.</p>}
            </section>
            <section className="surface p-4">
              <h3 className="text-base md:text-base mb-3">Mais vendidos</h3>
              {s.top_items.length ? (
                <ol className="space-y-1.5 text-sm">
                  {s.top_items.map((i, k) => (
                    <li key={i.name} className="flex gap-2"><span className="text-muted-foreground w-5">{k + 1}.</span><span className="flex-1 truncate">{i.name}</span><span className="font-semibold">{i.qty}x</span></li>
                  ))}
                </ol>
              ) : <p className="text-sm text-muted-foreground">Sem vendas no período.</p>}
              <div className="mt-4 text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                {Object.entries(s.by_payment).map(([k, n]) => <span key={k}>{PAYMENT_LABEL[k as keyof typeof PAYMENT_LABEL] ?? k}: {n}</span>)}
                <span>Entrega: {s.delivery} · Retirada: {s.orders - s.delivery}</span>
                {s.cancelled > 0 && <span>Cancelados: {s.cancelled}</span>}
              </div>
            </section>
          </div>
        </>
      )}

      <section className="surface overflow-hidden">
        <header className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-border">
          <h3 className="text-base md:text-base flex-1">Clientes ({customers.length})</h3>
          {([["todos", "Todos"], ["sumidos", "Sumidos há 21+ dias"], ["fieis", "3+ pedidos"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={cn("px-2.5 h-8 rounded-lg border text-xs font-semibold", filter === k ? "border-primary text-primary" : "border-border text-muted-foreground")}>{l}</button>
          ))}
        </header>
        <ul className="divide-y divide-border">
          {shown.slice(0, 200).map((c) => (
            <li key={c.phone} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{c.name}</div>
                <div className="text-xs text-muted-foreground">
                  {maskPhone(c.phone)} · {c.orders} {c.orders === 1 ? "pedido" : "pedidos"} · {brl(c.spent)} · último há {daysAgo(c.last_at)} {daysAgo(c.last_at) === 1 ? "dia" : "dias"}
                </div>
              </div>
              <Button size="sm" variant="outline" asChild title="Chamar no WhatsApp">
                <a target="_blank" rel="noreferrer"
                  href={waLink(c.phone, daysAgo(c.last_at) >= 21
                    ? `Oi, ${first(c.name)}! Sentimos sua falta aqui no ${restaurant.name} 🧡 Que tal matar a saudade hoje? Cardápio: ${location.origin}/${restaurant.slug}`
                    : `Oi, ${first(c.name)}! Aqui é do ${restaurant.name}.`)}>
                  <MessageCircle />
                </a>
              </Button>
            </li>
          ))}
          {!shown.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum cliente {filter !== "todos" ? "neste filtro" : "ainda"}.</li>}
        </ul>
      </section>
    </div>
  );
}
