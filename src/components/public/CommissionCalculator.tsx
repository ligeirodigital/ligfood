import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Calculator, Check, MessageCircle, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { maskPhone, saveLead, whatsappUrl } from "@/lib/leads";
import { trackEvent } from "@/lib/tracking";

/** Mensalidade usada na conta: plano Pro, que integra com iFood e 99food. */
const LIGFOOD_MENSAL = 99;

// Taxas de referência do iFood (comissão + 3,2% de pagamento online).
const PLANOS = [
  { id: "basico", label: "iFood Básico", taxa: 15.2, detalhe: "12% + 3,2% pagamento online" },
  { id: "entrega", label: "iFood Entrega", taxa: 26.2, detalhe: "23% + 3,2% pagamento online" },
  { id: "outra", label: "Outra taxa", taxa: 20, detalhe: "Informe a sua" },
] as const;

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  id,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
  id: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        <span className="font-mono text-lg font-black text-primary">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[hsl(var(--primary))]"
        style={{ background: `linear-gradient(to right, hsl(var(--primary)) ${pct}%, hsl(var(--secondary)) ${pct}%)` }}
      />
    </div>
  );
}

export default function CommissionCalculator() {
  const [pedidos, setPedidos] = useState(600);
  const [ticket, setTicket] = useState(45);
  const [planoId, setPlanoId] = useState<(typeof PLANOS)[number]["id"]>("entrega");
  const [taxaOutra, setTaxaOutra] = useState(20);
  const [migracao, setMigracao] = useState(30);
  const [touched, setTouched] = useState(false);

  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const plano = PLANOS.find((p) => p.id === planoId)!;
  const taxa = planoId === "outra" ? taxaOutra : plano.taxa;

  const r = useMemo(() => {
    const faturamento = pedidos * ticket;
    const comissaoMes = faturamento * (taxa / 100);
    const pedidosMigrados = Math.round(pedidos * (migracao / 100));
    const economiaBruta = pedidosMigrados * ticket * (taxa / 100);
    const economiaMes = economiaBruta - LIGFOOD_MENSAL;
    return { faturamento, comissaoMes, pedidosMigrados, economiaMes, economiaAno: economiaMes * 12 };
  }, [pedidos, ticket, taxa, migracao]);

  function mark() {
    if (!touched) {
      setTouched(true);
      trackEvent("calculator_use");
    }
  }

  const calcData = {
    pedidos,
    ticket,
    taxa: Number(taxa.toFixed(1)),
    plano: plano.label,
    migracao,
    comissao_mes: Math.round(r.comissaoMes),
    economia_mes: Math.round(r.economiaMes),
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const err = await saveLead({ name, whatsapp }, "calculadora", calcData);
    setLoading(false);
    if (err) {
      setError(err);
      return;
    }
    setDone(true);
  }

  const followUp = whatsappUrl(
    `Olá! Sou ${name.trim()}. Fiz a conta no site: pago cerca de ${brl(r.comissaoMes)}/mês de comissão ` +
      `(${pedidos} pedidos, ticket ${brl(ticket)}). Quero entender como economizar com o LigFood.`,
  );

  return (
    <section id="calculadora" className="border-y border-border/40 bg-card/30 scroll-mt-28">
      <div className="max-w-6xl mx-auto px-6 py-24">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-2xl mx-auto mb-12"
        >
          <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.3em] text-primary">
            <Calculator className="size-4" /> Calculadora
          </span>
          <h2 className="mt-3 text-4xl md:text-5xl font-black tracking-tighter">
            Quanto o iFood leva do seu faturamento?
          </h2>
          <p className="mt-4 text-muted-foreground">
            Ajuste com os números do seu restaurante e veja quanto sobra no seu bolso vendendo pelo seu próprio WhatsApp.
          </p>
        </motion.div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* Entradas */}
          <div className="rounded-3xl border border-border/50 bg-background/50 p-6 md:p-8 space-y-8" onPointerDown={mark}>
            <Slider
              id="calc-pedidos"
              label="Pedidos por mês no iFood"
              value={pedidos}
              min={50}
              max={5000}
              step={50}
              onChange={setPedidos}
              format={(v) => v.toLocaleString("pt-BR")}
            />
            <Slider
              id="calc-ticket"
              label="Ticket médio"
              value={ticket}
              min={15}
              max={200}
              step={1}
              onChange={setTicket}
              format={(v) => brl(v)}
            />

            <fieldset>
              <legend className="text-sm font-semibold">Seu plano no iFood</legend>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                {PLANOS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPlanoId(p.id);
                      mark();
                    }}
                    aria-pressed={planoId === p.id}
                    className={`rounded-2xl border p-3 text-left transition-colors ${
                      planoId === p.id
                        ? "border-primary bg-primary/10"
                        : "border-border/60 bg-secondary/30 hover:border-primary/40"
                    }`}
                  >
                    <div className="text-sm font-black">{p.label}</div>
                    <div className="mt-0.5 text-[11px] leading-tight text-muted-foreground">
                      {p.id === "outra" ? p.detalhe : `${p.taxa.toLocaleString("pt-BR")}% · ${p.detalhe}`}
                    </div>
                  </button>
                ))}
              </div>
              {planoId === "outra" && (
                <div className="mt-4">
                  <Slider
                    id="calc-taxa"
                    label="Taxa total por pedido"
                    value={taxaOutra}
                    min={5}
                    max={35}
                    step={0.5}
                    onChange={setTaxaOutra}
                    format={(v) => `${v.toLocaleString("pt-BR")}%`}
                  />
                </div>
              )}
            </fieldset>

            <Slider
              id="calc-migracao"
              label="Pedidos que você traz para o seu WhatsApp"
              value={migracao}
              min={10}
              max={80}
              step={5}
              onChange={setMigracao}
              format={(v) => `${v}%`}
            />
            <p className="-mt-5 text-xs text-muted-foreground">
              Clientes que já conhecem você e passam a pedir direto, sem comissão.
            </p>
          </div>

          {/* Resultado */}
          <div className="rounded-3xl border-2 border-primary/40 bg-gradient-to-br from-primary/15 via-card to-card p-6 md:p-8 flex flex-col">
            <div>
              <div className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">
                Você paga ao iFood por mês
              </div>
              <div className="mt-2 font-mono text-4xl md:text-5xl font-black text-foreground">{brl(r.comissaoMes)}</div>
              <div className="mt-1 text-sm text-muted-foreground">
                {brl(r.comissaoMes * 12)} por ano, sobre {brl(r.faturamento)} de vendas por mês
              </div>
            </div>

            <div className="mt-6 rounded-2xl bg-background/60 p-5">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-success">
                <TrendingDown className="size-4" /> Economia com o LigFood
              </div>
              {r.economiaMes > 0 ? (
                <>
                  <div className="mt-2 font-mono text-3xl md:text-4xl font-black text-success">
                    {brl(r.economiaMes)}
                    <span className="text-base font-bold text-muted-foreground">/mês</span>
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {brl(r.economiaAno)} por ano levando {r.pedidosMigrados.toLocaleString("pt-BR")} pedidos para o seu
                    canal, já descontando a mensalidade de {brl(LIGFOOD_MENSAL)}.
                  </div>
                </>
              ) : (
                <div className="mt-2 text-sm text-muted-foreground">
                  Com esse volume a economia ainda não cobre a mensalidade. Fale com a gente para ver o melhor caminho para
                  o seu caso.
                </div>
              )}
            </div>

            <div className="mt-6 flex-1">
              {done ? (
                <div role="status" className="space-y-4 rounded-2xl border border-success/40 bg-success/10 p-5">
                  <p className="flex items-start gap-3 font-semibold">
                    <Check className="mt-0.5 size-5 shrink-0 text-success" />
                    Recebemos! Vamos montar seu plano para tirar pedidos da comissão.
                  </p>
                  <Button asChild size="lg" className="w-full h-12 rounded-2xl font-black bg-[#25D366] text-white hover:bg-[#25D366]/90">
                    <a
                      href={followUp}
                      target="_blank"
                      rel="noopener"
                      onClick={() => trackEvent("whatsapp_click", { origin: "pos_calculadora" })}
                    >
                      <MessageCircle className="mr-2 size-4" /> Falar agora no WhatsApp
                    </a>
                  </Button>
                </div>
              ) : (
                <form onSubmit={onSubmit} className="space-y-3" noValidate>
                  <p className="text-sm font-semibold">Quer que a gente mostre como chegar nesse número?</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      aria-label="Seu nome"
                      placeholder="Seu nome"
                      autoComplete="name"
                      value={name}
                      maxLength={100}
                      onChange={(e) => setName(e.target.value)}
                    />
                    <Input
                      aria-label="WhatsApp com DDD"
                      placeholder="WhatsApp com DDD"
                      inputMode="tel"
                      autoComplete="tel-national"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(maskPhone(e.target.value))}
                    />
                  </div>
                  {error && (
                    <p role="alert" className="text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  <Button
                    type="submit"
                    size="lg"
                    disabled={loading}
                    className="w-full h-13 rounded-2xl font-black text-sm uppercase tracking-widest"
                  >
                    {loading ? "Enviando..." : "Quero economizar"}
                  </Button>
                </form>
              )}
            </div>

            <p className="mt-5 text-[11px] leading-relaxed text-muted-foreground">
              Estimativa. Taxas de referência do iFood: Plano Básico 12% e Plano Entrega 23% de comissão, mais 3,2% de
              pagamento online. Confira as taxas do seu contrato no app do iFood.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
